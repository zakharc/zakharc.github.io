// japan/city3d.js — Holographic ukiyo-e 3D hero engine (Three.js r160, lazy-loaded)
// Single shared WebGLRenderer, poster-first, strict mobile performance budget.

import { springStep } from '../scene-motion.js';
import { poster, attachHolo, enableTilt, onTilt, isTiltEnabled } from './art.js';

export const PALETTE = {
  ink: 0x1d2a4d,
  inkDark: 0xcbd8ff,
  paper: 0xf7f7f5,
  darkBg: 0x11182c,
  sakura: 0xff8fb1,
  lilac: 0xb9a6ff,
  mint: 0x9ff3e0,
  peach: 0xffd28f,
  tokyo: 0x0072bc,
  osaka: 0xe8442e,
  kyoto: 0x7a3fa0,
  gold: 0xf6c453,
  yamanote: 0x80c342,
  me: 0xd6336c,
  her: 0x0f9488,
};

const DAY_TO_COLOR = {
  j0: '#5b6270', j1: '#0072bc', j2: '#0072bc', j3: '#0072bc',
  j4: '#c8321e', j5: '#c8321e', j6: '#c8321e', j7: '#c8321e',
  j8: '#7a3fa0', j9: '#7a3fa0', j10: '#7a3fa0', j11: '#7a3fa0',
  j12: '#0072bc', j13: '#0072bc', j14: '#5b6270',
};

const DOTTED_TRAIL_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const DOTTED_TRAIL_FRAG = /* glsl */ `
uniform float uTheme;
uniform float uDashCount;
varying vec2 vUv;
void main() {
  float dash = step(0.42, fract(vUv.x * uDashCount));
  if (dash < 0.5) discard;
  vec3 ink = mix(vec3(0.114, 0.165, 0.302), vec3(0.76, 0.84, 1.0), uTheme);
  gl_FragColor = vec4(ink, 0.84);
}
`;

const WALKED_TRAIL_FRAG = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
void main() {
  vec3 sakura = vec3(1.00, 0.561, 0.694);
  vec3 lilac  = vec3(0.725, 0.651, 1.00);
  vec3 mint   = vec3(0.624, 0.953, 0.878);
  float t = fract(vUv.x * 1.4 - uTime * 0.16);
  vec3 col = t < 0.55 ? mix(sakura, lilac, t / 0.55) : mix(lilac, mint, (t - 0.55) / 0.45);
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 0.96);
}
`;

const PIN_VERT = /* glsl */ `
attribute vec2 aTile;
attribute float aActive;
uniform float uTime;
varying vec2 vUv;
varying float vActive;
void main() {
  vUv = (uv + aTile) * 0.25;
  vActive = aActive;
  float pulse = 1.0 + aActive * (0.14 + sin(uTime * 5.2) * 0.12);
  // Extract world center from instanceMatrix and billboard quad cleanly toward camera
  vec4 centerW = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  vec4 centerV = viewMatrix * centerW;
  centerV.xy += position.xy * pulse;
  gl_Position = projectionMatrix * centerV;
}
`;

const PIN_FRAG = /* glsl */ `
uniform sampler2D uMap;
varying vec2 vUv;
varying float vActive;
void main() {
  vec4 tex = texture2D(uMap, vUv);
  if (tex.a < 0.15) discard;
  vec3 col = mix(tex.rgb, mix(tex.rgb, vec3(1.0, 0.56, 0.69), 0.28), vActive);
  gl_FragColor = vec4(col, tex.a);
}
`;

function makePinAtlasTexture(THREE, lineColor = '#0072bc') {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext && c.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 16; i++) {
    const col = i % 4;
    const row = 3 - Math.floor(i / 4); // flip Y for WebGL UV origin
    const cx = col * 64 + 32;
    const cy = (3 - row) * 64 + 32;
    ctx.save();
    // Subtle drop shadow
    ctx.beginPath();
    ctx.arc(cx, cy + 2, 24, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(29, 42, 77, 0.22)';
    ctx.fill();
    // Crisp white station disc + bold day-line border
    ctx.beginPath();
    ctx.arc(cx, cy, 23, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = lineColor;
    ctx.stroke();
    // Crisp Prussian-ink station number
    ctx.fillStyle = '#1d2a4d';
    ctx.font = '700 24px Inter, system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(i + 1), cx, cy + 1);
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const DAY_TO_SCENE = {
  j0: 'flight-out',
  j1: 'tokyo',
  j2: 'tokyo',
  j3: 'tokyo',
  j4: 'osaka',
  j5: 'osaka',
  j6: 'himeji-kobe',
  j7: 'nara',
  j8: 'kyoto',
  j9: 'kyoto',
  j10: 'kyoto',
  j11: 'kyoto',
  j12: 'tokyo-bay',
  j13: 'tokyo',
  j14: 'flight-home',
};

const sceneRegistry = new Map([
  ['tokyo', () => import('./scenes-tokyo.js')],
  ['tokyo-bay', () => import('./scenes-tokyo.js')],
  ['osaka', () => import('./scenes-osaka.js')],
  ['kyoto', () => import('./scenes-kyoto.js')],
  ['himeji-kobe', () => import('./scenes-journey.js')],
  ['nara', () => import('./scenes-journey.js')],
  ['flight-out', () => import('./scenes-journey.js')],
  ['flight-home', () => import('./scenes-journey.js')],
  ['shinkansen', () => import('./scenes-journey.js')],
]);

export function registerScene(id, loader) {
  sceneRegistry.set(id, loader);
}

function getQueryFlag(key) {
  if (typeof location === 'undefined') return null;
  try {
    return new URLSearchParams(location.search).get(key);
  } catch {
    return null;
  }
}

function isSaveData() {
  return Boolean(typeof navigator !== 'undefined' && navigator.connection && navigator.connection.saveData);
}

function isReducedMotion() {
  return Boolean(typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

function isCoarsePointer() {
  return Boolean(typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth < 768));
}

let webglChecked = null;
export function supports3D() {
  if (getQueryFlag('3d') === '0') return false;
  if (isSaveData()) return false;
  if (typeof document === 'undefined') return false;
  if (webglChecked !== null) return webglChecked;
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl') || c.getContext('experimental-webgl');
    webglChecked = Boolean(gl);
    if (gl && gl.getExtension) {
      const lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
    }
  } catch {
    webglChecked = false;
  }
  return webglChecked;
}

// ── Lazy Three.js + shared WebGLRenderer singleton ──────────────────────────
let threePromise = null;
export function loadThreeLibs() {
  if (!threePromise) {
    threePromise = Promise.all([
      import('./vendor/three.module.min.js'),
      import('./vendor/BufferGeometryUtils.js'),
    ]).then(([THREE, BufferGeometryUtils]) => ({ THREE, BufferGeometryUtils }));
  }
  return threePromise;
}
const loadThree = loadThreeLibs;

let sharedRenderer = null;
let sharedRendererOwner = null;
let sharedContextLost = false;
const contextLostHandlers = new Set();
const contextRestoredHandlers = new Set();

export function getSharedRendererForSelect(THREE, container) {
  const r = getSharedRenderer(THREE);
  if (!r || sharedContextLost) return null;
  sharedRendererOwner = container;
  if (container && r.domElement.parentNode !== container) {
    container.appendChild(r.domElement);
  }
  return r;
}

function getSharedRenderer(THREE) {
  if (sharedRenderer) return sharedRenderer;
  const coarse = isCoarsePointer();
  const renderer = new THREE.WebGLRenderer({
    antialias: !coarse,
    alpha: true,
    stencil: false,
    depth: true,
    powerPreference: coarse ? 'default' : 'high-performance',
    failIfMajorPerformanceCaveat: false,
  });
  const maxDpr = coarse ? 1.5 : 2;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    sharedContextLost = true;
    for (const fn of contextLostHandlers) fn();
  }, false);
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    sharedContextLost = false;
    for (const fn of contextRestoredHandlers) fn();
  }, false);
  sharedRenderer = renderer;
  sharedContextLost = false;
  return renderer;
}

// ── Shared Procedural Holographic Art Kit ───────────────────────────────────
const HOLO_VERT = /* glsl */ `
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying vec3 vViewDir;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  #ifdef USE_INSTANCING
    wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
    mat3 nMat = mat3(modelMatrix) * mat3(instanceMatrix);
    vWorldNormal = normalize(nMat * normal);
  #else
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
  #endif
  vWorldPos = wp.xyz;
  vViewDir = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const HOLO_FRAG = /* glsl */ `
uniform float uTime;
uniform vec2 uTilt;
uniform float uTheme;
uniform vec3 uBase;
uniform vec3 uAccent;
uniform float uIridescence;
uniform float uOpacity;
uniform float uGlow;
uniform float uInkRim;
uniform vec3 uLightDir;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying vec3 vViewDir;
varying vec2 vUv;

vec3 holoSpectrum(float p) {
  vec3 cSakura = vec3(1.00, 0.561, 0.694);
  vec3 cLilac  = vec3(0.725, 0.651, 1.00);
  vec3 cMint   = vec3(0.624, 0.953, 0.878);
  vec3 cPeach  = vec3(1.00, 0.824, 0.561);
  float s = fract(p) * 4.0;
  if (s < 1.0) return mix(cSakura, cLilac, s);
  if (s < 2.0) return mix(cLilac, cMint, s - 1.0);
  if (s < 3.0) return mix(cMint, cPeach, s - 2.0);
  return mix(cPeach, cSakura, s - 3.0);
}

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(vViewDir);
  vec3 L = normalize(uLightDir);
  float ndl = dot(N, L) * 0.5 + 0.5;
  // Crisp woodblock cel shading
  float cel = smoothstep(0.18, 0.25, ndl) * 0.34 + smoothstep(0.56, 0.64, ndl) * 0.32 + 0.36;
  float ndv = clamp(dot(N, V), 0.0, 1.0);
  float fresnel = pow(1.0 - ndv, 1.85);

  // Thin-film view-angle + drag/tilt phase + subtle diagonal holo shimmer sweep
  float phase = ndv * 0.95 + (vWorldPos.x * 0.16 + vWorldPos.y * 0.22 - vWorldPos.z * 0.08)
    + uTilt.x * 0.72 + uTilt.y * 0.45 + uTime * 0.11;
  vec3 irid = holoSpectrum(phase);
  float sweep = pow(max(0.0, sin(vWorldPos.x * 0.95 + vWorldPos.y * 0.65 - uTime * 1.45 + uTilt.x * 3.1)), 7.0);

  vec3 baseCol = mix(uBase, uAccent, clamp(vUv.y * 0.4 + fresnel * 0.28, 0.0, 1.0));
  vec3 darkBase = baseCol * mix(1.0, 0.74, uTheme);
  vec3 lit = darkBase * cel;

  // Matte surfaces stay clean platform-white; hero landmarks gleam with thin-film iridescence
  float heroMask = smoothstep(0.14, 0.32, uIridescence);
  float iridAmt = uIridescence * (0.34 + fresnel * 0.66) * heroMask;
  vec3 col = mix(lit, irid, clamp(iridAmt, 0.0, 0.88));
  col += irid * fresnel * (0.38 + uTheme * 0.34 + uGlow * 0.42) * heroMask;
  col += (irid * 0.65 + vec3(0.35)) * sweep * uIridescence * 0.34 * heroMask;
  col += uAccent * uGlow * (0.32 + uTheme * 0.38);

  // Bold consistent Prussian ink woodblock contour rim
  vec3 inkCol = mix(vec3(0.114, 0.165, 0.302), vec3(0.82, 0.87, 1.0), uTheme);
  float rim = smoothstep(0.71, 0.90, 1.0 - ndv) * uInkRim;
  col = mix(col, inkCol, rim * (0.62 - uTheme * 0.18));

  // Soft-shoulder clamp to [0, 1] so WebKit premultiplied alpha never overflows
  col = clamp(col / (vec3(1.0) + max(col - vec3(0.85), vec3(0.0)) * 0.65), 0.0, 1.0);
  gl_FragColor = vec4(col, clamp(uOpacity, 0.0, 1.0));
}
`;

export function createKit(THREE, BufferGeometryUtils) {
  const holoMaterials = [];
  const inkLineMaterials = [];
  const themeCallbacks = [];
  const sharedUniforms = {
    uTime: { value: 0 },
    uTilt: { value: new THREE.Vector2(0, 0) },
    uTheme: { value: 0 },
    uLightDir: { value: new THREE.Vector3(0.55, 0.85, 0.65).normalize() },
  };

  function normalizeGeo(raw) {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (!g.getAttribute('uv')) {
      const count = g.getAttribute('position').count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    // Keep only position, normal, uv so mergeGeometries never rejects mismatched attributes
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        g.deleteAttribute(key);
      }
    }
    return g;
  }

  function mergeGeos(geos) {
    const list = geos.filter(Boolean).map(normalizeGeo);
    for (const g of geos) if (g && g.dispose) g.dispose();
    if (!list.length) return new THREE.BufferGeometry();
    const merged = BufferGeometryUtils.mergeGeometries(list, false);
    for (const g of list) g.dispose();
    if (!merged) throw new Error('kit.mergeGeos failed to merge geometries');
    return merged;
  }

  function place(geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    if (rx) geo.rotateX(rx);
    if (ry) geo.rotateY(ry);
    if (rz) geo.rotateZ(rz);
    if (x || y || z) geo.translate(x, y, z);
    return geo;
  }

  function boxGeo(w, h, d, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    return place(new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz);
  }

  function cylGeo(rt, rb, h, seg = 12, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    return place(new THREE.CylinderGeometry(rt, rb, h, seg), x, y, z, rx, ry, rz);
  }

  function coneGeo(r, h, seg = 12, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    return place(new THREE.ConeGeometry(r, h, seg), x, y, z, rx, ry, rz);
  }

  function sphereGeo(r, ws = 12, hs = 8, x = 0, y = 0, z = 0) {
    return place(new THREE.SphereGeometry(r, ws, hs), x, y, z);
  }

  function HoloMaterial({
    base = PALETTE.paper,
    accent = PALETTE.lilac,
    iridescence = 0.55,
    opacity = 1,
    glow = 0,
    inkRim = 0.55,
    side = THREE.FrontSide,
    transparent = false,
  } = {}) {
    const mat = new THREE.ShaderMaterial({
      vertexShader: HOLO_VERT,
      fragmentShader: HOLO_FRAG,
      transparent: transparent || opacity < 1,
      side,
      uniforms: {
        uTime: sharedUniforms.uTime,
        uTilt: sharedUniforms.uTilt,
        uTheme: sharedUniforms.uTheme,
        uLightDir: sharedUniforms.uLightDir,
        uBase: { value: new THREE.Color(base) },
        uAccent: { value: new THREE.Color(accent) },
        uIridescence: { value: iridescence },
        uOpacity: { value: opacity },
        uGlow: { value: glow },
        uInkRim: { value: inkRim },
      },
    });
    holoMaterials.push(mat);
    return mat;
  }

  function InkMaterial({ color = PALETTE.ink, darkColor = 0x263560, opacity = 1, side = THREE.FrontSide } = {}) {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: opacity < 1,
      opacity,
      side,
    });
    themeCallbacks.push((isDark) => mat.color.setHex(isDark ? darkColor : color));
    return mat;
  }

  function GlowMaterial({ color = PALETTE.sakura, opacity = 0.92, side = THREE.FrontSide } = {}) {
    return HoloMaterial({
      base: color,
      accent: PALETTE.peach,
      iridescence: 0.72,
      opacity,
      glow: 0.85,
      inkRim: 0.12,
      side,
      transparent: opacity < 1,
    });
  }

  function getInkLineMat(color = PALETTE.ink, opacity = 0.9) {
    const mat = new THREE.LineBasicMaterial({
      color,
      transparent: opacity < 1,
      opacity,
    });
    inkLineMaterials.push({ mat, light: color, dark: PALETTE.inkDark });
    return mat;
  }

  function inkEdges(geometry, thresholdAngle = 24, color = PALETTE.ink, opacity = 0.88) {
    const edgesGeo = new THREE.EdgesGeometry(geometry, thresholdAngle);
    const mat = getInkLineMat(color, opacity);
    return new THREE.LineSegments(edgesGeo, mat);
  }

  function makeMerged(geos, material, { edges = true, threshold = 24, edgeColor = PALETTE.ink, stopId = null } = {}) {
    const geo = mergeGeos(geos);
    const mesh = new THREE.Mesh(geo, material);
    if (stopId) mesh.userData.stopId = stopId;
    if (!edges) return { mesh, lines: null };
    const lines = inkEdges(geo, threshold, edgeColor);
    mesh.add(lines);
    return { mesh, lines };
  }

  function makeBaseDisc(radius = 4.9, accentHex = PALETTE.tokyo) {
    const g = new THREE.Group();
    const topGeo = new THREE.CylinderGeometry(radius, radius * 0.96, 0.32, 48);
    topGeo.translate(0, -0.16, 0);
    // Clean matte platform-white base so holographic hero landmarks pop
    const baseMat = HoloMaterial({
      base: 0xf7f7f5,
      accent: 0xf0f2f7,
      iridescence: 0.06,
      inkRim: 0.42,
    });
    const baseMesh = new THREE.Mesh(topGeo, baseMat);
    const rimLines = inkEdges(topGeo, 28, PALETTE.ink, 0.72);
    baseMesh.add(rimLines);
    g.add(baseMesh);

    // Thin Shinkansen-style accent ring around platform rim
    const ringGeo = new THREE.TorusGeometry(radius * 0.992, 0.036, 8, 56);
    ringGeo.rotateX(Math.PI / 2);
    ringGeo.translate(0, -0.02, 0);
    const ringMat = HoloMaterial({
      base: accentHex,
      accent: PALETTE.mint,
      iridescence: 0.55,
      glow: 0.22,
      inkRim: 0.1,
    });
    g.add(new THREE.Mesh(ringGeo, ringMat));

    themeCallbacks.push((isDark) => {
      baseMat.uniforms.uBase.value.setHex(isDark ? 0x1a233d : 0xf7f7f5);
      baseMat.uniforms.uAccent.value.setHex(isDark ? 0x26345c : 0xf0f2f7);
    });

    return { group: g, baseMesh, baseMat, ringMat };
  }

  function setTime(t) {
    sharedUniforms.uTime.value = t;
  }

  function setTilt(x, y) {
    sharedUniforms.uTilt.value.set(x, y);
  }

  function setLightDir(x, y, z) {
    sharedUniforms.uLightDir.value.set(x, y, z).normalize();
  }

  function setTheme(theme) {
    const isDark = theme === 'dark';
    sharedUniforms.uTheme.value = isDark ? 1 : 0;
    for (const item of inkLineMaterials) {
      item.mat.color.setHex(isDark ? item.dark : item.light);
    }
    for (const cb of themeCallbacks) cb(isDark);
  }

  function disposeObject(root) {
    if (!root) return;
    const geos = new Set();
    const mats = new Set();
    root.traverse((obj) => {
      if (obj.geometry) geos.add(obj.geometry);
      if (obj.material) {
        if (Array.isArray(obj.material)) {
          for (const m of obj.material) mats.add(m);
        } else {
          mats.add(obj.material);
        }
      }
    });
    for (const g of geos) g.dispose();
    for (const m of mats) {
      if (m.map) m.map.dispose();
      m.dispose();
    }
    holoMaterials.length = 0;
    inkLineMaterials.length = 0;
    themeCallbacks.length = 0;
  }

  return {
    PALETTE,
    HoloMaterial,
    InkMaterial,
    GlowMaterial,
    inkEdges,
    mergeGeos,
    makeMerged,
    makeBaseDisc,
    boxGeo,
    cylGeo,
    coneGeo,
    sphereGeo,
    place,
    setTime,
    setTilt,
    setLightDir,
    setTheme,
    disposeObject,
  };
}

function hasOrientationSensor() {
  if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) return false;
  if (getQueryFlag('tilt') === '1') return true;
  return Boolean(window.matchMedia?.('(pointer: coarse)').matches);
}

// ── Hero Mount ──────────────────────────────────────────────────────────────
function resolveSceneId(dayId, scene) {
  if (scene) return scene;
  if (dayId && DAY_TO_SCENE[dayId]) return DAY_TO_SCENE[dayId];
  return 'tokyo';
}

function getFocusPoint(sceneInst, dayId, explicitFocus) {
  const map = sceneInst?.focus || {};
  return (
    (explicitFocus && typeof explicitFocus === 'object' && explicitFocus.pos ? explicitFocus : null) ||
    (typeof explicitFocus === 'string' && map[explicitFocus]) ||
    (dayId && map[dayId]) ||
    map.default ||
    Object.values(map)[0] ||
    { pos: [0, 5.2, 10.2], target: [0, 1.2, 0] }
  );
}

export function mountHero(el, options = {}) {
  if (!el) {
    return {
      setDay() {},
      setProgress() {},
      setCouple() {},
      setTrail() {},
      setTrailProgress() {},
      travelTo: () => Promise.resolve(),
      gesture() {},
      setCompact() {},
      pulseStamp() {},
      setTheme() {},
      pause() {},
      resume() {},
      destroy() {},
      getStats: () => ({ mode: 'poster', fps: 0, frameMs: 0, calls: 0, triangles: 0, geometries: 0, textures: 0 }),
    };
  }

  const debugMode = getQueryFlag('3d') === 'debug';
  let currentDay = options.dayId || 'j1';
  let currentSceneId = resolveSceneId(currentDay, options.scene);
  let currentFocus = options.focus || null;
  let currentTheme = options.theme || (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
  const bus = options.bus || null;
  const onLandmark = typeof options.onLandmark === 'function' ? options.onLandmark : null;

  const showTilt = options.tiltButton !== false && hasOrientationSensor();

  // Build slot DOM (poster-first!)
  el.innerHTML = '';
  const slot = document.createElement('div');
  slot.className = 'c3d-slot holo-card';
  slot.innerHTML = `
    <div class="c3d-stage">
      <div class="c3d-poster">${poster(currentSceneId, { theme: currentTheme })}</div>
      <div class="c3d-canvas-wrap" aria-hidden="true"></div>
      <div class="holo-sheen"></div>
      <div class="holo-foil"></div>
      ${showTilt ? `<div class="c3d-controls"><button type="button" class="c3d-tilt-btn" aria-label="Enable motion tilt" aria-pressed="${isTiltEnabled() ? 'true' : 'false'}" title="Enable motion tilt"><span class="c3d-tilt-pill">✨ Tilt</span></button></div>` : ''}
      ${debugMode ? '<div class="c3d-debug">3D init…</div>' : ''}
    </div>
  `;
  el.appendChild(slot);

  const posterEl = slot.querySelector('.c3d-poster');
  const canvasWrap = slot.querySelector('.c3d-canvas-wrap');
  const tiltBtn = slot.querySelector('.c3d-tilt-btn');
  const debugEl = slot.querySelector('.c3d-debug');
  const detachHolo = attachHolo(slot);

  // Runtime state
  let destroyed = false;
  let loaded = false;
  let loading = false;
  let visible = false;
  let nearViewport = false;
  let idleFired = false;
  let paused = false;
  let sheetOpen = false;
  let rafId = 0;

  let THREE = null;
  let BufferGeometryUtils = null;
  let renderer = null;
  let threeScene = null;
  let camera = null;
  let kit = null;
  let activeScene = null;
  let activeSceneId = null;
  let raycaster = null;

  // v3.1 Couple, Ink Trail & Compact Band state
  let coupleMod = null;
  let coupleEnabled = Boolean(options.couple);
  let coupleInst = null;
  let trailGroup = null;
  let trailCurve = null;
  let trailStops = [];
  let trailPoints = [];
  let trailProgress = 0;
  let trailWalkedGeo = null;
  let trailWalkedTotalIdx = 0;
  let trailTimeUniform = null;
  let trailThemeUniform = null;
  let trailPinAttr = null;
  let trailPinTex = null;
  let compactMode = false;
  let pendingGesture = null;

  // Camera, mood & orbit spring state
  const camPos = [0, 5.2, 10.2];
  const camPosV = [0, 0, 0];
  const camTarget = [0, 1.2, 0];
  const camTargetV = [0, 0, 0];
  let goalPos = [0, 5.2, 10.2];
  let goalTarget = [0, 1.2, 0];
  let goalMood = null;
  let skyCol = null;
  let goalSkyCol = null;
  let currentLightDir = [0.55, 0.85, 0.65];
  let goalLightDir = [0.55, 0.85, 0.65];
  let progressVal = null;

  const MAX_YAW = 25 * Math.PI / 180;
  const MAX_PITCH = 11 * Math.PI / 180;
  let orbitYaw = 0;
  let orbitYawV = 0;
  let orbitPitch = 0;
  let orbitPitchV = 0;
  let targetYaw = 0;
  let targetPitch = 0;
  let dragging = false;
  let pointerId = null;
  let dragStartX = 0;
  let dragStartY = 0;
  let dragLastX = 0;
  let dragLastY = 0;
  let dragDist = 0;
  let dragStartT = 0;
  let deviceTiltX = 0;
  let deviceTiltY = 0;

  // Frame governor & telemetry
  let simTime = 0;
  let lastFrameAt = 0;
  let lastActivityAt = performance.now();
  let highFpsUntil = performance.now() + 1800;
  let pulseUntil = 0;
  let pulseRing = null;
  let frameMsAvg = 16.7;
  let fpsAvg = 60;
  let lastDebugUpdate = 0;
  let renderedFirstFrame = false;

  const stats = {
    mode: 'poster',
    fps: 0,
    frameMs: 0,
    renders: 0,
    calls: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
    running: false,
    scene: currentSceneId,
    dayId: currentDay,
  };

  function wake(boostMs = 1500) {
    const now = performance.now();
    lastActivityAt = now;
    if (boostMs > 0) highFpsUntil = Math.max(highFpsUntil, now + boostMs);
    if (loaded && !paused && !sheetOpen && visible && !document.hidden && !destroyed && !sharedContextLost) {
      if (!rafId) {
        lastFrameAt = now;
        stats.running = true;
        rafId = requestAnimationFrame(loop);
      }
    }
  }

  function stopLoop() {
    stats.running = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function updatePoster() {
    if (posterEl) posterEl.innerHTML = poster(currentSceneId, { theme: currentTheme });
  }

  function computeMood(f) {
    const isDark = currentTheme === 'dark';
    const m = (f && f.mood) || {};
    const effectiveNight = isDark || Boolean(m.night);
    const skyHex = isDark
      ? (m.darkSky ?? PALETTE.darkBg)
      : (m.sky ?? (m.night ? 0x161d38 : PALETTE.paper));
    const light = m.lightDir || (effectiveNight ? [-0.35, 0.72, 0.65] : [0.55, 0.85, 0.65]);
    return { skyHex, light, effectiveNight };
  }

  function applySceneBackground(snap = true) {
    if (!threeScene || !THREE) return;
    const { skyHex, light, effectiveNight } = computeMood(goalMood);
    if (!skyCol) skyCol = new THREE.Color(skyHex);
    if (!goalSkyCol) goalSkyCol = new THREE.Color(skyHex);
    goalSkyCol.setHex(skyHex);
    goalLightDir = [...light];
    if (snap) {
      skyCol.copy(goalSkyCol);
      currentLightDir = [...goalLightDir];
    }
    threeScene.background = skyCol;
    threeScene.fog = new THREE.FogExp2(skyCol.getHex(), 0.02);
    if (kit) {
      kit.setTheme(effectiveNight ? 'dark' : 'light');
      kit.setLightDir(currentLightDir[0], currentLightDir[1], currentLightDir[2]);
    }
    if (activeScene && typeof activeScene.setTheme === 'function') {
      activeScene.setTheme(effectiveNight ? 'dark' : 'light');
    }
  }

  let lastW = 0;
  let lastH = 0;

  function resize() {
    if (!renderer || !camera || sharedRendererOwner !== slot) return;
    const w = Math.max(1, canvasWrap.clientWidth || slot.clientWidth || 360);
    const h = Math.max(1, canvasWrap.clientHeight || slot.clientHeight || 225);
    if (w === lastW && h === lastH) return;
    lastW = w;
    lastH = h;
    const coarse = isCoarsePointer();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    wake(400);
  }

  function snapCameraToFocus(f) {
    goalPos = [...f.pos];
    goalTarget = [...f.target];
    goalMood = f;
    for (let i = 0; i < 3; i++) {
      camPos[i] = goalPos[i];
      camTarget[i] = goalTarget[i];
      camPosV[i] = 0;
      camTargetV[i] = 0;
    }
    applySceneBackground(true);
  }

  function setCameraGoal(f) {
    goalPos = [...f.pos];
    goalTarget = [...f.target];
    goalMood = f;
    applySceneBackground(false);
    wake(2200);
  }

  function disposeTrail() {
    if (!trailGroup) return;
    if (threeScene) threeScene.remove(trailGroup);
    if (trailPinTex) { trailPinTex.dispose(); trailPinTex = null; }
    if (kit) kit.disposeObject(trailGroup);
    trailGroup = null;
    trailCurve = null;
    trailPoints = [];
    trailWalkedGeo = null;
    trailWalkedTotalIdx = 0;
    trailTimeUniform = null;
    trailThemeUniform = null;
    trailPinAttr = null;
  }

  function syncTrailVisuals() {
    if (trailWalkedGeo && trailWalkedTotalIdx > 0) {
      const segs = Math.max(0, Math.round(trailProgress * 56));
      const count = segs <= 0 ? 0 : Math.min(trailWalkedTotalIdx, Math.floor((segs / 56) * trailWalkedTotalIdx / 3) * 3);
      trailWalkedGeo.setDrawRange(0, count);
    }
    if (trailPinAttr && trailStops.length) {
      const activeIdx = Math.round(trailProgress * (trailStops.length - 1));
      for (let i = 0; i < trailStops.length; i++) {
        trailPinAttr.setX(i, i === activeIdx ? 1 : 0);
      }
      trailPinAttr.needsUpdate = true;
    }
  }

  function disposeCouple() {
    if (!coupleInst) return;
    if (threeScene) threeScene.remove(coupleInst.group);
    try { coupleInst.dispose(); } catch { /* ignore */ }
    coupleInst = null;
  }

  function sampleTrailAnchors(dayId, count) {
    const n = Math.max(2, count);
    const map = activeScene?.trailAnchors || {};
    const raw = map[dayId] || map.default || null;
    if (raw && raw.length >= 2) {
      const vecs = raw.map((p) => new THREE.Vector3(p[0], p[1] || 0.06, p[2]));
      const baseCurve = new THREE.CatmullRomCurve3(vecs);
      const pts = [];
      for (let i = 0; i < n; i++) {
        pts.push(baseCurve.getPointAt(n === 1 ? 0.5 : i / (n - 1)));
      }
      return pts;
    }
    // Scenic fallback arc across foreground of the diorama
    const pts = [];
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      const a = 2.35 - u * 1.95;
      pts.push(new THREE.Vector3(Math.cos(a) * 2.55, 0.06, Math.sin(a) * 2.15 + 0.35));
    }
    return pts;
  }

  function rebuildTrail() {
    disposeTrail();
    if (!THREE || !threeScene || !kit || !activeScene) return;
    if (!trailStops.length) return;

    const pts = sampleTrailAnchors(currentDay, Math.max(2, trailStops.length));
    trailPoints = pts;
    trailCurve = new THREE.CatmullRomCurve3(pts);

    trailGroup = new THREE.Group();
    trailTimeUniform = { value: simTime };
    trailThemeUniform = { value: currentTheme === 'dark' ? 1 : 0 };

    // 1. Remaining unwalked trail: crisp dotted Prussian-ink ribbon (1 draw call)
    const dotGeo = new THREE.TubeGeometry(trailCurve, 56, 0.072, 6, false);
    const dotMat = new THREE.ShaderMaterial({
      vertexShader: DOTTED_TRAIL_VERT,
      fragmentShader: DOTTED_TRAIL_FRAG,
      transparent: true,
      uniforms: {
        uTheme: trailThemeUniform,
        uDashCount: { value: Math.max(12, Math.round(trailCurve.getLength() * 5.2)) },
      },
    });
    trailGroup.add(new THREE.Mesh(dotGeo, dotMat));

    // 2. Walked trail (0 -> trailProgress): thicker holo gradient sakura -> lilac ribbon (1 draw call)
    trailWalkedGeo = new THREE.TubeGeometry(trailCurve, 56, 0.098, 6, false);
    trailWalkedTotalIdx = trailWalkedGeo.index ? trailWalkedGeo.index.count : trailWalkedGeo.attributes.position.count;
    const walkedMat = new THREE.ShaderMaterial({
      vertexShader: DOTTED_TRAIL_VERT,
      fragmentShader: WALKED_TRAIL_FRAG,
      transparent: true,
      uniforms: { uTime: trailTimeUniform },
    });
    trailGroup.add(new THREE.Mesh(trailWalkedGeo, walkedMat));

    // 3. Numbered camera-facing station-pin billboard sprites in day colour + pulsing active pin (1 draw call!)
    const pinCount = trailStops.length;
    const lineHex = DAY_TO_COLOR[currentDay] || '#0072bc';
    trailPinTex = makePinAtlasTexture(THREE, lineHex);
    const quadGeo = new THREE.PlaneGeometry(0.56, 0.56);
    const tileArr = new Float32Array(pinCount * 2);
    const activeArr = new Float32Array(pinCount);
    for (let i = 0; i < pinCount; i++) {
      const n = i % 16;
      tileArr[i * 2] = n % 4;
      tileArr[i * 2 + 1] = 3 - Math.floor(n / 4);
      activeArr[i] = 0;
    }
    quadGeo.setAttribute('aTile', new THREE.InstancedBufferAttribute(tileArr, 2));
    trailPinAttr = new THREE.InstancedBufferAttribute(activeArr, 1);
    quadGeo.setAttribute('aActive', trailPinAttr);

    const pinMat = trailPinTex
      ? new THREE.ShaderMaterial({
          vertexShader: PIN_VERT,
          fragmentShader: PIN_FRAG,
          transparent: true,
          depthTest: true,
          uniforms: { uMap: { value: trailPinTex }, uTime: trailTimeUniform },
        })
      : kit.HoloMaterial({ base: 0xffffff, accent: PALETTE.tokyo, iridescence: 0.35, inkRim: 0.7 });

    const pinInst = new THREE.InstancedMesh(quadGeo, pinMat, pinCount);
    pinInst.userData.trailStops = trailStops;
    pinInst.frustumCulled = false;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < pinCount; i++) {
      const p = trailPoints[Math.min(i, trailPoints.length - 1)];
      dummy.position.set(p.x, p.y + 0.36, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      pinInst.setMatrixAt(i, dummy.matrix);
    }
    pinInst.instanceMatrix.needsUpdate = true;
    trailGroup.add(pinInst);
    threeScene.add(trailGroup);

    syncTrailVisuals();
    if (coupleInst && coupleEnabled) {
      coupleInst.setPoseAlong(trailCurve, trailProgress, { distDelta: 0 });
    }
  }

  async function ensureCouple() {
    if (!coupleEnabled || !THREE || !threeScene || !kit || destroyed) return;
    if (!coupleMod) {
      coupleMod = await import('./couple3d.js');
    }
    if (destroyed || !coupleEnabled || coupleInst) return;
    const isGlobe = activeSceneId === 'flight-out' || activeSceneId === 'flight-home';
    // Storybook protagonist scale (~1.8-2.0x diorama scale) so Mykola & Киця read warmly in hero & 140px band!
    coupleInst = coupleMod.createCouple(THREE, kit, {
      theme: currentTheme,
      scale: isGlobe ? 0.5 : 0.92,
    });
    threeScene.add(coupleInst.group);
    if (trailCurve) {
      coupleInst.setPoseAlong(trailCurve, trailProgress, { distDelta: 0 });
    } else {
      const f = getFocusPoint(activeScene, currentDay, currentFocus);
      coupleInst.group.position.set(f.target[0] * 0.45, isGlobe ? 2.15 : 0.05, Math.min(2.6, f.target[2] + 1.2));
    }
    if (pendingGesture) {
      coupleInst.setGesture(pendingGesture);
      pendingGesture = null;
    }
    wake(1200);
  }

  function disposeActiveScene() {
    disposeTrail();
    disposeCouple();
    if (!activeScene) return;
    if (threeScene && activeScene.group) {
      threeScene.remove(activeScene.group);
    }
    try {
      if (typeof activeScene.dispose === 'function') activeScene.dispose();
    } catch { /* ignore */ }
    if (kit && activeScene.group) kit.disposeObject(activeScene.group);
    if (pulseRing) {
      if (threeScene) threeScene.remove(pulseRing);
      pulseRing.geometry?.dispose();
      pulseRing.material?.dispose();
      pulseRing = null;
    }
    activeScene = null;
    activeSceneId = null;
    if (renderer) renderer.renderLists?.dispose();
  }

  async function loadSceneById(sceneId, snap = false) {
    if (!THREE || destroyed) return false;
    const entry = sceneRegistry.get(sceneId);
    if (!entry) return false;
    let mod;
    try {
      mod = typeof entry === 'function' ? await entry() : entry;
    } catch {
      return false;
    }
    if (destroyed) return false;

    const builder =
      (typeof mod.build === 'function' && mod.build) ||
      (mod.scenes && typeof mod.scenes[sceneId]?.build === 'function' && mod.scenes[sceneId].build) ||
      (typeof mod.default === 'function' && mod.default);
    if (!builder) return false;

    disposeActiveScene();
    kit = createKit(THREE, BufferGeometryUtils);
    const built = builder(THREE, kit, { sceneId, dayId: currentDay, theme: currentTheme });
    if (!built || !built.group) return false;

    activeScene = built;
    activeSceneId = sceneId;
    threeScene.add(built.group);

    // Build reusable stamp pulse ring
    const pGeo = new THREE.RingGeometry(0.4, 0.56, 36);
    pGeo.rotateX(-Math.PI / 2);
    const pMat = new THREE.MeshBasicMaterial({
      color: PALETTE.sakura,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    pulseRing = new THREE.Mesh(pGeo, pMat);
    pulseRing.position.y = 0.08;
    pulseRing.visible = false;
    threeScene.add(pulseRing);

    const f = getFocusPoint(activeScene, currentDay, currentFocus);
    if (snap) snapCameraToFocus(f);
    else setCameraGoal(f);
    if (progressVal != null && typeof activeScene.setProgress === 'function') {
      activeScene.setProgress(progressVal);
    }
    if (typeof activeScene.setDay === 'function') {
      activeScene.setDay(currentDay);
    }
    if (trailStops.length) rebuildTrail();
    if (coupleEnabled) await ensureCouple();

    stats.scene = sceneId;
    stats.dayId = currentDay;
    return true;
  }

  function renderOneFrame(now, dt) {
    if (!renderer || !threeScene || !camera || !activeScene) return;
    if (sharedContextLost || renderer.getContext?.().isContextLost?.()) {
      onContextLost();
      return;
    }
    if (sharedRendererOwner !== slot) {
      sharedRendererOwner = slot;
      lastW = 0;
      lastH = 0;
      canvasWrap.appendChild(renderer.domElement);
    }
    resize();

    const t0 = performance.now();
    simTime += dt;
    if (kit) {
      kit.setTime(simTime);
      kit.setTilt(orbitYaw / MAX_YAW + deviceTiltX * 0.6, orbitPitch / MAX_PITCH + deviceTiltY * 0.6);
    }

    // Smooth ~1.2s spring fly-over between day compositions (or tight couple-follow framing in compact 140px band!)
    const override = activeScene && typeof activeScene.getCameraOverride === 'function'
      ? activeScene.getCameraOverride(currentDay)
      : null;
    let effGoalPos = override?.pos || goalPos;
    let effGoalTarget = override?.target || goalTarget;

    if (compactMode && coupleInst && coupleInst.group.visible) {
      // Compact 390x140 band: frame storybook couple at ~50-55% band height, centred-left of travel direction!
      const cp = coupleInst.group.position;
      let leadX = 0.65;
      if (trailCurve) {
        const tan = trailCurve.getTangentAt(Math.max(0.01, Math.min(0.99, trailProgress)));
        leadX = tan.x >= 0 ? 0.85 : -0.85;
      }
      effGoalPos = [cp.x + leadX * 0.45, cp.y + 2.05, cp.z + 5.2];
      effGoalTarget = [cp.x + leadX * 0.65, cp.y + 0.96, cp.z];
    } else if (coupleInst && coupleEnabled && coupleInst.group.visible && trailCurve) {
      // Gentle camera follow (~26%) along active trail while preserving iconic landmark composition
      const cp = coupleInst.group.position;
      effGoalTarget = [
        effGoalTarget[0] * 0.72 + cp.x * 0.28,
        effGoalTarget[1] * 0.76 + (cp.y + 0.85) * 0.24,
        effGoalTarget[2] * 0.72 + cp.z * 0.28,
      ];
      effGoalPos = [
        effGoalPos[0] * 0.84 + (cp.x + 0.5) * 0.16,
        effGoalPos[1] * 0.88 + (cp.y + 3.4) * 0.12,
        effGoalPos[2] * 0.84 + (cp.z + 7.2) * 0.16,
      ];
    }

    const omega = compactMode ? 6.5 : 3.9;
    for (let i = 0; i < 3; i++) {
      [camPos[i], camPosV[i]] = springStep(camPos[i], camPosV[i], effGoalPos[i], omega, dt);
      [camTarget[i], camTargetV[i]] = springStep(camTarget[i], camTargetV[i], effGoalTarget[i], omega, dt);
    }

    // Smooth per-day mood sky, light-dir & compact-mode atmospheric depth fog
    if (skyCol && goalSkyCol) {
      const k = 1 - Math.exp(-4.2 * Math.max(0.016, dt));
      skyCol.lerp(goalSkyCol, k);
      if (threeScene.fog) {
        threeScene.fog.color.copy(skyCol);
        const wantFog = compactMode ? 0.048 : 0.019;
        threeScene.fog.density += (wantFog - threeScene.fog.density) * k;
      }
      for (let i = 0; i < 3; i++) currentLightDir[i] += (goalLightDir[i] - currentLightDir[i]) * k;
      if (kit) kit.setLightDir(currentLightDir[0], currentLightDir[1], currentLightDir[2]);
    }
    if (trailTimeUniform) trailTimeUniform.value = simTime;
    if (trailThemeUniform) trailThemeUniform.value = currentTheme === 'dark' ? 1 : 0;

    // Orbit spring-back when not dragging
    const yawGoal = dragging ? targetYaw : deviceTiltX * 0.16;
    const pitchGoal = dragging ? targetPitch : deviceTiltY * 0.08;
    const orbOmega = dragging ? 16 : 6.2;
    [orbitYaw, orbitYawV] = springStep(orbitYaw, orbitYawV, yawGoal, orbOmega, dt);
    [orbitPitch, orbitPitchV] = springStep(orbitPitch, orbitPitchV, pitchGoal, orbOmega, dt);

    // Apply orbit offset around camTarget
    const dx = camPos[0] - camTarget[0];
    const dy = camPos[1] - camTarget[1];
    const dz = camPos[2] - camTarget[2];
    const cosY = Math.cos(orbitYaw);
    const sinY = Math.sin(orbitYaw);
    const rx = dx * cosY + dz * sinY;
    const rz = -dx * sinY + dz * cosY;
    const ry = dy + orbitPitch * Math.hypot(dx, dz) * 0.55;

    camera.position.set(camTarget[0] + rx, Math.max(0.7, camTarget[1] + ry), camTarget[2] + rz);
    camera.lookAt(camTarget[0], camTarget[1], camTarget[2]);

    // Update scene ambient motion & 3D couple walk/gestures
    if (typeof activeScene.update === 'function') {
      activeScene.update(simTime, dt);
    }
    if (coupleInst && coupleEnabled) {
      coupleInst.update(simTime, dt);
    }

    // Update pulse ring animation
    if (pulseRing && pulseUntil > now) {
      const p = 1 - (pulseUntil - now) / 760;
      pulseRing.visible = true;
      const sc = 1 + p * 8.5;
      pulseRing.scale.set(sc, sc, sc);
      pulseRing.material.opacity = (1 - p) * 0.72;
    } else if (pulseRing && pulseRing.visible) {
      pulseRing.visible = false;
    }

    renderer.render(threeScene, camera);
    stats.renders += 1;

    if (!renderedFirstFrame) {
      renderedFirstFrame = true;
      slot.classList.add('c3d-ready');
      stats.mode = '3d';
    }

    const elapsed = performance.now() - t0;
    frameMsAvg += (elapsed - frameMsAvg) * 0.15;
    if (dt > 0.001) fpsAvg += ((1 / dt) - fpsAvg) * 0.12;

    stats.fps = Math.round(fpsAvg);
    stats.frameMs = Number(frameMsAvg.toFixed(2));
    stats.calls = renderer.info.render.calls;
    stats.triangles = renderer.info.render.triangles;
    stats.geometries = renderer.info.memory.geometries;
    stats.textures = renderer.info.memory.textures;
    stats.scene = activeSceneId || currentSceneId;
    stats.dayId = currentDay;

    if (debugEl && now - lastDebugUpdate > 240) {
      lastDebugUpdate = now;
      debugEl.textContent =
        `${stats.scene} · ${stats.dayId}\n` +
        `${stats.fps} fps · ${stats.frameMs.toFixed(1)} ms\n` +
        `draws ${stats.calls} · tris ${stats.triangles}`;
    }
  }

  function loop(now) {
    rafId = 0;
    if (destroyed || paused || sheetOpen || !visible || document.hidden || sharedContextLost) {
      stats.running = false;
      return;
    }

    const reduced = isReducedMotion();
    const idleMs = now - lastActivityAt;

    // Auto-stop after 10s idle (or after first frame under reduced motion)
    if (!dragging && (idleMs > 10000 || (reduced && renderedFirstFrame && now > highFpsUntil))) {
      stats.running = false;
      return;
    }

    const targetStep = (dragging || now < highFpsUntil) ? 14 : 32; // ~60fps active, ~30fps ambient
    const rawDelta = now - lastFrameAt;
    if (rawDelta >= targetStep || !renderedFirstFrame) {
      const dt = Math.min(0.05, Math.max(0.004, rawDelta / 1000));
      lastFrameAt = now;
      renderOneFrame(now, reduced ? 0 : dt);
    }

    rafId = requestAnimationFrame(loop);
  }

  async function maybeBoot3D() {
    if (destroyed || loaded || loading || (!visible && !nearViewport) || !idleFired) return;
    if (!supports3D()) {
      if (debugEl) debugEl.textContent = `${currentSceneId} · poster mode`;
      return;
    }
    loading = true;
    try {
      const libs = await loadThree();
      if (destroyed) return;
      THREE = libs.THREE;
      BufferGeometryUtils = libs.BufferGeometryUtils;
      renderer = getSharedRenderer(THREE);
      sharedRendererOwner = slot;
      canvasWrap.appendChild(renderer.domElement);

      threeScene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(36, 16 / 10, 0.2, 85);
      raycaster = new THREE.Raycaster();
      resize();

      const ok = await loadSceneById(currentSceneId, true);
      if (!ok || destroyed) {
        if (debugEl) debugEl.textContent = `${currentSceneId} · poster fallback`;
        loading = false;
        return;
      }

      loaded = true;
      loading = false;
      lastFrameAt = performance.now();
      renderOneFrame(lastFrameAt, 0.016);
      if (visible) wake(1600);
      else stopLoop();
    } catch {
      loading = false;
      slot.classList.remove('c3d-ready');
      stats.mode = 'poster';
      if (debugEl) debugEl.textContent = `${currentSceneId} · poster fallback`;
    }
  }

  // ── Pointer Orbit + Tap Picking ───────────────────────────────────────────
  function onPointerDown(e) {
    if (!loaded || e.target.closest('.c3d-tilt-btn')) return;
    dragging = true;
    pointerId = e.pointerId;
    dragStartX = dragLastX = e.clientX;
    dragStartY = dragLastY = e.clientY;
    dragDist = 0;
    dragStartT = performance.now();
    try { canvasWrap.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    wake(2000);
  }

  function onPointerMove(e) {
    if (!dragging || e.pointerId !== pointerId) return;
    const dx = e.clientX - dragLastX;
    const dy = e.clientY - dragLastY;
    dragLastX = e.clientX;
    dragLastY = e.clientY;
    dragDist += Math.hypot(dx, dy);

    const w = Math.max(120, canvasWrap.clientWidth);
    const h = Math.max(120, canvasWrap.clientHeight);
    targetYaw = Math.max(-MAX_YAW, Math.min(MAX_YAW, targetYaw - (dx / w) * 1.4));
    targetPitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, targetPitch + (dy / h) * 0.7));
    if (activeScene && typeof activeScene.onDrag === 'function') {
      activeScene.onDrag(dx / w, dy / h, targetYaw);
    }
    wake(2000);
  }

  function handleTap(clientX, clientY) {
    if (!activeScene || !raycaster || !camera) return;
    const rect = canvasWrap.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(ndc, camera);
    let hitId = null;
    let hitPoint = null;
    if (typeof activeScene.pick === 'function') {
      hitId = activeScene.pick(raycaster);
    }
    if (!hitId && trailGroup) {
      const pinHits = raycaster.intersectObjects(trailGroup.children, true);
      for (const h of pinHits) {
        if (h.object.userData?.trailStops && h.instanceId != null) {
          const st = h.object.userData.trailStops[h.instanceId];
          if (st && st.id) { hitId = st.id; hitPoint = h.point; break; }
        }
      }
    }
    if (!hitId) {
      const hits = raycaster.intersectObjects(activeScene.group.children, true);
      for (const h of hits) {
        let cur = h.object;
        while (cur) {
          if (cur.userData && cur.userData.stopId) {
            hitId = cur.userData.stopId;
            hitPoint = h.point;
            break;
          }
          cur = cur.parent;
        }
        if (hitId) break;
      }
    }
    if (hitId && activeScene && typeof activeScene.onTap === 'function') {
      activeScene.onTap(hitId, hitPoint);
      wake(2200);
    }
    if (hitId && onLandmark) onLandmark(hitId);
  }

  function onPointerUp(e) {
    if (!dragging || e.pointerId !== pointerId) return;
    dragging = false;
    try { canvasWrap.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
    const elapsed = performance.now() - dragStartT;
    if (dragDist < 7 && elapsed < 340) {
      handleTap(e.clientX, e.clientY);
    }
    targetYaw = 0;
    targetPitch = 0;
    wake(2200);
  }

  canvasWrap.addEventListener('pointerdown', onPointerDown);
  canvasWrap.addEventListener('pointermove', onPointerMove);
  canvasWrap.addEventListener('pointerup', onPointerUp);
  canvasWrap.addEventListener('pointercancel', onPointerUp);

  // Tilt button handler (user-tap gated permission)
  async function onTiltClick() {
    const ok = await enableTilt();
    if (tiltBtn) tiltBtn.setAttribute('aria-pressed', ok ? 'true' : 'false');
    if (ok) wake(2500);
  }
  if (tiltBtn) tiltBtn.addEventListener('click', onTiltClick);

  const offTilt = onTilt((tx, ty) => {
    deviceTiltX = tx;
    deviceTiltY = ty;
    wake(1200);
  });

  // WebGL context lost & restored handlers → graceful instant poster fallback & clean restore
  const onContextLost = () => {
    stopLoop();
    renderedFirstFrame = false;
    slot.classList.remove('c3d-ready');
    stats.mode = 'poster';
    if (debugEl) debugEl.textContent = `${currentSceneId} · context lost (poster)`;
  };
  const onContextRestored = () => {
    if (destroyed || !loaded) return;
    lastW = 0;
    lastH = 0;
    lastFrameAt = performance.now();
    renderOneFrame(lastFrameAt, 0.016);
    wake(1600);
  };
  contextLostHandlers.add(onContextLost);
  contextRestoredHandlers.add(onContextRestored);

  // Visibility, Intersection, Resize, Sheet bus listeners
  const onVisibility = () => {
    if (document.hidden) stopLoop();
    else wake(1200);
  };
  document.addEventListener('visibilitychange', onVisibility);

  let ro = null;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => resize());
    ro.observe(slot);
  } else {
    window.addEventListener('resize', resize, { passive: true });
  }

  let io = null;
  let bootIo = null;
  if (typeof IntersectionObserver !== 'undefined') {
    io = new IntersectionObserver((entries) => {
      const ent = entries[entries.length - 1];
      visible = Boolean(ent && ent.isIntersecting && ent.intersectionRatio >= 0.1);
      if (visible) {
        nearViewport = true;
        maybeBoot3D();
        wake(1200);
      } else {
        stopLoop();
      }
    }, { threshold: [0, 0.1, 0.25] });
    io.observe(slot);

    // Preload observer: mounts 1 crisp frame after idle when within 150px of viewport (never fetches Three.js off-screen at load; zero ongoing rAF until visible >= 10%)
    bootIo = new IntersectionObserver((entries) => {
      const ent = entries[entries.length - 1];
      if (ent && ent.isIntersecting) {
        nearViewport = true;
        maybeBoot3D();
        bootIo.disconnect();
        bootIo = null;
      }
    }, { rootMargin: '150px 0px' });
    bootIo.observe(slot);
  } else {
    visible = true;
    nearViewport = true;
  }

  // Idle gate before lazy-importing Three.js
  let idleHandle = 0;
  const triggerIdle = () => {
    idleFired = true;
    maybeBoot3D();
  };
  if (typeof requestIdleCallback === 'function') {
    idleHandle = requestIdleCallback(triggerIdle, { timeout: 900 });
  } else {
    idleHandle = setTimeout(triggerIdle, 120);
  }

  // Optional bus integration (`sheet:open` / `sheet:close` / `theme:change`)
  const onSheetOpen = () => { sheetOpen = true; stopLoop(); };
  const onSheetClose = () => { sheetOpen = false; wake(1200); };
  const onThemeEvent = (detail) => {
    if (detail && detail.theme) controller.setTheme(detail.theme);
  };
  if (bus && typeof bus.on === 'function') {
    bus.on('sheet:open', onSheetOpen);
    bus.on('sheet:close', onSheetClose);
    bus.on('theme:change', onThemeEvent);
  }

  // ── Public Controller ─────────────────────────────────────────────────────
  const controller = {
    async setDay(dayId, focusOrOpts = null) {
      if (destroyed) return;
      currentDay = dayId || currentDay;
      const explicitScene = focusOrOpts && typeof focusOrOpts === 'object' && focusOrOpts.scene ? focusOrOpts.scene : null;
      currentFocus = focusOrOpts && typeof focusOrOpts === 'object' && 'focus' in focusOrOpts ? focusOrOpts.focus : focusOrOpts;
      const nextSceneId = resolveSceneId(currentDay, explicitScene);
      const sceneChanged = nextSceneId !== currentSceneId;
      currentSceneId = nextSceneId;
      stats.dayId = currentDay;
      stats.scene = currentSceneId;
      updatePoster();

      if (!loaded) {
        maybeBoot3D();
        return;
      }

      if (sceneChanged || nextSceneId !== activeSceneId) {
        slot.classList.remove('c3d-ready');
        renderedFirstFrame = false;
        const ok = await loadSceneById(currentSceneId, false);
        if (ok && !destroyed) {
          lastFrameAt = performance.now();
          renderOneFrame(lastFrameAt, 0.016);
          wake(1800);
        }
      } else if (activeScene) {
        if (typeof activeScene.setDay === 'function') activeScene.setDay(currentDay);
        setCameraGoal(getFocusPoint(activeScene, currentDay, currentFocus));
        if (isReducedMotion()) renderOneFrame(performance.now(), 0);
      }
    },

    setProgress(p) {
      if (destroyed) return;
      progressVal = Math.max(0, Math.min(1, Number(p) || 0));
      if (activeScene && typeof activeScene.setProgress === 'function') {
        activeScene.setProgress(progressVal);
        if (loaded) {
          renderOneFrame(performance.now(), 0.016);
          wake(1000);
        }
      }
    },

    setCouple(on) {
      if (destroyed) return;
      coupleEnabled = Boolean(on);
      if (coupleEnabled) {
        if (coupleInst) {
          coupleInst.group.visible = true;
          if (loaded) { renderOneFrame(performance.now(), 0.016); wake(1200); }
        } else if (loaded) {
          ensureCouple();
        }
      } else if (coupleInst) {
        coupleInst.group.visible = false;
        if (loaded) renderOneFrame(performance.now(), 0.016);
      }
    },

    setTrail(dayId, stops = []) {
      if (destroyed) return;
      if (dayId) currentDay = dayId;
      trailStops = Array.isArray(stops) ? stops.filter(Boolean) : [];
      if (loaded) {
        rebuildTrail();
        renderOneFrame(performance.now(), 0.016);
        wake(800);
      }
    },

    setTrailProgress(p, { scrub = false } = {}) {
      if (destroyed) return;
      const nextP = Math.max(0, Math.min(1, Number(p) || 0));
      const delta = nextP - trailProgress;
      trailProgress = nextP;
      syncTrailVisuals();
      if (coupleInst && coupleEnabled && trailCurve) {
        const len = trailCurve.getLength();
        coupleInst.setPoseAlong(trailCurve, trailProgress, { distDelta: delta * len });
        if (loaded) {
          if (isReducedMotion()) {
            renderOneFrame(performance.now(), 0);
          } else {
            wake(scrub ? 650 : 1200);
          }
        }
      }
    },

    async travelTo(stopIndex, { mode = 'walk', duration = 1100 } = {}) {
      if (destroyed || !trailStops.length) return;
      const idx = Math.max(0, Math.min(trailStops.length - 1, Number(stopIndex) || 0));
      const targetP = trailStops.length <= 1 ? 0.5 : idx / (trailStops.length - 1);
      const stop = trailStops[idx];
      if (!coupleEnabled) {
        coupleEnabled = true;
        if (loaded) await ensureCouple();
      }
      if (!coupleInst || !trailCurve || !loaded) {
        trailProgress = targetP;
        return;
      }
      // Build sub-curve points from current trailProgress -> targetP
      const steps = 10;
      const pts = [];
      for (let i = 0; i <= steps; i++) {
        const u = trailProgress + (targetP - trailProgress) * (i / steps);
        pts.push(trailCurve.getPointAt(Math.max(0.001, Math.min(0.999, u))));
      }
      wake(duration + 1800);
      await coupleInst.walkTo(pts, { mode, duration });
      trailProgress = targetP;
      syncTrailVisuals();
      if (!destroyed && coupleInst && coupleMod?.gestureForStop) {
        if (camera) coupleInst.lookAt(camera.position);
        coupleInst.setGesture(coupleMod.gestureForStop(stop));
        wake(1800);
      }
    },

    gesture(name) {
      if (destroyed) return;
      if (coupleInst) {
        if (camera && name !== 'idle') coupleInst.lookAt(camera.position);
        coupleInst.setGesture(name);
        wake(2000);
      } else {
        pendingGesture = name;
      }
    },

    setCompact(on) {
      if (destroyed) return;
      compactMode = Boolean(on);
      slot.classList.toggle('c3d-compact', compactMode);
      resize();
      wake(1200);
    },

    pulseStamp() {
      if (destroyed) return;
      slot.classList.remove('c3d-pulsing');
      void slot.offsetWidth;
      slot.classList.add('c3d-pulsing');
      setTimeout(() => slot.classList.remove('c3d-pulsing'), 780);
      pulseUntil = performance.now() + 760;
      orbitPitchV += 0.45;
      if (coupleInst && coupleEnabled) {
        coupleInst.setGesture('cheer');
      }
      wake(2200);
    },

    setTheme(theme) {
      if (destroyed) return;
      currentTheme = theme === 'dark' ? 'dark' : 'light';
      updatePoster();
      applySceneBackground();
      if (coupleInst) coupleInst.setTheme(currentTheme);
      if (loaded) {
        renderOneFrame(performance.now(), 0);
        wake(600);
      }
    },

    pause() {
      paused = true;
      stopLoop();
    },

    resume() {
      paused = false;
      wake(1200);
    },

    destroy() {
      if (destroyed) return;
      destroyed = true;
      stopLoop();
      if (typeof cancelIdleCallback === 'function' && idleHandle) {
        try { cancelIdleCallback(idleHandle); } catch { /* ignore */ }
      } else if (idleHandle) {
        clearTimeout(idleHandle);
      }
      if (io) io.disconnect();
      if (bootIo) bootIo.disconnect();
      if (ro) ro.disconnect();
      else window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
      canvasWrap.removeEventListener('pointerdown', onPointerDown);
      canvasWrap.removeEventListener('pointermove', onPointerMove);
      canvasWrap.removeEventListener('pointerup', onPointerUp);
      canvasWrap.removeEventListener('pointercancel', onPointerUp);
      if (tiltBtn) tiltBtn.removeEventListener('click', onTiltClick);
      offTilt();
      contextLostHandlers.delete(onContextLost);
      contextRestoredHandlers.delete(onContextRestored);
      if (bus && typeof bus.off === 'function') {
        bus.off('sheet:open', onSheetOpen);
        bus.off('sheet:close', onSheetClose);
        bus.off('theme:change', onThemeEvent);
      }
      detachHolo();
      disposeActiveScene();
      if (renderer) {
        stats.geometries = renderer.info.memory.geometries;
        stats.textures = renderer.info.memory.textures;
        if (sharedRendererOwner === slot) {
          if (renderer.domElement.parentNode === canvasWrap) {
            canvasWrap.removeChild(renderer.domElement);
          }
          sharedRendererOwner = null;
        }
      }
      el.innerHTML = '';
    },

    getStats() {
      return { ...stats };
    },
  };

  return controller;
}

function cityToScene(name) {
  const s = String(name || '').toLowerCase();
  if (s.includes('osaka')) return 'osaka';
  if (s.includes('kyoto')) return 'kyoto';
  if (s.includes('nara')) return 'nara';
  if (s.includes('himeji') || s.includes('kobe')) return 'himeji-kobe';
  if (s.includes('bay') || s.includes('toyosu')) return 'tokyo-bay';
  return 'tokyo';
}

// ── City / Flight Transitions (ALWAYS resolves, <= 1.6s, tap-skippable) ─────
export function playTransition(kind = 'shinkansen', { from = '', to = '' } = {}) {
  if (typeof document === 'undefined' || isReducedMotion() || getQueryFlag('3d') === '0' || isSaveData() || !supports3D()) {
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    let settled = false;
    const overlay = document.createElement('div');
    overlay.className = 'c3d-trans';
    overlay.setAttribute('role', 'status');
    overlay.setAttribute('aria-live', 'polite');

    const safeFrom = String(from || '').replace(/[<>&"]/g, '');
    const safeTo = String(to || '').replace(/[<>&"]/g, '');
    const theme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';

    if (kind === 'flight') {
      const home = safeTo.toLowerCase().includes('munich') || safeTo.toLowerCase().includes('muc');
      overlay.innerHTML = `
        <div class="c3d-trans-stage">
          <div class="c3d-poster">${poster(home ? 'flight-home' : 'flight-out', { theme })}</div>
          <svg viewBox="0 0 640 400" style="position:absolute;inset:0;width:100%;height:100%;z-index:4">
            <path class="c3d-trans-arc" d="${home ? 'M522 264 Q320 82 118 240' : 'M120 264 Q320 82 522 238'}" fill="none" stroke="#ff8fb1" stroke-width="5" stroke-linecap="round"/>
          </svg>
          <div class="c3d-trans-label">
            <span>${safeFrom || (home ? 'HND' : 'MUC')} → ${safeTo || (home ? 'MUC' : 'HND')}</span>
            <span class="c3d-trans-skip">Tap to skip</span>
          </div>
        </div>`;
    } else {
      const destScene = cityToScene(safeTo);
      overlay.innerHTML = `
        <div class="c3d-trans-stage">
          <div class="c3d-poster">${poster(destScene, { theme })}</div>
          <div class="c3d-trans-door c3d-trans-door-l">
            <div style="position:absolute;inset:0;opacity:0.42;overflow:hidden">${poster('shinkansen', { theme })}</div>
          </div>
          <div class="c3d-trans-door c3d-trans-door-r">
            <div style="position:absolute;inset:0;opacity:0.42;overflow:hidden">${poster('shinkansen', { theme })}</div>
          </div>
          <div class="c3d-trans-train">
            <svg viewBox="0 0 640 400" style="width:100%;height:100%">
              <path d="M18 214 H392 C464 214 524 236 574 266 C584 272 578 282 560 282 H18 Z" fill="#f7f7f5" stroke="#1d2a4d" stroke-width="3.2"/>
              <path d="M18 254 H542" stroke="#0072bc" stroke-width="8"/>
              <path d="M18 266 H522" stroke="#9ff3e0" stroke-width="3"/>
              <path d="M396 226 C428 226 456 236 476 248 H396 Z" fill="#b9a6ff" stroke="#1d2a4d" stroke-width="2"/>
            </svg>
          </div>
          <div class="c3d-trans-label">
            <span>Nozomi · ${safeFrom || 'Tokyo'} → ${safeTo || 'Osaka'}</span>
            <span class="c3d-trans-skip">Tap to skip</span>
          </div>
        </div>`;
    }

    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
      overlay.remove();
      resolve();
    };

    const onKey = (e) => {
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') done();
    };

    overlay.addEventListener('click', done, { once: true });
    window.addEventListener('keydown', onKey);
    document.body.appendChild(overlay);
    const timer = setTimeout(done, 1450);
  });
}

// ── Optional Cinematic Interlude Backdrop (<= 8s, tap-skippable, instant on reduced motion)
export function playInterlude(kind = 'shinkansen', { from = '', to = '', lines = [] } = {}) {
  if (typeof document === 'undefined' || isReducedMotion() || getQueryFlag('3d') === '0' || isSaveData() || !supports3D()) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let settled = false;
    const overlay = document.createElement('div');
    overlay.className = 'c3d-interlude';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', `${from || ''} to ${to || ''} interlude`);

    const esc = (s) => String(s ?? '').replace(/[<>&"]/g, '');
    const theme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
    const sceneId = kind === 'flight'
      ? (String(to).toLowerCase().includes('munich') ? 'flight-home' : 'flight-out')
      : cityToScene(to || 'shinkansen');
    const copy = (lines && lines.length) ? lines : [`${from || 'Tokyo'} → ${to || 'Osaka'}`, `Hello, ${to || 'Japan'}.`];

    overlay.innerHTML = `
      <div class="c3d-interlude-card">
        <div class="c3d-poster">${poster(sceneId, { theme })}</div>
        <div class="holo-sheen"></div>
        <div class="c3d-interlude-lines">
          ${copy.map((ln, i) => `<p class="c3d-interlude-line" style="animation-delay:${i * 550}ms">${esc(ln)}</p>`).join('')}
        </div>
        <button type="button" class="c3d-interlude-skip">Continue →</button>
      </div>
    `;

    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
      overlay.remove();
      resolve();
    };
    const onKey = (e) => { if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') done(); };

    overlay.addEventListener('click', done, { once: true });
    window.addEventListener('keydown', onKey);
    document.body.appendChild(overlay);
    const dur = Math.min(7600, Math.max(2600, copy.length * 1400));
    const timer = setTimeout(done, dur);
  });
}
