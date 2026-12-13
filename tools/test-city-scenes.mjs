import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';

import { SCENES, poster, stampArt, coupleSvg } from '../japan/art.js';
import { createKit } from '../japan/city3d.js';
import { createCouple, GESTURES, gestureForStop } from '../japan/couple3d.js';

const threeArg = process.argv[2];
const threeUrl = threeArg
  ? pathToFileURL(threeArg).href
  : new URL('../japan/vendor/three.module.min.js', import.meta.url).href;

const THREE = await import(threeUrl);
assert.equal(THREE.REVISION, '160', `Expected Three.js r160, got ${THREE.REVISION}`);

const BufferGeometryUtils = await import(new URL('../japan/vendor/BufferGeometryUtils.js', import.meta.url).href);

// 1. Validate all 9 posters in light + dark themes (valid SVG, 16:10, no text/kanji, <= 6 KB gz)
const KANJI_RE = /[\u3040-\u30ff\u3400-\u9fff]/;
const posterSizes = {};
for (const sceneId of SCENES) {
  for (const theme of ['light', 'dark']) {
    const svg = poster(sceneId, { theme });
    assert.ok(svg.startsWith('<svg ') && svg.trim().endsWith('</svg>'), `${sceneId}/${theme}: invalid SVG wrapper`);
    assert.ok(svg.includes('viewBox="0 0 640 400"'), `${sceneId}/${theme}: expected 16:10 viewBox`);
    assert.ok(!/<text\b/i.test(svg), `${sceneId}/${theme}: poster must not contain <text>`);
    assert.ok(!KANJI_RE.test(svg), `${sceneId}/${theme}: poster must not contain Japanese text/kanji`);
    const gz = gzipSync(Buffer.from(svg, 'utf8')).length;
    assert.ok(gz <= 6144, `${sceneId}/${theme}: poster gzip ${gz} B exceeds 6 KB`);
    if (theme === 'light') posterSizes[sceneId] = gz;
  }
}
console.log('PASS: 9 posters (light+dark) valid SVG, no text/kanji, <= 6 KB gz:', JSON.stringify(posterSizes));

// 2. Validate eki-stamps for all 7 cities & both travellers
const STAMP_CITIES = ['Tokyo', 'Osaka', 'Kyoto', 'Nara', 'Himeji', 'Kobe', 'Munich'];
for (const city of STAMP_CITIES) {
  for (const [who, hex] of [['me', '#d6336c'], ['her', '#0f9488']]) {
    const svg = stampArt({ city, title: `${city} Station`, date: '03 MAY', who });
    assert.ok(svg.startsWith('<svg ') && svg.trim().endsWith('</svg>'), `stamp ${city}/${who}: invalid SVG`);
    assert.ok(svg.includes(hex), `stamp ${city}/${who}: missing person colour ${hex}`);
  }
}
console.log('PASS: 7 city eki-stamps valid for me (#d6336c) and her (#0f9488).');

// 2b. Validate coupleSvg fallback + 3D couple v3.2 budget (<= 8 draws, <= 10,000 tris, all 10 gestures, clean dispose)
const cSvg = coupleSvg({ selected: 'me', theme: 'light' });
assert.ok(cSvg.startsWith('<svg ') && cSvg.trim().endsWith('</svg>'), 'coupleSvg: invalid SVG');

let coupleWalkStats = { draws: 0, tris: 0 };
{
  const kit = createKit(THREE, BufferGeometryUtils);
  const cp = createCouple(THREE, kit, { role: 'me', theme: 'light' });
  const cpGeos = new Set();

  function measureGroup(root) {
    let draws = 0, tris = 0;
    function walk(obj) {
      if (obj.geometry) cpGeos.add(obj.geometry);
      if (!obj.visible) return;
      if (obj.isInstancedMesh) {
        draws += 1;
        tris += geoTriangles(obj.geometry) * obj.count;
      } else if (obj.isMesh) {
        draws += 1;
        tris += geoTriangles(obj.geometry);
      } else if (obj.isLineSegments || obj.isLine || obj.isPoints) {
        draws += 1;
      }
      for (const ch of obj.children || []) walk(ch);
    }
    walk(root);
    return { draws, tris };
  }

  for (const gName of GESTURES) {
    cp.setGesture(gName);
    cp.update(0.8, 0.033);
    cp.update(1.4, 0.033);
  }
  const walkStats = measureGroup(cp.group);
  coupleWalkStats = walkStats;
  assert.ok(walkStats.draws <= 8, `couple walking draws ${walkStats.draws} exceeds 8`);
  assert.ok(walkStats.tris <= 10000, `couple walking tris ${walkStats.tris} exceeds 10000`);

  for (const mode of ['train', 'shinkansen', 'taxi', 'boat']) {
    cp.walkTo([[0, 0, 0], [1, 0, 1]], { mode, duration: 500 });
    cp.update(0.2, 0.033);
    const vStats = measureGroup(cp.group);
    assert.ok(vStats.draws <= 8, `couple ${mode} draws ${vStats.draws} exceeds 8`);
    assert.ok(vStats.tris <= 10000, `couple ${mode} tris ${vStats.tris} exceeds 10000`);
  }

  assert.equal(gestureForStop({ kind: 'food', title: 'Ramen' }), 'heart');
  assert.equal(gestureForStop({ kind: 'sight', title: 'Meiji Jingū Shrine' }), 'bow');
  assert.equal(gestureForStop({ kind: 'sight', title: 'Shibuya Sky' }), 'photo');
  assert.equal(gestureForStop({ kind: 'nature', title: 'Park' }), 'point');
  assert.equal(gestureForStop({ kind: 'night', title: 'Alley' }), 'cheer');

  const disposedCp = new Set();
  for (const g of cpGeos) {
    const orig = g.dispose.bind(g);
    g.dispose = () => { disposedCp.add(g); orig(); };
  }
  cp.dispose();
  assert.equal(disposedCp.size, cpGeos.size, `couple leaked ${cpGeos.size - disposedCp.size} BufferGeometries`);
  console.log('PASS: 3D couple within v3.2 budget (<=8 draws, <=10k tris), all 10 gestures, 4 vehicles, clean dispose:', JSON.stringify(walkStats));
}

// 3. Headless 3D scene budget + disposal tests (no WebGLRenderer required)
const SCENE_FILES = [
  { id: 'tokyo', file: '../japan/scenes-tokyo.js', expectedDays: ['j1', 'j2', 'j3', 'j12', 'j13'] },
  { id: 'osaka', file: '../japan/scenes-osaka.js', expectedDays: ['j4', 'j5'] },
  { id: 'kyoto', file: '../japan/scenes-kyoto.js', expectedDays: ['j8', 'j9', 'j10', 'j11'] },
  { id: 'journey', file: '../japan/scenes-journey.js', expectedDays: ['j0', 'j6', 'j7', 'j14'] },
];

function geoTriangles(geo) {
  if (!geo) return 0;
  if (geo.index) return Math.floor(geo.index.count / 3);
  const pos = geo.getAttribute('position');
  return pos ? Math.floor(pos.count / 3) : 0;
}

const testedScenes = [];
for (const entry of SCENE_FILES) {
  const url = new URL(entry.file, import.meta.url);
  if (!existsSync(url)) continue;

  const rawBytes = readFileSync(url);
  const gzBytes = gzipSync(rawBytes).length;
  assert.ok(gzBytes <= 12288, `${entry.file}: ${gzBytes} B gz exceeds 12 KB budget`);

  const mod = await import(url.href);
  const subScenes = mod.scenes
    ? Object.entries(mod.scenes).map(([sid, s]) => ({ sid, build: s.build }))
    : [{ sid: entry.id, build: mod.build }];

  for (const { sid, build } of subScenes) {
    assert.equal(typeof build, 'function', `${sid}: missing build(THREE, kit) export`);

    const kit = createKit(THREE, BufferGeometryUtils);
    const t0 = performance.now();
    const built = build(THREE, kit, { sceneId: sid, theme: 'light' });
    const buildMs = Number((performance.now() - t0).toFixed(2));

    assert.ok(buildMs <= 150, `${sid}: build took ${buildMs} ms (> 150 ms v3.2 budget)`);
    assert.ok(built && built.group && built.group.isObject3D, `${sid}: missing group`);
    assert.ok(built.focus && Object.keys(built.focus).length > 0, `${sid}: missing focus map`);
    assert.equal(typeof built.update, 'function', `${sid}: missing update(t, dt)`);
    assert.equal(typeof built.dispose, 'function', `${sid}: missing dispose()`);

    // Check expected day focuses for single-scene modules
    if (!mod.scenes) {
      for (const d of entry.expectedDays) {
        const f = built.focus[d];
        assert.ok(f && Array.isArray(f.pos) && f.pos.length === 3 && f.pos.every(Number.isFinite), `${sid}: invalid focus.${d}.pos`);
        assert.ok(Array.isArray(f.target) && f.target.length === 3 && f.target.every(Number.isFinite), `${sid}: invalid focus.${d}.target`);
      }
    }

    // Run ambient update across multiple frames, interactive hooks & themes
    if (typeof built.setProgress === 'function') built.setProgress(0.65);
    if (typeof built.onTap === 'function') built.onTap('j7-02', { x: -0.9, y: 0.5, z: 1.3 });
    for (const [t, dt] of [[0, 0.016], [1.5, 0.033], [6.2, 0.033], [14.0, 0.033]]) {
      built.update(t, dt);
    }
    kit.setTheme('dark');
    if (typeof built.setTheme === 'function') built.setTheme('dark');
    built.update(15.0, 0.033);
    kit.setTheme('light');
    if (typeof built.setTheme === 'function') built.setTheme('light');

    built.group.updateMatrixWorld(true);

    // Count estimated draw calls, triangles, and track every BufferGeometry for disposal verification
    let drawCalls = 0;
    let triangles = 0;
    const geos = new Set();

    built.group.traverse((obj) => {
      assert.ok(obj.position.toArray().every(Number.isFinite), `${sid}: non-finite position`);
      if (obj.geometry) geos.add(obj.geometry);
      if (!obj.visible) return;
      if (obj.isInstancedMesh) {
        drawCalls += 1;
        triangles += geoTriangles(obj.geometry) * obj.count;
      } else if (obj.isMesh) {
        drawCalls += 1;
        triangles += geoTriangles(obj.geometry);
      } else if (obj.isLineSegments || obj.isLine || obj.isPoints) {
        drawCalls += 1;
      }
    });

    assert.ok(drawCalls <= 30, `${sid}: ${drawCalls} estimated draw calls exceeds 30`);
    assert.ok(triangles <= 30000, `${sid}: ${triangles} triangles exceeds 30,000`);
    // Combined v3.2 budget: scene + couple + quiet trail & pins (3 draws, ~1,800 tris) <= 40 draws & <= 40,000 tris
    const combDraws = drawCalls + coupleWalkStats.draws + 3;
    const combTris = triangles + coupleWalkStats.tris + 1800;
    assert.ok(combDraws <= 40, `${sid}: combined with couple+trail (${combDraws} draws) exceeds 40`);
    assert.ok(combTris <= 40000, `${sid}: combined with couple+trail (${combTris} tris) exceeds 40,000`);
    assert.ok(built.trailAnchors && Object.keys(built.trailAnchors).length > 0, `${sid}: missing trailAnchors`);

    // Track geometry disposal
    const disposed = new Set();
    for (const g of geos) {
      const origDispose = g.dispose.bind(g);
      g.dispose = () => {
        disposed.add(g);
        origDispose();
      };
    }

    built.dispose();
    kit.disposeObject(built.group);

    assert.equal(disposed.size, geos.size, `${sid}: leaked ${geos.size - disposed.size} BufferGeometries on dispose()`);

    testedScenes.push({ scene: sid, gzBytes, buildMs, drawCalls, triangles, geometries: geos.size });
  }
}

console.log(`PASS: ${testedScenes.length} 3D scene(s) within budget and clean dispose:`, JSON.stringify(testedScenes));
