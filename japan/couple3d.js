// japan/couple3d.js — Smooth Yūyake chibi 3D couple (Mykola & Киця):
// Articulated 6-bone rounded SkinnedMesh figurines (≤8 draws, ≤10k tris), hand-in-hand walk cycle,
// 10 expressive gestures, smooth travel vehicles (N700/Yamanote/taxi/boat), & character-select turntable.

import { springStep } from '../scene-motion.js';
import { coupleSvg, poster, attachHolo } from './art.js';
import { supports3D, createKit, getSharedRendererForSelect, loadThreeLibs } from './city3d.js';

export const COUPLE_PALETTE = Object.freeze({
  skin: 0xf7dfcc,
  blush: 0xf4a0a6,
  manTop: 0x3b486b,
  manLapel: 0x2c3652,
  manLegs: 0x282e45,
  hairM: 0x7b583a,
  hairMHi: 0x8f6948,
  eyeM: 0x2f4734,
  dress: 0xdc9ca0,
  dressDark: 0xc58288,
  hairW: 0x352624,
  eyeW: 0x3c261c,
  belt: 0xe3a826,
  collar: 0xfffdf8,
  scarf: 0xf4ead8,
  shoeM: 0x252838,
  shoeW: 0x7a4854,
  lipW: 0xc9646f,
  lipM: 0xa4665c,
  white: 0xffffff,
  ink: 0x2b2236,
});

export const GESTURES = Object.freeze([
  'idle', 'wave', 'bow', 'point', 'heart', 'photo', 'cheer', 'sad', 'think', 'rps',
]);

export const ARRIVE_GESTURE_BY_KIND = Object.freeze({
  food: 'heart',
  eat: 'heart',
  cafe: 'heart',
  sight: 'photo',
  view: 'photo',
  experience: 'photo',
  shrine: 'bow',
  torii: 'bow',
  temple: 'bow',
  nature: 'point',
  park: 'point',
  night: 'cheer',
  shop: 'cheer',
  stay: 'wave',
  transit: 'wave',
  flight: 'wave',
});

export function gestureForStop(stop) {
  if (!stop) return 'wave';
  const title = String(stop.title || '');
  if (/shrine|taisha|jing[uū]|temple|dera|ji\b|torii|buddha|pagoda/i.test(title)) return 'bow';
  const kind = String(stop.kind || 'sight').toLowerCase();
  return ARRIVE_GESTURE_BY_KIND[kind] || 'photo';
}

// ── Vertex-colored SkinnedMesh Holo + BackSide Ink Outline Shaders ──────────
const SKIN_VERT = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
attribute vec3 color;
uniform float uOutline;
varying vec3 vColor;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying vec3 vViewDir;

void main() {
  vColor = color;
  vec3 objectNormal = vec3(normal);
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  vec3 transformed = vec3(position);
  #include <skinning_vertex>
  if (uOutline > 0.0) {
    transformed += normalize(objectNormal) * uOutline;
  }
  vec4 wp = modelMatrix * vec4(transformed, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
  vViewDir = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const COUPLE_FRAG = /* glsl */ `
uniform float uTime;
uniform float uTheme;
uniform vec3 uLightDir;
varying vec3 vColor;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying vec3 vViewDir;

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(vViewDir);
  vec3 L = normalize(uLightDir);
  float ndl = dot(N, L) * 0.5 + 0.5;
  // Soft 4-band warm Animal-Crossing style toon + smooth lambert blend
  float softToon =
    smoothstep(0.16, 0.34, ndl) * 0.22 +
    smoothstep(0.46, 0.64, ndl) * 0.20 +
    smoothstep(0.74, 0.90, ndl) * 0.12 + 0.48;
  float lambert = mix(0.54, 1.04, ndl);
  float shade = mix(lambert, softToon, 0.45);

  // Warm low-sun Yūyake key light + cool edo-murasaki fill bounce
  vec3 sunTint = mix(vec3(1.03, 0.96, 0.88), vec3(1.00, 0.88, 0.74), uTheme);
  vec3 fillTint = mix(vec3(0.76, 0.70, 0.84), vec3(0.48, 0.42, 0.66), uTheme);
  float hemi = N.y * 0.5 + 0.5;
  vec3 lightCol = mix(fillTint, sunTint, clamp(ndl * 0.82 + hemi * 0.28, 0.0, 1.0));

  float ndv = clamp(dot(N, V), 0.0, 1.0);
  float fresnel = pow(1.0 - ndv, 2.5);

  vec3 col = vColor * shade * lightCol * mix(1.0, 0.92, uTheme);
  // Subtle velvety sunset rim highlight on sunlit silhouette
  vec3 rimGlow = mix(vec3(1.0, 0.84, 0.66), vec3(0.95, 0.76, 0.82), uTheme);
  col += rimGlow * fresnel * (0.24 + uTheme * 0.16) * (0.35 + 0.65 * ndl);

  // Very delicate soft sumi-murasaki contour only at extreme grazing angle
  vec3 inkCol = mix(vec3(0.24, 0.18, 0.30), vec3(0.86, 0.80, 0.92), uTheme);
  float rim = smoothstep(0.84, 0.97, 1.0 - ndv);
  col = mix(col, inkCol, rim * 0.24);

  col = clamp(col, 0.0, 1.0);
  gl_FragColor = vec4(col, 1.0);
}
`;

const OUTLINE_FRAG = /* glsl */ `
uniform float uTheme;
void main() {
  vec3 ink = mix(vec3(0.24, 0.18, 0.30), vec3(0.76, 0.72, 0.88), uTheme * 0.78);
  gl_FragColor = vec4(ink, 0.68);
}
`;

const SHADOW_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SHADOW_FRAG = /* glsl */ `
uniform float uTheme;
varying vec2 vUv;
void main() {
  float d = length((vUv - vec2(0.5)) * 2.0);
  float a = smoothstep(1.0, 0.08, d);
  a = a * a * mix(0.26, 0.42, uTheme);
  vec3 c = mix(vec3(0.24, 0.16, 0.32), vec3(0.05, 0.04, 0.14), uTheme);
  gl_FragColor = vec4(c, a);
}
`;

// ── Rigged Chibi Geometry Helpers (Bones: 0=body, 1=head, 2=armL, 3=armR, 4=legL, 5=legR)
function makeRiggedPart(THREE, rawGeo, hex, boneId, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, outline = true } = {}) {
  const g = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
  rawGeo.dispose();
  if (sx !== 1 || sy !== 1 || sz !== 1) g.scale(sx, sy, sz);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  if (x || y || z) g.translate(x, y, z);
  if (!g.getAttribute('normal')) g.computeVertexNormals();

  // Keep only position + normal so merge never fails
  for (const k of Object.keys(g.attributes)) {
    if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  }
  const n = g.getAttribute('position').count;
  const col = new THREE.Color(hex);
  const colors = new Float32Array(n * 3);
  const skinIndices = new Uint16Array(n * 4);
  const skinWeights = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
    skinIndices[i * 4] = boneId;
    skinWeights[i * 4] = 1;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  g.userData._outline = outline;
  return g;
}

function mergeRiggedGeos(THREE, list) {
  let totalVerts = 0;
  for (const g of list) totalVerts += g.getAttribute('position').count;
  const pos = new Float32Array(totalVerts * 3);
  const nor = new Float32Array(totalVerts * 3);
  const col = new Float32Array(totalVerts * 3);
  const idx = new Uint16Array(totalVerts * 4);
  const wgt = new Float32Array(totalVerts * 4);

  let off = 0;
  for (const g of list) {
    const n = g.getAttribute('position').count;
    pos.set(g.getAttribute('position').array, off * 3);
    nor.set(g.getAttribute('normal').array, off * 3);
    col.set(g.getAttribute('color').array, off * 3);
    idx.set(g.getAttribute('skinIndex').array, off * 4);
    wgt.set(g.getAttribute('skinWeight').array, off * 4);
    off += n;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
  out.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wgt, 4));
  return out;
}

// Build one smooth, cute chibi figurine (1 SkinnedMesh + 1 thin subtle Outline SkinnedMesh = 2 draw calls)
function buildChibiFigurine(THREE, isWoman, bodyMat, outlineMat, { highRes = false } = {}) {
  const P = COUPLE_PALETTE;
  const parts = [];
  const add = (raw, hex, bone, opts) => parts.push(makeRiggedPart(THREE, raw, hex, bone, opts));

  // Soft Animal-Crossing / Nendoroid chibi proportions
  const hipY = isWoman ? 0.52 : 0.55;
  const shY = isWoman ? 1.06 : 1.10;
  const shX = isWoman ? 0.255 : 0.315;
  const headY = isWoman ? 1.44 : 1.48;
  const hr = isWoman ? 0.365 : 0.375;
  const segH = highRes ? 20 : 14;
  const segV = highRes ? 14 : 10;
  const segLathe = highRes ? 18 : 12;
  const capSeg = highRes ? 4 : 3;
  const limbSeg = highRes ? 10 : 8;
  const smSeg = highRes ? 8 : 6;

  // Bone hierarchy (0=body, 1=head, 2=armL, 3=armR, 4=legL, 5=legR)
  const bBody = new THREE.Bone(); bBody.position.set(0, hipY, 0);
  const bHead = new THREE.Bone(); bHead.position.set(0, headY - hipY, 0); bBody.add(bHead);
  const bArmL = new THREE.Bone(); bArmL.position.set(-shX, shY - hipY, 0); bBody.add(bArmL);
  const bArmR = new THREE.Bone(); bArmR.position.set(shX, shY - hipY, 0); bBody.add(bArmR);
  const bLegL = new THREE.Bone(); bLegL.position.set(isWoman ? -0.105 : -0.125, 0, 0); bBody.add(bLegL);
  const bLegR = new THREE.Bone(); bLegR.position.set(isWoman ? 0.105 : 0.125, 0, 0); bBody.add(bLegR);
  const bones = [bBody, bHead, bArmL, bArmR, bLegL, bLegR];

  // ── Torso & Outfits (Bone 0): smooth LatheGeometry silhouettes ──
  if (isWoman) {
    // Киця: smooth bell-flared rose dress + rounded Peter Pan white collar + gold belt
    const dressPts = [
      [0.01, hipY - 0.14],
      [0.41, hipY - 0.14],
      [0.44, hipY - 0.10],
      [0.39, hipY + 0.02],
      [0.24, hipY + 0.18],
      [0.21, hipY + 0.25],
      [0.23, hipY + 0.38],
      [0.21, hipY + 0.50],
      [0.14, hipY + 0.56],
      [0.01, hipY + 0.57],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    add(new THREE.LatheGeometry(dressPts, segLathe), P.dress, 0, { sz: 0.88, outline: true });
    // Slim gold belt + small buckle clasp
    add(new THREE.TorusGeometry(0.222, 0.026, 6, segLathe), P.belt, 0, { y: hipY + 0.22, rx: Math.PI / 2, sz: 0.88, outline: false });
    add(new THREE.SphereGeometry(0.032, smSeg, 5), P.belt, 0, { y: hipY + 0.22, z: 0.21, sx: 1.3, sy: 0.85, sz: 0.5, outline: false });
    // Crisp white Peter Pan collar (smooth ring + two soft rounded front lapels)
    add(new THREE.TorusGeometry(0.148, 0.036, 6, segLathe), P.collar, 0, { y: hipY + 0.555, rx: Math.PI / 2, sz: 0.92, outline: false });
    for (const s of [-1, 1]) {
      add(new THREE.SphereGeometry(0.068, smSeg, 5), P.collar, 0, { x: s * 0.072, y: hipY + 0.515, z: 0.145, sx: 1.15, sy: 0.42, sz: 0.72, rz: s * 0.25, outline: false });
    }
  } else {
    // Mykola: smooth tailored slate-blue/navy jacket + dark trouser waist + draped cream scarf
    const coatPts = [
      [0.01, hipY + 0.01],
      [0.255, hipY + 0.01],
      [0.28, hipY + 0.06],
      [0.275, hipY + 0.26],
      [0.265, hipY + 0.46],
      [0.225, hipY + 0.54],
      [0.155, hipY + 0.57],
      [0.01, hipY + 0.58],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    add(new THREE.LatheGeometry(coatPts, segLathe), P.manTop, 0, { sz: 0.84, outline: true });
    // Subtle navy jacket lapel accent & dark trousers hip cap
    add(new THREE.SphereGeometry(0.24, segLathe, 6), P.manLegs, 0, { y: hipY + 0.02, sx: 1.04, sy: 0.48, sz: 0.84, outline: false });
    // Soft cozy cream scarf ring + two rounded draped tails (no boxy rectangle!)
    add(new THREE.TorusGeometry(0.182, 0.052, 6, segLathe), P.scarf, 0, { y: hipY + 0.55, rx: Math.PI / 2, sz: 0.92, outline: false });
    add(new THREE.CapsuleGeometry(0.044, 0.16, 3, smSeg), P.scarf, 0, { x: 0.095, y: hipY + 0.39, z: 0.225, rx: 0.14, rz: -0.08, sz: 0.55, outline: false });
    add(new THREE.CapsuleGeometry(0.036, 0.10, 3, smSeg), P.scarf, 0, { x: -0.055, y: hipY + 0.44, z: 0.22, rx: 0.16, rz: 0.18, sz: 0.52, outline: false });
  }

  // ── Head, Cute Face & Smooth Hair (Bone 1) ──
  add(new THREE.SphereGeometry(hr, segH, segV), P.skin, 1, { y: headY, sx: 1.05, sy: 0.96, sz: 0.97, outline: true });
  // Cute tiny rounded ears
  for (const s of [-1, 1]) {
    add(new THREE.SphereGeometry(0.062, smSeg, 5), P.skin, 1, { x: s * hr * 0.99, y: headY - 0.025, z: -0.01, sx: 0.72, sy: 1.05, sz: 0.75, outline: false });
  }

  // Expressive chibi eyes with dual catchlights, rosy cheeks, soft brows & curved smile
  const eyeCol = isWoman ? P.eyeW : P.eyeM;
  for (const s of [-1, 1]) {
    const ex = s * 0.132;
    const ey = headY - 0.018;
    add(new THREE.SphereGeometry(0.06, smSeg, 6), eyeCol, 1, { x: ex, y: ey, z: hr * 0.895, sx: 0.92, sy: 1.16, sz: 0.40, outline: false });
    // Big bright upper-left highlight + tiny lower-right twinkle
    add(new THREE.SphereGeometry(0.023, 6, 4), P.white, 1, { x: ex - 0.018, y: ey + 0.022, z: hr * 0.962, outline: false });
    add(new THREE.SphereGeometry(0.011, 5, 4), P.white, 1, { x: ex + 0.020, y: ey - 0.026, z: hr * 0.958, outline: false });
    // Soft warm rosy blush
    add(new THREE.SphereGeometry(0.056, smSeg, 4), P.blush, 1, { x: s * 0.212, y: headY - 0.088, z: hr * 0.855, sx: 1.15, sy: 0.50, sz: 0.24, outline: false });
    // Gentle curved eyebrow capsule
    add(new THREE.CapsuleGeometry(0.010, 0.054, 2, 5), isWoman ? P.hairW : P.hairM, 1, {
      x: ex, y: headY + 0.092, z: hr * 0.915, rz: Math.PI / 2 + s * (isWoman ? -0.14 : 0.10), outline: false,
    });
  }
  // Always a warm curved U-smile (never a flat rectangular dash!)
  add(new THREE.TorusGeometry(0.048, 0.012, 5, 10, Math.PI * 0.82), isWoman ? P.lipW : P.lipM, 1, {
    y: headY - 0.112, z: hr * 0.928, rz: Math.PI * 1.09, outline: false,
  });

  if (isWoman) {
    // Киця: smooth rounded espresso BOB (sculpted Lathe shell wrapping back & cheeks + soft swept bangs!)
    add(new THREE.SphereGeometry(hr * 1.095, segH, 8, 0, Math.PI * 2, 0, Math.PI * 0.54), P.hairW, 1, {
      y: headY + 0.028, z: -0.025, sx: 1.05, sy: 0.99, sz: 1.01, outline: false,
    });
    const bobPts = [
      [hr * 0.90, headY - 0.34],
      [hr * 1.08, headY - 0.26],
      [hr * 1.14, headY - 0.10],
      [hr * 1.12, headY + 0.06],
      [hr * 0.98, headY + 0.20],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    add(new THREE.LatheGeometry(bobPts, segLathe, 0.72, Math.PI * 2 - 1.44), P.hairW, 1, {
      z: -0.02, sx: 1.04, sz: 1.0, outline: false,
    });
    for (const s of [-1, 1]) {
      add(new THREE.CapsuleGeometry(0.072, 0.26, 3, smSeg), P.hairW, 1, {
        x: s * hr * 0.90, y: headY - 0.16, z: 0.125, rx: 0.12, rz: s * 0.14, sz: 0.82, outline: false,
      });
    }
    add(new THREE.SphereGeometry(0.165, 8, 6), P.hairW, 1, { x: -0.145, y: headY + 0.215, z: hr * 0.74, sx: 1.35, sy: 0.64, sz: 0.68, rz: 0.24, outline: false });
    add(new THREE.SphereGeometry(0.155, 8, 6), P.hairW, 1, { x: 0.125, y: headY + 0.22, z: hr * 0.74, sx: 1.32, sy: 0.62, sz: 0.68, rz: -0.22, outline: false });
    add(new THREE.SphereGeometry(0.12, 7, 5), P.hairW, 1, { x: -0.01, y: headY + 0.245, z: hr * 0.79, sx: 1.25, sy: 0.56, sz: 0.62, outline: false });
  } else {
    // Mykola: smooth warm chestnut short tousled hair (NO blocky brick!)
    add(new THREE.SphereGeometry(hr * 1.075, segH, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), P.hairM, 1, {
      y: headY + 0.032, z: -0.032, rx: -0.14, sx: 1.05, sy: 0.99, sz: 1.02, outline: false,
    });
    const backPts = [
      [hr * 0.88, headY - 0.17],
      [hr * 1.06, headY - 0.04],
      [hr * 1.07, headY + 0.08],
      [hr * 0.96, headY + 0.20],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    add(new THREE.LatheGeometry(backPts, segLathe, 1.04, Math.PI * 2 - 2.08), P.hairM, 1, {
      z: -0.03, sx: 1.04, sz: 1.0, outline: false,
    });
    add(new THREE.SphereGeometry(0.145, 8, 6), P.hairMHi, 1, { x: 0.05, y: headY + hr * 0.76, z: 0.17, sx: 1.45, sy: 0.68, sz: 1.05, rx: -0.25, rz: -0.22, outline: false });
    add(new THREE.SphereGeometry(0.128, 8, 6), P.hairM, 1, { x: -0.14, y: headY + hr * 0.68, z: 0.18, sx: 1.25, sy: 0.62, sz: 0.95, rx: -0.18, rz: 0.30, outline: false });
    add(new THREE.SphereGeometry(0.115, 7, 5), P.hairMHi, 1, { x: 0.18, y: headY + hr * 0.62, z: 0.15, sx: 1.12, sy: 0.58, sz: 0.88, rx: -0.14, rz: -0.42, outline: false });
    add(new THREE.SphereGeometry(0.105, 7, 5), P.hairM, 1, { x: -0.02, y: headY + hr * 0.84, z: 0.02, sx: 1.35, sy: 0.65, sz: 1.15, rz: -0.12, outline: false });
  }

  // ── Smooth Rounded Arms & Mitten Hands (Bone 2 = armL, Bone 3 = armR) ──
  const armCol = isWoman ? P.dress : P.manTop;
  const armR = isWoman ? 0.068 : 0.078;
  const armLen = isWoman ? 0.24 : 0.27;
  for (const [bId, sx] of [[2, -shX], [3, shX]]) {
    // Centered snugly on shoulder pivot so raising arms to wave/cheer never opens a shoulder gap
    add(new THREE.CapsuleGeometry(armR, armLen, capSeg, limbSeg), armCol, bId, { x: sx, y: shY - armLen * 0.44, z: 0, outline: true });
    add(new THREE.SphereGeometry(armR * 1.04, smSeg, 6), P.skin, bId, { x: sx, y: shY - armLen - armR * 0.85, z: 0.01, outline: false });
  }

  // ── Smooth Rounded Legs & Adorable Rounded Chibi Shoes (Bone 4 = legL, Bone 5 = legR) ──
  const legCol = isWoman ? P.skin : P.manLegs;
  const shoeCol = isWoman ? P.shoeW : P.shoeM;
  const legR = isWoman ? 0.066 : 0.086;
  const legLen = Math.max(0.16, hipY - 0.22);
  for (const [bId, lx] of [[4, isWoman ? -0.105 : -0.125], [5, isWoman ? 0.105 : 0.125]]) {
    add(new THREE.CapsuleGeometry(legR, legLen, capSeg, limbSeg), legCol, bId, { x: lx, y: hipY - legLen * 0.5 - 0.06, z: 0, outline: false });
    // Silky-smooth rounded chibi loafers/Mary-Janes (no hexagonal end-cap!)
    add(new THREE.SphereGeometry(legR * 1.18, highRes ? 14 : 10, 8), shoeCol, bId, {
      x: lx, y: 0.062, z: 0.045, sx: 1.02, sy: 0.68, sz: 1.44, outline: false,
    });
  }

  const bodyGeo = mergeRiggedGeos(THREE, parts);
  const outlineParts = parts.filter((g) => g.userData._outline);
  const outlineGeo = mergeRiggedGeos(THREE, outlineParts);
  for (const g of parts) g.dispose();

  const root = new THREE.Group();
  const skeleton = new THREE.Skeleton(bones);
  const mesh = new THREE.SkinnedMesh(bodyGeo, bodyMat);
  mesh.add(bBody);
  mesh.bind(skeleton);
  mesh.frustumCulled = false;

  const outlineMesh = new THREE.SkinnedMesh(outlineGeo, outlineMat);
  outlineMesh.bind(skeleton);
  outlineMesh.frustumCulled = false;

  root.add(mesh, outlineMesh);
  return { root, bones: { body: bBody, head: bHead, armL: bArmL, armR: bArmR, legL: bLegL, legR: bLegR }, skeleton, bodyGeo, outlineGeo };
}

// ── Smooth Sculpted Mini Travel Vehicles (1 mesh + 1 thin subtle outline = 2 draws while riding)
function buildVehicleGeos(THREE, mode, { withPassengers = true } = {}) {
  const P = COUPLE_PALETTE;
  const parts = [];
  const add = (raw, hex, opts = {}) => parts.push(makeRiggedPart(THREE, raw, hex, 0, opts));

  // Side-by-side smiling faces of Mykola & Киця with cute eyes & blush framed inside the vehicle window
  const addWindowCouple = (y, zCenter, sideX = 0.0, sideFacing = false) => {
    const dx = sideFacing ? 0 : 0.165;
    const dz = sideFacing ? 0.175 : 0;
    const xA = sideX - dx, zA = zCenter + dz;
    const xB = sideX + dx, zB = zCenter - dz;
    const dirX = sideFacing ? Math.sign(sideX || 1) : 0;
    const dirZ = sideFacing ? 0 : 1;
    // Mykola (warm brown tousled hair + cute eyes + blush)
    add(new THREE.SphereGeometry(0.135, 12, 10), P.skin, { x: xA, y, z: zA, outline: false });
    add(new THREE.SphereGeometry(0.145, 12, 8, 0, Math.PI * 2, 0, 1.4), P.hairM, { x: xA, y: y + 0.032, z: zA, outline: false });
    add(new THREE.SphereGeometry(0.068, 8, 6), P.hairMHi, { x: xA + dirX * 0.03, y: y + 0.125, z: zA + dirZ * 0.03, sx: 1.3, sy: 0.65, outline: false });
    for (const s of [-1, 1]) {
      const ex = xA + dirX * 0.122 + (sideFacing ? 0 : s * 0.048);
      const ez = zA + dirZ * 0.122 + (sideFacing ? s * 0.048 : 0);
      add(new THREE.SphereGeometry(0.022, 6, 5), P.eyeM, { x: ex, y: y - 0.005, z: ez, outline: false });
      add(new THREE.SphereGeometry(0.020, 6, 4), P.blush, { x: ex + (sideFacing ? 0 : s * 0.026), y: y - 0.036, z: ez + (sideFacing ? s * 0.026 : 0), sy: 0.55, outline: false });
    }
    // Киця (smooth dark espresso bob + cute eyes + blush)
    add(new THREE.SphereGeometry(0.132, 12, 10), P.skin, { x: xB, y, z: zB, outline: false });
    add(new THREE.SphereGeometry(0.145, 12, 8, 0, Math.PI * 2, 0, 1.62), P.hairW, { x: xB, y: y + 0.03, z: zB, outline: false });
    add(new THREE.CapsuleGeometry(0.042, 0.12, 4, 6), P.hairW, { x: xB - dirX * 0.05, y: y - 0.05, z: zB - dirZ * 0.05, sx: 1.5, sz: 1.3, outline: false });
    for (const s of [-1, 1]) {
      const ex = xB + dirX * 0.12 + (sideFacing ? 0 : s * 0.046);
      const ez = zB + dirZ * 0.12 + (sideFacing ? s * 0.046 : 0);
      add(new THREE.SphereGeometry(0.022, 6, 5), P.eyeW, { x: ex, y: y - 0.005, z: ez, outline: false });
      add(new THREE.SphereGeometry(0.020, 6, 4), P.blush, { x: ex + (sideFacing ? 0 : s * 0.026), y: y - 0.036, z: ez + (sideFacing ? s * 0.026 : 0), sy: 0.55, outline: false });
    }
  };

  if (mode === 'shinkansen') {
    // Sleek smooth Shinkansen N700: warm gofun fuselage + sculpted aerodynamic duck-bill nose + double #0072bc stripes
    const s = new THREE.Shape();
    s.moveTo(-1.12, 0.12);
    s.lineTo(1.22, 0.12);
    s.bezierCurveTo(1.56, 0.13, 1.64, 0.22, 1.58, 0.30);
    s.bezierCurveTo(1.48, 0.38, 1.18, 0.44, 0.96, 0.55);
    s.bezierCurveTo(0.76, 0.65, 0.62, 0.74, 0.44, 0.74);
    s.lineTo(-1.02, 0.74);
    s.quadraticCurveTo(-1.18, 0.74, -1.18, 0.56);
    s.lineTo(-1.18, 0.20);
    s.quadraticCurveTo(-1.18, 0.12, -1.12, 0.12);
    s.closePath();

    const bodyGeo = new THREE.ExtrudeGeometry(s, {
      depth: 0.60,
      bevelEnabled: true,
      bevelThickness: 0.11,
      bevelSize: 0.085,
      bevelSegments: 4,
      curveSegments: 16,
    });
    bodyGeo.translate(0, 0, -0.30);
    bodyGeo.rotateY(-Math.PI / 2);
    add(bodyGeo, 0xfffdf8);

    // Smooth Lathe sculpted nose-tip fairing
    const nosePts = [
      [0.01, 0.30], [0.09, 0.27], [0.16, 0.18], [0.22, 0.0], [0.24, -0.18],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    add(new THREE.LatheGeometry(nosePts, 16), 0xfffdf8, { y: 0.235, z: 1.42, rx: Math.PI / 2, sx: 1.38, sy: 0.72, outline: false });

    // Smooth dark underbody bogie skirt
    add(new THREE.CapsuleGeometry(0.11, 1.98, 4, 10), 0x2a253c, { y: 0.09, z: -0.04, rx: Math.PI / 2, sx: 2.8, sy: 0.68 });

    // Double Shinkansen #0072bc blue stripes cleanly proud of fuselage bevel (zero Z-fighting)
    add(new THREE.BoxGeometry(0.855, 0.088, 2.34), 0x0072bc, { y: 0.28, z: 0.08, outline: false });
    add(new THREE.BoxGeometry(0.85, 0.034, 2.08), 0x0072bc, { y: 0.415, z: -0.02, outline: false });
    add(new THREE.BoxGeometry(0.56, 0.065, 0.50), 0x0072bc, { y: 0.25, z: 1.28, outline: false });

    // Smooth wrap-around cockpit windshield + warm yamabuki headlights
    add(new THREE.CapsuleGeometry(0.11, 0.34, 4, 10), 0x222742, { y: 0.57, z: 0.76, rz: Math.PI / 2, rx: 0.45, sz: 0.9, outline: false });
    add(new THREE.SphereGeometry(0.045, 8, 6), 0xf6c555, { x: -0.22, y: 0.30, z: 1.47, sx: 1.25, sy: 0.72, outline: false });
    add(new THREE.SphereGeometry(0.045, 8, 6), 0xf6c555, { x: 0.22, y: 0.30, z: 1.47, sx: 1.25, sy: 0.72, outline: false });

    // Rounded passenger windows + wide panoramic hero bay (passengers omitted when couple has already stepped onto platform!)
    for (const wz of [-0.88, -0.50, 0.34]) {
      add(new THREE.BoxGeometry(0.85, 0.16, 0.23), 0x222742, { y: 0.55, z: wz, outline: false });
    }
    add(new THREE.BoxGeometry(0.855, 0.24, 0.48), 0x2a2644, { y: 0.56, z: -0.08, outline: false });
    if (withPassengers) {
      addWindowCouple(0.55, -0.08, 0.35, true);
      addWindowCouple(0.55, -0.08, -0.35, true);
    }
  } else if (mode === 'taxi') {
    // Classic Japanese Crown Comfort Taxi with smoothly bevelled sedan curves & glowing sakura roof lamp
    const lower = new THREE.Shape();
    lower.moveTo(-0.88, 0.18);
    lower.lineTo(0.88, 0.18);
    lower.quadraticCurveTo(0.96, 0.18, 0.96, 0.26);
    lower.lineTo(0.96, 0.40);
    lower.quadraticCurveTo(0.96, 0.47, 0.84, 0.48);
    lower.lineTo(-0.84, 0.48);
    lower.quadraticCurveTo(-0.96, 0.47, -0.96, 0.40);
    lower.lineTo(-0.96, 0.26);
    lower.quadraticCurveTo(-0.96, 0.18, -0.88, 0.18);
    const lowerGeo = new THREE.ExtrudeGeometry(lower, { depth: 0.84, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.06, bevelSegments: 3, curveSegments: 8 });
    lowerGeo.translate(0, 0, -0.42);
    lowerGeo.rotateY(-Math.PI / 2);
    add(lowerGeo, 0x242842);

    // Warm kinari washi roof + subtle yamabuki waist pinstripe
    add(new THREE.BoxGeometry(0.98, 0.048, 1.84), 0xf6c555, { y: 0.44, outline: false });
    const roof = new THREE.Shape();
    roof.moveTo(-0.42, 0.82); roof.lineTo(0.32, 0.82);
    roof.quadraticCurveTo(0.40, 0.82, 0.40, 0.88);
    roof.lineTo(-0.42, 0.88);
    roof.quadraticCurveTo(-0.48, 0.88, -0.48, 0.82);
    const roofGeo = new THREE.ExtrudeGeometry(roof, { depth: 0.76, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 3, curveSegments: 6 });
    roofGeo.translate(0, 0, -0.38);
    roofGeo.rotateY(-Math.PI / 2);
    add(roofGeo, 0xfbf4e8);
    for (const [px, pz] of [[-0.38, 0.30], [0.38, 0.30], [-0.38, -0.44], [0.38, -0.44]]) {
      add(new THREE.CapsuleGeometry(0.032, 0.32, 3, 6), 0xfbf4e8, { x: px, y: 0.65, z: pz, outline: false });
    }
    // Smooth glowing lantern roof sign
    add(new THREE.CapsuleGeometry(0.068, 0.18, 4, 8), 0xed8a3d, { y: 0.96, z: -0.04, rz: Math.PI / 2 });
    // Rounded headlights, chrome grille, smooth wheels
    add(new THREE.CapsuleGeometry(0.05, 0.30, 3, 6), 0xe6e8f0, { y: 0.31, z: 0.96, rz: Math.PI / 2, outline: false });
    for (const sx of [-0.34, 0.34]) {
      add(new THREE.SphereGeometry(0.062, 10, 8), 0xf6c555, { x: sx, y: 0.34, z: 0.96, sz: 0.45, outline: false });
      add(new THREE.SphereGeometry(0.058, 8, 6), 0xc8321e, { x: sx, y: 0.34, z: -0.96, sx: 1.2, sy: 0.8, sz: 0.45, outline: false });
    }
    for (const [wx, wz] of [[-0.47, 0.56], [0.47, 0.56], [-0.47, -0.56], [0.47, -0.56]]) {
      add(new THREE.CylinderGeometry(0.17, 0.17, 0.11, 16), 0x1c1c24, { x: wx, y: 0.17, z: wz, rz: Math.PI / 2 });
      add(new THREE.CylinderGeometry(0.088, 0.088, 0.125, 12), 0xf4ead8, { x: wx, y: 0.17, z: wz, rz: Math.PI / 2, outline: false });
    }
    addWindowCouple(0.64, -0.08, 0, false);
  } else if (mode === 'boat') {
    // Smooth wooden Yakatabune sightseeing boat + arched washi canopy + glowing yamabuki lantern
    const hull = new THREE.Shape();
    hull.moveTo(0, 1.16);
    hull.bezierCurveTo(0.46, 0.72, 0.48, 0.12, 0.45, -0.88);
    hull.quadraticCurveTo(0.44, -0.96, 0.34, -0.96);
    hull.lineTo(-0.34, -0.96);
    hull.quadraticCurveTo(-0.44, -0.96, -0.45, -0.88);
    hull.bezierCurveTo(-0.48, 0.12, -0.46, 0.72, 0, 1.16);
    const hullGeo = new THREE.ExtrudeGeometry(hull, { depth: 0.26, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 3, curveSegments: 14 });
    hullGeo.rotateX(Math.PI / 2);
    hullGeo.translate(0, 0.32, 0);
    add(hullGeo, 0x9b6446);

    add(new THREE.BoxGeometry(0.92, 0.05, 1.44), 0xf6c555, { y: 0.33, z: -0.1, outline: false });
    add(new THREE.BoxGeometry(0.72, 0.06, 0.34), 0xf4ead8, { y: 0.38, z: -0.08, outline: false });
    for (const [px, pz] of [[-0.36, 0.36], [0.36, 0.36], [-0.36, -0.56], [0.36, -0.56]]) {
      add(new THREE.CylinderGeometry(0.026, 0.03, 0.56, 8), 0x5c3c28, { x: px, y: 0.62, z: pz, outline: false });
    }
    add(new THREE.CylinderGeometry(0.48, 0.48, 1.08, 18, 1, false, -Math.PI * 0.38, Math.PI * 0.76), 0xfbf4e8, { y: 0.58, z: -0.1, rx: Math.PI / 2 });
    add(new THREE.CapsuleGeometry(0.04, 0.84, 4, 8), 0xb7282e, { y: 0.90, z: -0.1, rz: Math.PI / 2, sz: 2.2, outline: false });
    add(new THREE.SphereGeometry(0.095, 12, 10), 0xf6c555, { y: 0.54, z: 0.94, outline: false });
    addWindowCouple(0.58, -0.06, 0, false);
  } else {
    // Smooth Yamanote commuter car ('train'): softly rounded silver-washi body + #80c342 green belt + smiling couple
    const car = new THREE.Shape();
    const w = 1.06, h = 0.74, r = 0.18;
    car.moveTo(-w + r, 0.12);
    car.lineTo(w - r, 0.12);
    car.quadraticCurveTo(w, 0.12, w, 0.12 + r);
    car.lineTo(w, h - r);
    car.quadraticCurveTo(w, h, w - r, h);
    car.lineTo(-w + r, h);
    car.quadraticCurveTo(-w, h, -w, h - r);
    car.lineTo(-w, 0.12 + r);
    car.quadraticCurveTo(-w, 0.12, -w + r, 0.12);
    const carGeo = new THREE.ExtrudeGeometry(car, { depth: 0.64, bevelEnabled: true, bevelThickness: 0.09, bevelSize: 0.08, bevelSegments: 4, curveSegments: 12 });
    carGeo.translate(0, 0, -0.32);
    carGeo.rotateY(-Math.PI / 2);
    add(carGeo, 0xf2f0eb);

    add(new THREE.CapsuleGeometry(0.10, 1.80, 4, 8), 0x2a253c, { y: 0.09, rx: Math.PI / 2, sx: 3.0, sy: 0.65 });
    add(new THREE.CapsuleGeometry(0.12, 0.42, 4, 8), 0xdedad2, { y: 0.82, z: -0.42, rx: Math.PI / 2, sx: 1.5, sy: 0.45 });
    add(new THREE.CapsuleGeometry(0.12, 0.42, 4, 8), 0xdedad2, { y: 0.82, z: 0.42, rx: Math.PI / 2, sx: 1.5, sy: 0.45 });

    // Signature Yamanote #80c342 green belt
    add(new THREE.BoxGeometry(0.84, 0.115, 2.22), 0x80c342, { y: 0.30, outline: false });
    add(new THREE.BoxGeometry(0.83, 0.036, 2.12), 0x80c342, { y: 0.72, outline: false });

    add(new THREE.BoxGeometry(0.56, 0.2, 0.08), 0x222742, { y: 0.54, z: 1.11, outline: false });
    add(new THREE.SphereGeometry(0.045, 8, 6), 0xf6c555, { x: -0.22, y: 0.30, z: 1.12, outline: false });
    add(new THREE.SphereGeometry(0.045, 8, 6), 0xf6c555, { x: 0.22, y: 0.30, z: 1.12, outline: false });

    for (const wz of [-0.72, 0.72]) {
      add(new THREE.BoxGeometry(0.84, 0.21, 0.32), 0x222742, { y: 0.53, z: wz, outline: false });
    }
    add(new THREE.BoxGeometry(0.85, 0.26, 0.52), 0x30294a, { y: 0.54, z: 0.0, outline: false });
    addWindowCouple(0.54, 0.0, 0.35, true);
    addWindowCouple(0.54, 0.0, -0.35, true);
  }

  const body = mergeRiggedGeos(THREE, parts);
  const outlineParts = parts.filter((g) => g.userData._outline);
  const outline = mergeRiggedGeos(THREE, outlineParts);
  for (const g of parts) g.dispose();
  return { body, outline };
}

// ── Gesture Pose Targets (smoothly interpolated via springStep) ─────────────
const GESTURE_POSES = {
  idle:  { gap: 0.34, faceA: 0, faceB: 0, leanA: 0, leanB: 0, headA: 0, headB: 0, ALx: 0, ALz: -0.06, ARx: -0.18, ARz: 0.34, BLx: -0.18, BLz: -0.34, BRx: 0, BRz: 0.06 },
  wave:  { gap: 0.38, faceA: 0.1, faceB: -0.1, leanA: 0, leanB: 0, headA: 0.05, headB: -0.08, ALx: -2.4, ALz: -0.55, ARx: -0.15, ARz: 0.25, BLx: -0.15, BLz: -0.25, BRx: -2.4, BRz: 0.55, wave: 1 },
  bow:   { gap: 0.4, faceA: 0.12, faceB: -0.12, leanA: 0.58, leanB: 0.58, headA: 0.32, headB: 0.32, ALx: 0.15, ALz: -0.08, ARx: 0.15, ARz: 0.08, BLx: 0.15, BLz: -0.08, BRx: 0.15, BRz: 0.08 },
  point: { gap: 0.34, faceA: 0.25, faceB: -0.35, leanA: 0.08, leanB: 0.06, headA: -0.15, headB: -0.18, ALx: -1.65, ALz: -0.35, ARx: -0.2, ARz: 0.32, BLx: -0.2, BLz: -0.32, BRx: -1.45, BRz: 0.42 },
  heart: { gap: 0.32, faceA: 0.22, faceB: -0.22, leanA: -0.04, leanB: -0.04, headA: -0.08, headB: -0.08, ALx: -2.65, ALz: 0.68, ARx: -0.22, ARz: 0.25, BLx: -0.22, BLz: -0.25, BRx: -2.65, BRz: -0.68, emote: 'heart' },
  photo: { gap: 0.26, faceA: 0.28, faceB: -0.28, leanA: 0.04, leanB: 0.04, headA: 0.12, headB: -0.14, ALx: -1.85, ALz: 0.35, ARx: -0.3, ARz: 0.4, BLx: -0.3, BLz: -0.4, BRx: -2.15, BRz: 0.45, emote: 'photo' },
  cheer: { gap: 0.4, faceA: 0, faceB: 0, leanA: -0.06, leanB: -0.06, headA: -0.14, headB: -0.14, ALx: -2.75, ALz: -0.38, ARx: -2.75, ARz: 0.38, BLx: -2.75, BLz: -0.38, BRx: -2.75, BRz: 0.38, bounce: 1, emote: 'cheer' },
  sad:   { gap: 0.42, faceA: -0.15, faceB: 0.15, leanA: 0.22, leanB: 0.22, headA: 0.36, headB: 0.36, ALx: 0.1, ALz: -0.12, ARx: 0.1, ARz: 0.12, BLx: 0.1, BLz: -0.12, BRx: 0.1, BRz: 0.12 },
  think: { gap: 0.42, faceA: 0.3, faceB: -0.3, leanA: 0.05, leanB: 0.05, headA: 0.14, headB: -0.14, ALx: -0.1, ALz: -0.15, ARx: -2.05, ARz: -0.22, BLx: -2.05, BLz: 0.22, BRx: -0.1, BRz: 0.15, emote: 'think' },
  rps:   { gap: 0.56, faceA: 1.48, faceB: -1.48, leanA: 0.08, leanB: 0.08, headA: 0.06, headB: 0.06, ALx: -0.2, ALz: -0.12, ARx: -1.35, ARz: 0.12, BLx: -1.35, BLz: -0.12, BRx: -0.2, BRz: 0.12, rps: 1, emote: 'rps' },
};

const POSE_KEYS = ['gap', 'faceA', 'faceB', 'leanA', 'leanB', 'headA', 'headB', 'ALx', 'ALz', 'ARx', 'ARz', 'BLx', 'BLz', 'BRx', 'BRz'];

// ── createCouple(THREE, kit, { role, theme, scale }) ────────────────────────
export function createCouple(THREE, kit, { role = 'me', theme = 'light', scale = 0.52 } = {}) {
  const group = new THREE.Group();
  group.scale.setScalar(scale);

  const sharedU = {
    uTime: { value: 0 },
    uTheme: { value: theme === 'dark' ? 1 : 0 },
    uLightDir: { value: new THREE.Vector3(0.72, 0.52, 0.62).normalize() },
  };

  const bodyMat = new THREE.ShaderMaterial({
    vertexShader: SKIN_VERT,
    fragmentShader: COUPLE_FRAG,
    uniforms: { ...sharedU, uOutline: { value: 0 } },
  });

  const outlineMat = new THREE.ShaderMaterial({
    vertexShader: SKIN_VERT,
    fragmentShader: OUTLINE_FRAG,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    uniforms: { ...sharedU, uOutline: { value: 0.008 } },
  });

  const vehicleMat = new THREE.ShaderMaterial({
    vertexShader: SKIN_VERT,
    fragmentShader: COUPLE_FRAG,
    uniforms: { ...sharedU, uOutline: { value: 0 } },
  });

  // 4 draws: Mykola (body + subtle thin rim outline) + Киця (body + subtle thin rim outline)
  const figA = buildChibiFigurine(THREE, false, bodyMat, outlineMat); // Mykola (left, -x)
  const figB = buildChibiFigurine(THREE, true, bodyMat, outlineMat);  // Киця (right, +x)
  const figsGroup = new THREE.Group();
  figsGroup.add(figA.root, figB.root);
  group.add(figsGroup);

  // 5th draw: Soft baked radial ground contact shadow underneath the couple (or vehicle)
  const shadowGeo = new THREE.PlaneGeometry(1.55, 0.92);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.ShaderMaterial({
    vertexShader: SHADOW_VERT,
    fragmentShader: SHADOW_FRAG,
    transparent: true,
    depthWrite: false,
    uniforms: { uTheme: sharedU.uTheme },
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.set(0, 0.014, 0);
  group.add(contactShadow);

  // 6th draw: Instanced emote & hand-hold props
  const EMOTE_COUNT = 7;
  const emoteGeo = new THREE.SphereGeometry(0.075, 6, 5);
  const emoteMat = kit.GlowMaterial({ color: kit.PALETTE.sakura, opacity: 0.95 });
  const emoteInst = new THREE.InstancedMesh(emoteGeo, emoteMat, EMOTE_COUNT);
  emoteInst.frustumCulled = false;
  group.add(emoteInst);

  // Vehicle group (only visible while riding -> 2 draws: body + BackSide Prussian ink outline!)
  const vehicleGeos = {
    train: buildVehicleGeos(THREE, 'train'),
    shinkansen: buildVehicleGeos(THREE, 'shinkansen'),
    taxi: buildVehicleGeos(THREE, 'taxi'),
    boat: buildVehicleGeos(THREE, 'boat'),
  };
  const vehicleGroup = new THREE.Group();
  const vehicleMesh = new THREE.Mesh(vehicleGeos.train.body, vehicleMat);
  const vehicleOutline = new THREE.Mesh(vehicleGeos.train.outline, outlineMat);
  vehicleGroup.add(vehicleMesh, vehicleOutline);
  vehicleGroup.visible = false;
  vehicleGroup.scale.setScalar(1.36);
  group.add(vehicleGroup);

  // Animation & gesture state
  let holdingHands = true;
  let curGesture = 'idle';
  let gestureT = 0;
  let walkPhase = 0;
  let walkBlend = 0;
  let popOutT = 1; // bouncy spring pop-out when couple exits vehicle on arrival!
  let activeMode = 'walk';
  let activeWalk = null; // { curve, startT, duration, mode, resolve }
  let simTime = 0;

  const cur = {};
  const vel = {};
  for (const k of POSE_KEYS) {
    cur[k] = GESTURE_POSES.idle[k];
    vel[k] = 0;
  }

  const dummy = new THREE.Object3D();
  const tmpPrev = new THREE.Vector3();
  const tmpNext = new THREE.Vector3();

  function setVehicleMode(mode) {
    const wasVeh = vehicleGroup.visible;
    activeMode = mode || 'walk';
    const isVeh = activeMode !== 'walk' && Boolean(vehicleGeos[activeMode]);
    figsGroup.visible = !isVeh;
    vehicleGroup.visible = isVeh;
    if (isVeh) {
      vehicleMesh.geometry = vehicleGeos[activeMode].body;
      vehicleOutline.geometry = vehicleGeos[activeMode].outline;
    } else if (wasVeh) {
      popOutT = 0; // trigger charming arrival pop-out!
    }
  }

  function applyPose(t, dt) {
    const target = GESTURE_POSES[curGesture] || GESTURE_POSES.idle;
    const omega = 8.5;
    for (const k of POSE_KEYS) {
      let goal = target[k];
      if (!holdingHands && curGesture === 'idle' && (k === 'ARz' || k === 'BLz')) goal *= 0.2;
      [cur[k], vel[k]] = springStep(cur[k], vel[k], goal, omega, dt);
    }

    const wb = walkBlend * walkBlend * (3 - 2 * walkBlend);
    const stride = Math.sin(walkPhase) * 0.62 * wb;
    const stepBob = Math.pow(Math.abs(Math.sin(walkPhase)), 1.3) * 0.068 * wb;
    const stepSway = Math.cos(walkPhase) * 0.042 * wb;
    const idleBreath = Math.sin(t * 2.0) * 0.016 * (1 - wb);
    const cheerBounce = target.bounce ? Math.abs(Math.sin(t * 6.8)) * 0.19 : 0;
    const waveWag = target.wave ? Math.sin(t * 7.8) * 0.28 : 0;

    // RPS: 3 rhythmic fist shakes over 1.8s then reveal hold
    let rpsShake = 0;
    if (target.rps) {
      rpsShake = gestureT < 1.8 ? Math.sin(gestureT * Math.PI * 3.33) * 0.45 : -0.25;
    }

    // Position Mykola (-x) & Киця (+x)
    const g = wb > 0.12 ? 0.34 : cur.gap;
    figA.root.position.set(-g, stepBob + cheerBounce, 0);
    figB.root.position.set(g, stepBob + cheerBounce, 0);
    figA.root.rotation.y = cur.faceA * (1 - wb);
    figB.root.rotation.y = cur.faceB * (1 - wb);

    // Body lean, gentle walk sway & breathing
    figA.bones.body.rotation.set(cur.leanA * (1 - wb) + wb * 0.055, 0, stepSway);
    figB.bones.body.rotation.set(cur.leanB * (1 - wb) + wb * 0.055, 0, -stepSway);
    figA.bones.body.position.y = 0.55 + idleBreath;
    figB.bones.body.position.y = 0.52 + idleBreath;

    // Heads (subtle affectionate idle glance + gesture nod/tilt)
    const glance = curGesture === 'idle' && wb < 0.1 ? Math.sin(t * 0.85) * 0.16 : 0;
    figA.bones.head.rotation.set(cur.headA * (1 - wb), glance, curGesture === 'photo' ? 0.14 : 0);
    figB.bones.head.rotation.set(cur.headB * (1 - wb), -glance, curGesture === 'photo' ? -0.16 : 0);

    // Legs (synced walk stride!)
    figA.bones.legL.rotation.x = stride;
    figA.bones.legR.rotation.x = -stride;
    figB.bones.legL.rotation.x = -stride;
    figB.bones.legR.rotation.x = stride;

    // Arms: when walking hand-in-hand, inner arms stay warmly clasped while outer arms swing
    figA.bones.armL.rotation.set(wb > 0.1 ? -stride * 0.78 : cur.ALx, 0, wb > 0.1 ? -0.08 : cur.ALz + waveWag);
    figA.bones.armR.rotation.set(wb > 0.1 ? -0.22 : cur.ARx + rpsShake, 0, wb > 0.1 ? 0.36 : cur.ARz);
    figB.bones.armL.rotation.set(wb > 0.1 ? -0.22 : cur.BLx + rpsShake, 0, wb > 0.1 ? -0.36 : cur.BLz);
    figB.bones.armR.rotation.set(wb > 0.1 ? stride * 0.78 : cur.BRx, 0, wb > 0.1 ? 0.08 : cur.BRz - waveWag);

    // Emote & hand-hold instanced particles
    const showHandOrb = holdingHands && figsGroup.visible && (wb > 0.1 || curGesture === 'idle' || curGesture === 'point');
    dummy.position.set(0, 0.74 + stepBob, 0.08);
    dummy.rotation.set(t * 1.4, t * 2.1, 0);
    dummy.scale.setScalar(showHandOrb ? (0.72 + Math.sin(t * 4) * 0.12) : 0.0001);
    dummy.updateMatrix();
    emoteInst.setMatrixAt(0, dummy.matrix);

    const hasEmote = Boolean(target.emote) && figsGroup.visible;
    for (let i = 1; i < EMOTE_COUNT; i++) {
      if (hasEmote) {
        const a = (i / (EMOTE_COUNT - 1)) * Math.PI * 2 + t * 1.6;
        const lift = ((gestureT * 0.65 + i * 0.24) % 1);
        const rad = target.emote === 'heart' ? 0.48 : 0.56;
        const y = target.emote === 'photo'
          ? 1.55 + Math.sin(a) * 0.2
          : 1.68 + lift * 0.75;
        const sc = target.emote === 'photo'
          ? (gestureT < 0.35 ? 1.1 : 0.0001)
          : Math.sin(lift * Math.PI) * 0.95;
        dummy.position.set(Math.cos(a) * rad, y, Math.sin(a) * 0.25);
        dummy.rotation.set(t * 2 + i, t * 2.5, i);
        dummy.scale.setScalar(Math.max(0.0001, sc));
      } else {
        dummy.position.set(0, -10, 0);
        dummy.scale.setScalar(0.0001);
      }
      dummy.updateMatrix();
      emoteInst.setMatrixAt(i, dummy.matrix);
    }
    emoteInst.instanceMatrix.needsUpdate = true;
  }

  function setPoseAlong(curve, p, { distDelta = 0, mode = 'walk' } = {}) {
    if (!curve) return;
    setVehicleMode(mode);
    const u = Math.max(0.001, Math.min(0.999, p));
    curve.getPointAt(u, tmpPrev);
    curve.getPointAt(Math.min(1, u + 0.015), tmpNext);
    group.position.copy(tmpPrev);
    const dx = tmpNext.x - tmpPrev.x;
    const dz = tmpNext.z - tmpPrev.z;
    if (dx * dx + dz * dz > 1e-6) {
      group.rotation.y = Math.atan2(dx, dz);
    }
    if (Math.abs(distDelta) > 0.0005 && mode === 'walk') {
      walkPhase += distDelta * 6.4;
      walkBlend = Math.min(1, walkBlend + 0.35);
    }
  }

  const api = {
    group,
    role,

    setGesture(name) {
      curGesture = GESTURE_POSES[name] ? name : 'idle';
      gestureT = 0;
    },

    handHold(on) {
      holdingHands = Boolean(on);
    },

    lookAt(v) {
      if (!v) return;
      const vx = Array.isArray(v) ? v[0] : v.x;
      const vz = Array.isArray(v) ? v[2] : v.z;
      group.rotation.y = Math.atan2(vx - group.position.x, vz - group.position.z);
    },

    setTheme(t) {
      sharedU.uTheme.value = t === 'dark' ? 1 : 0;
    },

    setProgress(p) {
      if (activeWalk && activeWalk.curve) {
        setPoseAlong(activeWalk.curve, p, { distDelta: 0.08, mode: activeWalk.mode });
      }
    },

    setPoseAlong,

    walkTo(points, { mode = 'walk', duration = 1200 } = {}) {
      if (activeWalk) {
        activeWalk.resolve();
        activeWalk = null;
      }
      const pts = (points || []).map((p) => (p.isVector3 ? p.clone() : new THREE.Vector3(p[0], p[1] || 0, p[2])));
      if (pts.length < 2) {
        if (pts.length === 1) group.position.copy(pts[0]);
        setVehicleMode('walk');
        return Promise.resolve();
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (reduced || duration <= 0) {
        setPoseAlong(curve, 1, { distDelta: 0, mode: 'walk' });
        walkBlend = 0;
        return Promise.resolve();
      }
      setVehicleMode(mode);
      return new Promise((resolve) => {
        activeWalk = { curve, len: curve.getLength(), elapsed: 0, duration: duration / 1000, mode, prevU: 0, resolve };
      });
    },

    update(t, dt = 0.016) {
      simTime = t;
      sharedU.uTime.value = t;
      gestureT += dt;

      if (activeWalk) {
        activeWalk.elapsed += dt;
        const u = Math.min(1, activeWalk.elapsed / Math.max(0.05, activeWalk.duration));
        // Smooth ease-in-out
        const eased = u * u * (3 - 2 * u);
        const dist = (eased - activeWalk.prevU) * activeWalk.len;
        activeWalk.prevU = eased;
        setPoseAlong(activeWalk.curve, eased, { distDelta: dist, mode: activeWalk.mode });
        if (u >= 1) {
          const done = activeWalk.resolve;
          activeWalk = null;
          setVehicleMode('walk');
          walkBlend = 0;
          done();
        }
      } else {
        // Decay walkBlend smoothly to standing when scrub stops
        walkBlend = Math.max(0, walkBlend - dt * 4.5);
      }

      if (vehicleGroup.visible) {
        // Authentic gentle riding motion: rail rock on trains/shinkansen, wave pitch+roll on boat
        const isBoat = activeMode === 'boat';
        vehicleGroup.position.y = Math.sin(t * (isBoat ? 4.2 : 8.5)) * (isBoat ? 0.05 : 0.025);
        vehicleGroup.rotation.z = Math.sin(t * (isBoat ? 3.2 : 5.4)) * (isBoat ? 0.08 : 0.032);
        vehicleGroup.rotation.x = isBoat ? Math.cos(t * 2.6) * 0.05 : 0;
      } else if (popOutT < 1) {
        popOutT = Math.min(1, popOutT + dt * 3.8);
        const bounce = 1 + Math.sin(popOutT * Math.PI) * 0.16;
        figsGroup.scale.setScalar(0.75 + popOutT * 0.25 * bounce);
      } else {
        figsGroup.scale.setScalar(1);
      }
      applyPose(t, dt);
    },

    dispose() {
      if (activeWalk) { activeWalk.resolve(); activeWalk = null; }
      figA.skeleton.dispose();
      figB.skeleton.dispose();
      figA.bodyGeo.dispose();
      figA.outlineGeo.dispose();
      figB.bodyGeo.dispose();
      figB.outlineGeo.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      emoteGeo.dispose();
      for (const pair of Object.values(vehicleGeos)) {
        pair.body.dispose();
        pair.outline.dispose();
      }
      bodyMat.dispose();
      outlineMat.dispose();
      vehicleMat.dispose();
      emoteMat.dispose();
    },
  };

  applyPose(0, 0.016);
  return api;
}

// ── mountCharacterSelect: 3D Holographic Turntable (with art.js SVG fallback!)
export function mountCharacterSelect(el, { selected = null, theme = 'light', onChange, onConfirm } = {}) {
  if (!el) return { setSelected() {}, setTheme() {}, destroy() {} };

  let currentRole = selected === 'her' ? 'her' : selected === 'me' ? 'me' : 'me';
  let currentTheme = theme === 'dark' ? 'dark' : 'light';
  let destroyed = false;
  let rafId = 0;
  let renderer = null;
  let threeScene = null;
  let camera = null;
  let kit = null;
  let figA = null;
  let figB = null;
  let turnGroup = null;
  let bodyMat = null;
  let outlineMat = null;
  let baseDisc = null;
  let turnAngle = currentRole === 'me' ? 0.34 : -0.34;
  let turnVel = 0;
  let stepA = currentRole === 'me' ? 0.45 : -0.1;
  let stepB = currentRole === 'her' ? 0.45 : -0.1;
  let simT = 0;

  el.innerHTML = '';
  const root = document.createElement('div');
  root.className = 'c3d-select holo-card';
  root.innerHTML = `
    <div class="c3d-select-stage">
      <div class="c3d-select-fallback">${coupleSvg({ selected: currentRole, theme: currentTheme })}</div>
      <div class="c3d-select-canvas" aria-hidden="true"></div>
      <button type="button" class="c3d-select-arrow c3d-select-prev" aria-label="Choose Mykola">‹</button>
      <button type="button" class="c3d-select-arrow c3d-select-next" aria-label="Choose Киця">›</button>
    </div>
    <div class="c3d-select-live" aria-live="polite"></div>
    <div class="c3d-select-bar" role="radiogroup" aria-label="Choose your character">
      <button type="button" class="c3d-select-role c3d-role-me" role="radio" data-role="me" aria-checked="${currentRole === 'me'}">
        <span class="c3d-role-dot" aria-hidden="true">●</span> Mykola
      </button>
      <button type="button" class="c3d-select-role c3d-role-her" role="radio" data-role="her" aria-checked="${currentRole === 'her'}">
        <span class="c3d-role-dot" aria-hidden="true">◆</span> Киця
      </button>
    </div>
    <button type="button" class="c3d-select-confirm">Play as ${currentRole === 'me' ? 'Mykola' : 'Киця'}</button>
  `;
  el.appendChild(root);

  const stageEl = root.querySelector('.c3d-select-stage');
  const fallbackEl = root.querySelector('.c3d-select-fallback');
  const canvasWrap = root.querySelector('.c3d-select-canvas');
  const liveEl = root.querySelector('.c3d-select-live');
  const confirmBtn = root.querySelector('.c3d-select-confirm');
  const roleBtns = [...root.querySelectorAll('.c3d-select-role')];
  const detachHolo = attachHolo(root);

  function labelOf(r) { return r === 'her' ? 'Киця' : 'Mykola'; }

  function syncUI(announce = false) {
    for (const b of roleBtns) {
      b.setAttribute('aria-checked', b.dataset.role === currentRole ? 'true' : 'false');
    }
    confirmBtn.textContent = `Play as ${labelOf(currentRole)}`;
    confirmBtn.dataset.role = currentRole;
    fallbackEl.innerHTML = coupleSvg({ selected: currentRole, theme: currentTheme });
    if (announce) liveEl.textContent = `${labelOf(currentRole)} selected`;
  }
  syncUI(false);

  function pick(r, emit = true) {
    const next = r === 'her' ? 'her' : 'me';
    if (next === currentRole && !emit) return;
    currentRole = next;
    syncUI(true);
    if (emit && typeof onChange === 'function') onChange(currentRole);
  }

  for (const b of roleBtns) b.addEventListener('click', () => pick(b.dataset.role, true));
  root.querySelector('.c3d-select-prev').addEventListener('click', () => pick('me', true));
  root.querySelector('.c3d-select-next').addEventListener('click', () => pick('her', true));
  confirmBtn.addEventListener('click', () => { if (typeof onConfirm === 'function') onConfirm(currentRole); });

  // Swipe left/right on turntable
  let sx = null;
  stageEl.addEventListener('pointerdown', (e) => { sx = e.clientX; });
  stageEl.addEventListener('pointerup', (e) => {
    if (sx == null) return;
    const dx = e.clientX - sx;
    sx = null;
    if (Math.abs(dx) > 36) pick(dx < 0 ? 'her' : 'me', true);
  });

  const onKey = (e) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); pick('me', true); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); pick('her', true); }
    else if (e.key === 'Enter' && root.contains(document.activeElement) && document.activeElement !== confirmBtn) {
      if (typeof onConfirm === 'function') onConfirm(currentRole);
    }
  };
  root.addEventListener('keydown', onKey);

  // Dedicated crisp AA + DPR 2 renderer for the short-lived character-select turntable (disposed cleanly on destroy!)
  let sharedU = null;
  let shadowA = null;
  let shadowB = null;
  let shadowGeo = null;
  let shadowMat = null;

  async function boot3D() {
    if (destroyed || !supports3D()) return;
    try {
      const { THREE, BufferGeometryUtils } = await loadThreeLibs();
      if (destroyed) return;

      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        stencil: false,
        depth: true,
        powerPreference: 'high-performance',
        failIfMajorPerformanceCaveat: false,
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.03;
      canvasWrap.appendChild(renderer.domElement);

      kit = createKit(THREE, BufferGeometryUtils);
      threeScene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(32, 16 / 10, 0.2, 40);
      camera.position.set(0, 1.72, 5.15);
      camera.lookAt(0, 0.96, 0);

      turnGroup = new THREE.Group();
      baseDisc = kit.makeBaseDisc(1.85, kit.PALETTE.kaki);
      turnGroup.add(baseDisc.group);

      sharedU = {
        uTime: { value: 0 },
        uTheme: { value: currentTheme === 'dark' ? 1 : 0 },
        uLightDir: { value: new THREE.Vector3(0.68, 0.56, 0.65).normalize() },
      };
      bodyMat = new THREE.ShaderMaterial({ vertexShader: SKIN_VERT, fragmentShader: COUPLE_FRAG, uniforms: { ...sharedU, uOutline: { value: 0 } } });
      outlineMat = new THREE.ShaderMaterial({
        vertexShader: SKIN_VERT,
        fragmentShader: OUTLINE_FRAG,
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        uniforms: { ...sharedU, uOutline: { value: 0.007 } },
      });

      figA = buildChibiFigurine(THREE, false, bodyMat, outlineMat, { highRes: true });
      figB = buildChibiFigurine(THREE, true, bodyMat, outlineMat, { highRes: true });
      figA.root.position.set(-0.64, 0, 0);
      figB.root.position.set(0.64, 0, 0);
      turnGroup.add(figA.root, figB.root);

      // Soft radial contact shadow under each figurine
      shadowGeo = new THREE.PlaneGeometry(0.95, 0.95);
      shadowGeo.rotateX(-Math.PI / 2);
      shadowMat = new THREE.ShaderMaterial({
        vertexShader: SHADOW_VERT,
        fragmentShader: SHADOW_FRAG,
        transparent: true,
        depthWrite: false,
        uniforms: { uTheme: sharedU.uTheme },
      });
      shadowA = new THREE.Mesh(shadowGeo, shadowMat);
      shadowB = new THREE.Mesh(shadowGeo, shadowMat);
      shadowA.position.set(-0.64, 0.014, stepA);
      shadowB.position.set(0.64, 0.014, stepB);
      turnGroup.add(shadowA, shadowB);

      threeScene.add(turnGroup);

      const applyTheme = () => {
        const dark = currentTheme === 'dark';
        // Transparent canvas blends smoothly over the Yūyake CSS sky gradient of .c3d-select-stage!
        threeScene.background = null;
        kit.setTheme(currentTheme);
        sharedU.uTheme.value = dark ? 1 : 0;
      };
      applyTheme();

      const size = () => {
        if (!renderer || !camera) return;
        const w = Math.max(120, canvasWrap.clientWidth || 320);
        const h = Math.max(120, canvasWrap.clientHeight || 200);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      };
      size();

      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      let last = performance.now();
      let stepAV = 0, stepBV = 0;
      let selBlend = currentRole === 'me' ? 1 : 0;
      let selBlendV = 0;

      const tick = (now) => {
        rafId = 0;
        if (destroyed) return;
        const dt = Math.min(0.05, Math.max(0.008, (now - last) / 1000));
        last = now;
        simT += reduced ? 0 : dt;
        sharedU.uTime.value = simT;
        kit.setTime(simT);

        // Smooth critically damped spring choreography: chosen steps forward & waves, other gently bows
        const goalAngle = currentRole === 'me' ? 0.30 : -0.30;
        [turnAngle, turnVel] = springStep(turnAngle, turnVel, goalAngle, 5.2, dt);
        turnGroup.rotation.y = turnAngle + (reduced ? 0 : Math.sin(simT * 0.7) * 0.04);

        const goalA = currentRole === 'me' ? 0.44 : -0.14;
        const goalB = currentRole === 'her' ? 0.44 : -0.14;
        [stepA, stepAV] = springStep(stepA, stepAV, goalA, 6.2, dt);
        [stepB, stepBV] = springStep(stepB, stepBV, goalB, 6.2, dt);
        [selBlend, selBlendV] = springStep(selBlend, selBlendV, currentRole === 'me' ? 1 : 0, 7.2, dt);

        const breathA = reduced ? 0 : Math.sin(simT * 2.2) * 0.018;
        const breathB = reduced ? 0 : Math.sin(simT * 2.2 + 0.9) * 0.018;
        const swayA = reduced ? 0 : Math.sin(simT * 1.35) * 0.026;
        const swayB = reduced ? 0 : Math.sin(simT * 1.35 + 1.1) * 0.026;

        figA.root.position.set(-0.62, 0, stepA);
        figB.root.position.set(0.62, 0, stepB);
        shadowA.position.set(-0.62, 0.014, stepA);
        shadowB.position.set(0.62, 0.014, stepB);

        const wave = reduced ? 0 : Math.sin(simT * 7.4) * 0.28;
        const headBob = reduced ? 0 : Math.sin(simT * 2.8) * 0.035;
        const m = Math.max(0, Math.min(1, selBlend));
        const h = 1 - m;

        // Smoothly eased Mykola pose (waves outer left arm when selected, gently bows when other)
        figA.bones.body.position.y = 0.55 + breathA;
        figA.bones.body.rotation.set(h * 0.36, 0, swayA);
        figA.bones.head.rotation.set(h * 0.22 - m * 0.04, 0, headBob);
        figA.bones.armL.rotation.set(m * -2.35 + h * 0.12, 0, m * (-0.42 + wave) - h * 0.08);
        figA.bones.armR.rotation.set(-0.08, 0, 0.12);

        // Smoothly eased Киця pose (waves outer right arm when selected, gently bows when other)
        figB.bones.body.position.y = 0.52 + breathB;
        figB.bones.body.rotation.set(m * 0.36, 0, swayB);
        figB.bones.head.rotation.set(m * 0.22 - h * 0.04, 0, -headBob * 1.1);
        figB.bones.armR.rotation.set(h * -2.35 + m * 0.12, 0, h * (0.42 - wave) + m * 0.08);
        figB.bones.armL.rotation.set(-0.08, 0, -0.12);

        size();
        renderer.render(threeScene, camera);
        root.classList.add('c3d-select-ready');
        if (!reduced) rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    } catch {
      // Keeps SVG fallback cleanly with zero errors
    }
  }
  boot3D();

  return {
    setSelected(r) { pick(r, false); },
    setTheme(t) {
      currentTheme = t === 'dark' ? 'dark' : 'light';
      syncUI(false);
      if (threeScene && kit && sharedU) {
        threeScene.background = null;
        kit.setTheme(currentTheme);
        sharedU.uTheme.value = currentTheme === 'dark' ? 1 : 0;
      }
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      if (rafId) cancelAnimationFrame(rafId);
      root.removeEventListener('keydown', onKey);
      detachHolo();
      if (figA) { figA.skeleton.dispose(); figA.bodyGeo.dispose(); figA.outlineGeo.dispose(); }
      if (figB) { figB.skeleton.dispose(); figB.bodyGeo.dispose(); figB.outlineGeo.dispose(); }
      if (bodyMat) bodyMat.dispose();
      if (outlineMat) outlineMat.dispose();
      if (shadowGeo) shadowGeo.dispose();
      if (shadowMat) shadowMat.dispose();
      if (kit && turnGroup) kit.disposeObject(turnGroup);
      if (renderer) {
        if (renderer.domElement.parentNode === canvasWrap) canvasWrap.removeChild(renderer.domElement);
        renderer.dispose();
        renderer = null;
      }
      el.innerHTML = '';
    },
  };
}

// ── Shared Cinematic Helpers (Hiroshige Yūyake Sunset Sky, Washi Station Sign, Smooth City Props) ──
const SKY_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SKY_FRAG = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uUpper;
uniform vec3 uMid;
uniform vec3 uBot;
uniform float uTime;
varying vec2 vUv;
void main() {
  float y = clamp(vUv.y, 0.0, 1.0);
  // Smooth 4-stop Hiroshige Yūyake gradient (horizon yamabuki -> kaki -> akane -> edo-murasaki)
  vec3 col;
  if (y < 0.34) {
    col = mix(uBot, uMid, smoothstep(0.0, 0.34, y));
  } else if (y < 0.68) {
    col = mix(uMid, uUpper, smoothstep(0.34, 0.68, y));
  } else {
    col = mix(uUpper, uTop, smoothstep(0.68, 1.0, y));
  }
  // Soft drifting kasumi evening cloud mist bands
  float cloud1 = smoothstep(0.2, 0.8, sin(vUv.x * 4.2 + uTime * 0.08) * 0.5 + 0.5)
    * exp(-pow((y - 0.48) * 7.5, 2.0));
  float cloud2 = smoothstep(0.3, 0.9, cos(vUv.x * 6.5 - uTime * 0.06) * 0.5 + 0.5)
    * exp(-pow((y - 0.62) * 9.0, 2.0));
  col += vec3(0.08, 0.05, 0.03) * (cloud1 * 0.45 + cloud2 * 0.32);
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

function makeSignTexture(THREE, topText, subText, accent = '#0072bc') {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext && c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#fbf4e8';
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = '#1c1c24';
  ctx.lineWidth = 12;
  ctx.strokeRect(8, 8, 496, 240);
  ctx.fillStyle = accent;
  ctx.fillRect(16, 162, 480, 24);
  ctx.fillStyle = '#1c1c24';
  ctx.font = '700 62px Inter, system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(topText, 256, 92);
  ctx.fillStyle = '#4b3f54';
  ctx.font = '600 30px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText(subText, 256, 214);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeCityProp(THREE, kit, cityName) {
  const { PALETTE, HoloMaterial, InkMaterial, GlowMaterial, makeMerged, rboxGeo, boxGeo, cylGeo, sphereGeo } = kit;
  const g = new THREE.Group();
  const c = String(cityName || 'tokyo').toLowerCase();
  const washiMat = HoloMaterial({ base: PALETTE.paper, accent: 0xf4dfcc, iridescence: 0.08, inkRim: 0.35 });
  const accentMat = HoloMaterial({
    base: c.includes('osaka') ? 0xd9483b : c.includes('kyoto') ? 0xc83a2b : c.includes('nara') ? 0x7aa874 : 0xe05848,
    accent: PALETTE.kaki,
    iridescence: 0.45,
    glow: 0.16,
    inkRim: 0.35,
  });
  const aiMat = HoloMaterial({ base: PALETTE.ai, accent: PALETTE.murasaki, iridescence: 0.32, inkRim: 0.32 });

  if (c.includes('osaka')) {
    // Warm Dōtonbori sunset billboard with glowing golden runner + bevelled Osaka Castle
    g.add(makeMerged([
      rboxGeo(1.75, 1.95, 0.18, 0.08, 0, 1.2, -1.25),
    ], aiMat, { edges: true, threshold: 35, edgeOpacity: 0.35 }).mesh);
    g.add(makeMerged([
      sphereGeo(0.14, 12, 10, 0, 1.72, -1.12),
      rboxGeo(0.2, 0.50, 0.08, 0.03, 0, 1.35, -1.12),
      rboxGeo(0.09, 0.52, 0.08, 0.03, -0.26, 1.62, -1.12, 0, 0, 0.58),
      rboxGeo(0.09, 0.52, 0.08, 0.03, 0.26, 1.62, -1.12, 0, 0, -0.58),
      rboxGeo(0.10, 0.44, 0.08, 0.03, -0.15, 0.98, -1.12, 0, 0, -0.32),
      rboxGeo(0.10, 0.44, 0.08, 0.03, 0.17, 1.02, -1.12, 0, 0, 0.48),
    ], GlowMaterial({ color: PALETTE.yamabuki }), { edges: false }).mesh);
    g.add(makeMerged([
      cylGeo(0.75, 1.12, 0.65, 4, 1.95, 0.32, -1.5, 0, Math.PI / 4),
      rboxGeo(1.02, 0.85, 1.02, 0.06, 1.95, 0.95, -1.5),
    ], washiMat, { edges: true, threshold: 34, edgeOpacity: 0.32 }).mesh);
    g.add(makeMerged([
      cylGeo(0.30, 0.98, 0.38, 4, 1.95, 1.56, -1.5, 0, Math.PI / 4),
    ], HoloMaterial({ base: 0x62b89e, accent: PALETTE.yamabuki, iridescence: 0.42, glow: 0.12 }), { edges: true, threshold: 34, edgeOpacity: 0.3 }).mesh);
  } else if (c.includes('kyoto')) {
    const toriiGeos = [];
    for (let i = 0; i < 4; i++) {
      const z = -0.9 - i * 0.75;
      toriiGeos.push(
        cylGeo(0.06, 0.072, 1.45, 12, -0.58, 0.72, z),
        cylGeo(0.06, 0.072, 1.45, 12, 0.58, 0.72, z),
        rboxGeo(1.58, 0.11, 0.12, 0.03, 0, 1.46, z),
        rboxGeo(1.32, 0.07, 0.09, 0.02, 0, 1.22, z),
      );
    }
    g.add(makeMerged(toriiGeos, accentMat, { edges: false }).mesh);
    const pagGeos = [rboxGeo(0.65, 2.2, 0.65, 0.05, 1.95, 1.1, -1.6)];
    for (let i = 0; i < 4; i++) pagGeos.push(cylGeo(0.32 - i * 0.04, 0.78 - i * 0.08, 0.24, 4, 1.95, 0.65 + i * 0.52, -1.6, 0, Math.PI / 4));
    g.add(makeMerged(pagGeos, aiMat, { edges: true, threshold: 35, edgeOpacity: 0.35 }).mesh);
  } else if (c.includes('nara')) {
    g.add(makeMerged([
      rboxGeo(2.8, 0.9, 1.1, 0.06, 0, 0.45, -1.8),
      cylGeo(0.85, 1.95, 0.65, 4, 0, 1.25, -1.8, 0, Math.PI / 4),
    ], aiMat, { edges: true, threshold: 35, edgeOpacity: 0.35 }).mesh);
    const deerMat = HoloMaterial({ base: 0xd99b6a, accent: PALETTE.yamabuki, iridescence: 0.25, inkRim: 0.32 });
    const dx = 1.08;
    const deerBody = makeMerged([
      rboxGeo(0.32, 0.26, 0.62, 0.06, dx, 0.52, -0.15),
      cylGeo(0.038, 0.028, 0.4, 10, dx - 0.12, 0.2, 0.06),
      cylGeo(0.038, 0.028, 0.4, 10, dx + 0.12, 0.2, 0.06),
      cylGeo(0.038, 0.028, 0.4, 10, dx - 0.12, 0.2, -0.36),
      cylGeo(0.038, 0.028, 0.4, 10, dx + 0.12, 0.2, -0.36),
    ], deerMat, { edges: false }).mesh;
    const deerHead = new THREE.Group();
    deerHead.position.set(dx, 0.6, 0.15);
    deerHead.add(makeMerged([
      cylGeo(0.065, 0.075, 0.36, 10, 0, 0.18, 0.02, 0.2),
      rboxGeo(0.20, 0.16, 0.30, 0.05, 0, 0.38, 0.14),
      cylGeo(0.015, 0.02, 0.22, 6, -0.06, 0.54, 0.08, -0.2, 0, 0.25),
      cylGeo(0.015, 0.02, 0.22, 6, 0.06, 0.54, 0.08, -0.2, 0, -0.25),
    ], deerMat, { edges: false }).mesh);
    g.add(deerBody, deerHead);
    g.userData.bowDeer = deerHead;
  } else if (c.includes('himeji') || c.includes('kobe')) {
    g.add(makeMerged([
      rboxGeo(1.5, 0.5, 1.3, 0.06, -0.6, 0.55, -1.4),
      rboxGeo(1.1, 0.45, 1.0, 0.05, -0.6, 1.15, -1.4),
      rboxGeo(0.75, 0.4, 0.72, 0.05, -0.6, 1.72, -1.4),
    ], washiMat, { edges: true, threshold: 34, edgeOpacity: 0.32 }).mesh);
    g.add(makeMerged([
      cylGeo(0.65, 1.32, 0.26, 4, -0.6, 0.88, -1.4, 0, Math.PI / 4),
      cylGeo(0.45, 1.0, 0.24, 4, -0.6, 1.46, -1.4, 0, Math.PI / 4),
      cylGeo(0.2, 0.72, 0.28, 4, -0.6, 2.02, -1.4, 0, Math.PI / 4),
    ], HoloMaterial({ base: 0x7a6a98, accent: PALETTE.sakura, iridescence: 0.42 }), { edges: false }).mesh);
    g.add(makeMerged([
      cylGeo(0.18, 0.38, 1.2, 14, 1.9, 0.6, -1.4),
      cylGeo(0.32, 0.18, 1.0, 14, 1.9, 1.65, -1.4),
    ], accentMat, { edges: false }).mesh);
  } else {
    g.add(makeMerged([
      cylGeo(0.12, 0.62, 2.2, 4, -0.9, 1.1, -1.5, 0, Math.PI / 4),
      rboxGeo(0.68, 0.18, 0.68, 0.04, -0.9, 1.15, -1.5),
      cylGeo(0.02, 0.08, 0.85, 10, -0.9, 2.55, -1.5),
    ], accentMat, { edges: true, threshold: 34, edgeOpacity: 0.32 }).mesh);
    g.add(makeMerged([
      cylGeo(0.08, 0.34, 3.0, 16, 1.55, 1.5, -1.7),
      cylGeo(0.28, 0.28, 0.22, 16, 1.55, 1.95, -1.7),
    ], HoloMaterial({ base: PALETTE.paper, accent: PALETTE.yamabuki, iridescence: 0.45, glow: 0.14 }), { edges: false }).mesh);
  }
  return g;
}

// ── 1. playWelcome(el, { theme, role }) → { done: Promise, skip(), destroy() }
// Full-bleed dawn Shinkansen platform: N700 glides in, doors open, Mykola & Киця step out hand-in-hand & wave!
export function playWelcome(el, { theme = 'light', role = 'me' } = {}) {
  const noop = { done: Promise.resolve(), skip() {}, destroy() {} };
  if (!el || typeof document === 'undefined') return noop;

  const isDark = theme === 'dark' || document.documentElement.dataset.theme === 'dark';
  const reduced = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  el.innerHTML = '';
  const root = document.createElement('div');
  root.className = 'c3d-cine';
  root.innerHTML = `
    <div class="c3d-poster">${poster('shinkansen', { theme: isDark ? 'dark' : 'light' })}</div>
    <div class="c3d-cine-canvas" aria-hidden="true"></div>
    <div class="c3d-cine-vignette" aria-hidden="true"></div>
  `;
  el.appendChild(root);
  const canvasWrap = root.querySelector('.c3d-cine-canvas');

  let resolveDone;
  const done = new Promise((r) => { resolveDone = r; });
  let resolved = false;
  let destroyed = false;
  let skipped = false;
  let rafId = 0;
  let renderer = null;
  let threeScene = null;
  let camera = null;
  let kit = null;
  let couple = null;
  let signTex = null;
  let trainGeoPair = null;
  let trainMat = null;
  let outlineMat = null;
  let skyMat = null;

  const finishDone = () => {
    if (!resolved) { resolved = true; resolveDone(); }
  };

  function skip() {
    skipped = true;
    finishDone();
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    finishDone();
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    if (couple) { couple.dispose(); couple = null; }
    if (signTex) { signTex.dispose(); signTex = null; }
    if (trainGeoPair) { trainGeoPair.body.dispose(); trainGeoPair.outline.dispose(); trainGeoPair = null; }
    if (trainMat) { trainMat.dispose(); trainMat = null; }
    if (outlineMat) { outlineMat.dispose(); outlineMat = null; }
    if (skyMat) { skyMat.dispose(); skyMat = null; }
    if (kit && threeScene) kit.disposeObject(threeScene);
    if (renderer && renderer.domElement.parentNode === canvasWrap) {
      canvasWrap.removeChild(renderer.domElement);
    }
    el.innerHTML = '';
  }

  // Tap to skip intro choreography immediately (still keeps calm idle loop until destroy)
  root.addEventListener('click', skip);

  if (!supports3D()) {
    finishDone();
    return { done, skip, destroy };
  }

  (async () => {
    try {
      const { THREE, BufferGeometryUtils } = await loadThreeLibs();
      if (destroyed) return;
      renderer = getSharedRendererForSelect(THREE, canvasWrap);
      if (!renderer) { finishDone(); return; }

      kit = createKit(THREE, BufferGeometryUtils);
      kit.setTheme(isDark ? 'dark' : 'light');
      threeScene = new THREE.Scene();
      threeScene.fog = new THREE.FogExp2(isDark ? 0x1a1730 : 0xf4c89b, 0.014);

      camera = new THREE.PerspectiveCamera(36, 16 / 10, 0.2, 90);
      camera.position.set(0.8, 2.3, 8.6);
      camera.lookAt(0, 0.85, 0);

      // 1. Hiroshige Yūyake sunset sky backdrop (yamabuki -> kaki -> akane -> edo-murasaki; yoru murasaki -> kon)
      const skyU = {
        uTop: { value: new THREE.Color(isDark ? 0x141a2e : 0x5b3a6e) },
        uUpper: { value: new THREE.Color(isDark ? 0x221b38 : 0xb73e42) },
        uMid: { value: new THREE.Color(isDark ? 0x2f2144 : 0xed8a3d) },
        uBot: { value: new THREE.Color(isDark ? 0x1d1a33 : 0xf6c555) },
        uTime: { value: 0 },
      };
      skyMat = new THREE.ShaderMaterial({ vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, uniforms: skyU, depthWrite: false });
      const skyPlane = new THREE.Mesh(new THREE.PlaneGeometry(54, 18), skyMat);
      skyPlane.position.set(0, 3.0, -18);
      threeScene.add(skyPlane);

      // Warm low-sun Yūyake sun disc behind Mount Fuji
      const sunDisc = new THREE.Mesh(
        new THREE.CircleGeometry(1.55, 36),
        kit.GlowMaterial({ color: isDark ? 0xf6c555 : 0xffdf88, opacity: isDark ? 0.65 : 0.92 }),
      );
      sunDisc.position.set(1.65, 3.45, -14.5);
      threeScene.add(sunDisc);

      // 2. Smooth 36-segment distant Mount Fuji (warm murasaki-indigo silhouette + sunlit sakura-washi snow cap)
      const fujiSlope = kit.makeMerged([kit.cylGeo(1.12, 3.75, 2.45, 36, -1.5, 1.22, -9.4)],
        kit.HoloMaterial({ base: isDark ? 0x3a325c : 0x6f5585, accent: kit.PALETTE.sakura, iridescence: 0.22, inkRim: 0.22 }), { edges: false }).mesh;
      const fujiCap = kit.makeMerged([kit.cylGeo(0.40, 1.12, 0.94, 36, -1.5, 2.91, -9.4)],
        kit.HoloMaterial({ base: 0xfff8f0, accent: kit.PALETTE.yamabuki, iridescence: 0.28, glow: 0.14, inkRim: 0.16 }), { edges: false }).mesh;
      threeScene.add(fujiSlope, fujiCap);

      // 3. Kinari washi Shinkansen station platform + blue accent strip + yamabuki safety line
      const platMat = kit.HoloMaterial({ base: isDark ? 0x231d32 : kit.PALETTE.paper, accent: isDark ? 0x332948 : 0xf2dfcb, iridescence: 0.04, inkRim: 0.26 });
      const platform = kit.makeMerged([
        kit.rboxGeo(18, 0.45, 7.6, 0.06, 0, -0.225, 2.1),
        kit.boxGeo(18, 0.25, 3.2, 0, -0.58, -3.2),
      ], platMat, { edges: false }).mesh;
      threeScene.add(platform);

      const trim = kit.makeMerged([
        kit.boxGeo(18, 0.06, 0.14, 0, 0.02, -1.52),
      ], kit.HoloMaterial({ base: kit.PALETTE.tokyo, accent: kit.PALETTE.yamabuki, iridescence: 0.28, glow: 0.12 }), { edges: false }).mesh;
      const yellowLine = kit.makeMerged([
        kit.boxGeo(18, 0.02, 0.12, 0, 0.015, -0.95),
      ], kit.HoloMaterial({ base: kit.PALETTE.yamabuki, accent: kit.PALETTE.kaki, iridescence: 0.08 }), { edges: false }).mesh;
      threeScene.add(trim, yellowLine);

      // 4. Overhead Shinkansen Wayfinding Platform Sign ("MUC → HND", NO kanji, clean margin below header!)
      const inkMat = kit.InkMaterial({ color: 0x282136, darkColor: 0x231d33 });
      const pillar = kit.makeMerged([
        kit.cylGeo(0.028, 0.028, 1.8, 10, -0.60, 3.55, -1.35),
        kit.cylGeo(0.028, 0.028, 1.8, 10, 0.60, 3.55, -1.35),
        kit.rboxGeo(1.64, 0.80, 0.09, 0.04, 0, 2.50, -1.35),
      ], inkMat, { edges: false }).mesh;
      threeScene.add(pillar);

      signTex = makeSignTexture(THREE, 'MUC → HND', '29 APR · JAPAN 2027', '#0072bc');
      if (signTex) {
        const signMat = new THREE.MeshBasicMaterial({ map: signTex });
        const signFace = new THREE.Mesh(new THREE.PlaneGeometry(1.54, 0.72), signMat);
        signFace.position.set(0, 2.50, -1.295);
        threeScene.add(signFace);
      }

      // 5. Bevelled Frosted Platform Safety Doors (slide apart at t = 2.0s)
      const doorMat = kit.HoloMaterial({ base: 0xfbf4e8, accent: kit.PALETTE.sakura, iridescence: 0.24, opacity: 0.82, transparent: true, inkRim: 0.30 });
      const doorL = kit.makeMerged([kit.rboxGeo(1.2, 0.92, 0.08, 0.03, -0.62, 0.46, -1.48)], doorMat, { edges: false }).mesh;
      const doorR = kit.makeMerged([kit.rboxGeo(1.2, 0.92, 0.08, 0.03, 0.62, 0.46, -1.48)], doorMat, { edges: false }).mesh;
      threeScene.add(doorL, doorR);

      // 6. Smooth Sculpted N700 Shinkansen (no duplicate passengers in window once couple steps onto platform!)
      const sharedU = { uTime: skyU.uTime, uTheme: { value: isDark ? 1 : 0 }, uLightDir: { value: new THREE.Vector3(0.72, 0.48, 0.62).normalize() } };
      trainMat = new THREE.ShaderMaterial({ vertexShader: SKIN_VERT, fragmentShader: COUPLE_FRAG, uniforms: { ...sharedU, uOutline: { value: 0 } } });
      outlineMat = new THREE.ShaderMaterial({
        vertexShader: SKIN_VERT,
        fragmentShader: OUTLINE_FRAG,
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        uniforms: { ...sharedU, uOutline: { value: 0.008 } },
      });
      trainGeoPair = buildVehicleGeos(THREE, 'shinkansen', { withPassengers: false });
      const trainGroup = new THREE.Group();
      trainGroup.add(new THREE.Mesh(trainGeoPair.body, trainMat), new THREE.Mesh(trainGeoPair.outline, outlineMat));
      trainGroup.rotation.y = -Math.PI / 2; // nose pointing left along the track!
      trainGroup.scale.setScalar(1.85);
      trainGroup.position.set(14, -0.35, -2.65);
      threeScene.add(trainGroup);

      // 7. Mykola & Киця stepping out hand-in-hand onto the dawn platform & waving!
      couple = createCouple(THREE, kit, { role, theme: isDark ? 'dark' : 'light', scale: 0.96 });
      couple.group.position.set(0, 0.02, -1.85);
      couple.group.visible = false;
      threeScene.add(couple.group);

      // 8. 28 Instanced drifting sakura petals (1 draw call)
      const PETALS = 28;
      const petalInst = new THREE.InstancedMesh(kit.boxGeo(0.09, 0.014, 0.055), kit.GlowMaterial({ color: kit.PALETTE.sakura, opacity: 0.92 }), PETALS);
      threeScene.add(petalInst);
      const dummy = new THREE.Object3D();

      const size = () => {
        if (!renderer || !camera) return;
        const w = Math.max(120, canvasWrap.clientWidth || root.clientWidth || 390);
        const h = Math.max(120, canvasWrap.clientHeight || root.clientHeight || 640);
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      };
      size();

      const stepCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.02, -1.75),
        new THREE.Vector3(0, 0.02, 0.4),
      ]);
      let t = reduced ? 4.8 : 0;
      let last = performance.now();
      let setWaved = false;

      const renderAt = (sec, dt) => {
        const effT = skipped ? Math.max(5.6, sec) : sec;
        skyU.uTime.value = effT;
        kit.setTime(effT);

        // Act 1 (0 -> 2.1s): N700 glides in and stops cleanly at x = 0.2
        const uTrain = Math.min(1, effT / 2.1);
        const easeTrain = 1 - Math.pow(1 - uTrain, 3);
        trainGroup.position.x = 13.5 * (1 - easeTrain) + 0.2;
        trainGroup.position.y = -0.35 + (uTrain < 1 ? Math.sin(effT * 14) * 0.015 * (1 - uTrain) : 0);

        // Act 2 (2.0 -> 2.8s): Platform doors slide smoothly open
        const uDoor = Math.max(0, Math.min(1, (effT - 2.0) / 0.75));
        const easeDoor = uDoor * uDoor * (3 - 2 * uDoor);
        doorL.position.x = -easeDoor * 1.1;
        doorR.position.x = easeDoor * 1.1;

        // Act 3 (2.3 -> 3.6s): Couple steps out hand-in-hand onto platform, turns & waves!
        if (effT >= 2.25) {
          couple.group.visible = true;
          const uStep = Math.max(0, Math.min(1, (effT - 2.25) / 1.35));
          const easeStep = 1 - Math.pow(1 - uStep, 2);
          couple.group.position.set(0, 0.02, -1.75 + easeStep * 2.15);
          couple.group.rotation.y = 0; // facing camera warmly
          if (uStep < 0.96) {
            couple.setGesture('idle');
            couple.setPoseAlong(stepCurve, easeStep, { distDelta: dt * 1.4 });
          } else if (!setWaved) {
            setWaved = true;
            couple.setGesture('wave');
          } else if (effT > 6.2) {
            couple.setGesture('idle');
          }
          couple.update(effT, dt);
        }

        // Slow cinematic dolly-in with portrait aspect compensation (keeps upper 65% rich, bottom ~35% calm for title UI!)
        const pBoost = camera.aspect < 0.9 ? Math.min(1.55, 1.0 / Math.max(0.55, camera.aspect)) : 1.0;
        const uCam = Math.min(1, effT / 5.4);
        const eCam = uCam * uCam * (3 - 2 * uCam);
        camera.position.set(0.8 * (1 - eCam), 2.35 - eCam * 0.35, (8.4 - eCam * 1.9) * pBoost);
        camera.lookAt(0, 0.18, -0.5);

        // Drifting sakura petals
        for (let i = 0; i < PETALS; i++) {
          const s = i * 1.47;
          const fall = (effT * 0.14 + s) % 1;
          dummy.position.set(-4.6 + ((i * 67) % 100) / 100 * 9.2 + Math.sin(effT * 1.1 + s) * 0.5, 4.4 - fall * 4.3, -2.5 + (i % 5) * 1.1);
          dummy.rotation.set(effT * 1.3 + s, effT * 0.8 + s, effT * 1.1);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          petalInst.setMatrixAt(i, dummy.matrix);
        }
        petalInst.instanceMatrix.needsUpdate = true;

        size();
        renderer.render(threeScene, camera);
        root.classList.add('c3d-cine-ready');
        if (effT >= 5.5) finishDone();
      };

      if (reduced) {
        renderAt(4.8, 0.016);
        finishDone();
        return;
      }

      const loop = (now) => {
        rafId = 0;
        if (destroyed) return;
        const dt = Math.min(0.05, Math.max(0.008, (now - last) / 1000));
        last = now;
        t += dt;
        renderAt(t, dt);
        rafId = requestAnimationFrame(loop);
      };
      renderAt(0, 0.016);
      rafId = requestAnimationFrame(loop);
    } catch {
      finishDone();
    }
  })();

  return { done, skip, destroy };
}

// ── 2. Full-Viewport 3D City-Arrival Interlude (6.5s, 3 acts: depart -> scenic ride -> arrive + city gesture)
export function playInterlude3D(kind = 'shinkansen', { from = 'Tokyo', to = 'Osaka', el = null, lines = [], theme = null, signal = null } = {}) {
  const isDark = theme === 'dark' || (theme == null && typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark');
  const reduced = Boolean(typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const esc = (s) => String(s ?? '').replace(/[<>&"]/g, '');

  let hostEl = el;
  let standalone = null;
  if (!hostEl && typeof document !== 'undefined') {
    standalone = document.createElement('div');
    standalone.className = 'c3d-interlude';
    standalone.setAttribute('role', 'dialog');
    standalone.setAttribute('aria-modal', 'true');
    standalone.setAttribute('aria-label', `${from} to ${to} arrival`);
    const copy = (lines && lines.length) ? lines : [`${from} → ${to}`, `Hello, ${to}.`];
    standalone.innerHTML = `
      <div class="c3d-cine-host"></div>
      <div class="c3d-interlude-lines c3d-interlude-bottom">
        ${copy.map((ln, i) => `<p class="c3d-interlude-line" style="animation-delay:${i * 650}ms">${esc(ln)}</p>`).join('')}
      </div>
      <button type="button" class="c3d-interlude-skip">Skip →</button>
    `;
    document.body.appendChild(standalone);
    hostEl = standalone.querySelector('.c3d-cine-host');
  }

  if (!hostEl || typeof document === 'undefined' || !supports3D()) {
    if (standalone) standalone.remove();
    const p = Promise.resolve({ destroy() {} });
    p.destroy = () => {};
    return p;
  }

  const toLower = String(to || '').toLowerCase();
  const fromLower = String(from || '').toLowerCase();
  const isFlight = kind === 'flight' || fromLower.includes('munich') || toLower.includes('munich');
  const posterId = isFlight
    ? (toLower.includes('munich') ? 'flight-home' : 'flight-out')
    : toLower.includes('osaka') ? 'osaka'
    : toLower.includes('kyoto') ? 'kyoto'
    : toLower.includes('nara') ? 'nara'
    : (toLower.includes('himeji') || toLower.includes('kobe')) ? 'himeji-kobe'
    : 'tokyo-bay';

  hostEl.innerHTML = '';
  const root = document.createElement('div');
  root.className = 'c3d-cine';
  root.innerHTML = `
    <div class="c3d-poster">${poster(posterId, { theme: isDark ? 'dark' : 'light' })}</div>
    <div class="c3d-cine-canvas" aria-hidden="true"></div>
    <div class="c3d-cine-vignette" aria-hidden="true"></div>
  `;
  hostEl.appendChild(root);
  const canvasWrap = root.querySelector('.c3d-cine-canvas');

  let destroyed = false;
  let rafId = 0;
  let timer = 0;
  let renderer = null;
  let threeScene = null;
  let camera = null;
  let kit = null;
  let couple = null;
  let trainGeoPair = null;
  let trainMat = null;
  let outlineMat = null;
  let skyMat = null;
  let flightBuilt = null;
  let resolvePromise;

  const cleanup = () => {
    if (destroyed) return;
    destroyed = true;
    clearTimeout(timer);
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    window.removeEventListener('keydown', onKey);
    if (couple) { couple.dispose(); couple = null; }
    if (flightBuilt) { try { flightBuilt.dispose(); } catch {} flightBuilt = null; }
    if (trainGeoPair) { trainGeoPair.body.dispose(); trainGeoPair.outline.dispose(); trainGeoPair = null; }
    if (trainMat) { trainMat.dispose(); trainMat = null; }
    if (outlineMat) { outlineMat.dispose(); outlineMat = null; }
    if (skyMat) { skyMat.dispose(); skyMat = null; }
    if (kit && threeScene) kit.disposeObject(threeScene);
    if (renderer && renderer.domElement.parentNode === canvasWrap) {
      canvasWrap.removeChild(renderer.domElement);
    }
    if (standalone) standalone.remove();
    else if (hostEl) hostEl.innerHTML = '';
    if (resolvePromise) resolvePromise({ destroy: cleanup });
  };

  const onKey = (e) => { if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') cleanup(); };
  window.addEventListener('keydown', onKey);
  if (standalone) standalone.addEventListener('click', cleanup, { once: true });
  if (signal) signal.addEventListener('abort', cleanup, { once: true });

  const promise = new Promise((resolve) => {
    resolvePromise = resolve;

    (async () => {
      try {
        const { THREE, BufferGeometryUtils } = await loadThreeLibs();
        if (destroyed) return;
        renderer = getSharedRendererForSelect(THREE, canvasWrap);
        if (!renderer) { cleanup(); return; }

        kit = createKit(THREE, BufferGeometryUtils);
        kit.setTheme(isDark ? 'dark' : 'light');
        threeScene = new THREE.Scene();

        const size = () => {
          if (!renderer || !camera) return;
          const w = Math.max(120, canvasWrap.clientWidth || root.clientWidth || 390);
          const h = Math.max(120, canvasWrap.clientHeight || root.clientHeight || 640);
          renderer.setSize(w, h, false);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
        };

        if (isFlight) {
          // Flight interlude: full-bleed 3D dot-matrix globe with plane flying MUC <-> HND!
          const jMod = await import('./scenes-journey.js');
          if (destroyed) return;
          const sid = toLower.includes('munich') ? 'flight-home' : 'flight-out';
          flightBuilt = jMod.scenes[sid].build(THREE, kit);
          threeScene.add(flightBuilt.group);
          const bgHex = isDark || sid === 'flight-home' ? 0x131932 : 0xedf2fc;
          threeScene.background = new THREE.Color(bgHex);
          camera = new THREE.PerspectiveCamera(36, 16 / 10, 0.2, 80);
          size();

          const renderFlight = (sec) => {
            size();
            const pBoost = camera.aspect < 0.9 ? Math.min(1.62, 1.02 / Math.max(0.54, camera.aspect)) : 1.0;
            const u = Math.min(1, sec / 5.8);
            const ease = u * u * (3 - 2 * u);
            flightBuilt.setProgress(0.06 + ease * 0.9);
            flightBuilt.update(sec);
            // Frame full globe + MUC<->HND arc in upper 65% with generous portrait margins!
            camera.position.set(Math.sin(sec * 0.25) * 0.35, 2.3, (9.8 - ease * 1.1) * pBoost);
            camera.lookAt(0, -0.55, 0);
            renderer.render(threeScene, camera);
            root.classList.add('c3d-cine-ready');
          };

          if (reduced) {
            renderFlight(4.8);
            resolve({ destroy: cleanup });
            return;
          }
          let t = 0, last = performance.now();
          const tickF = (now) => {
            rafId = 0;
            if (destroyed) return;
            const dt = Math.min(0.05, Math.max(0.008, (now - last) / 1000));
            last = now;
            t += dt;
            renderFlight(t);
            if (t < 6.4) rafId = requestAnimationFrame(tickF);
            else if (standalone) cleanup();
            else resolve({ destroy: cleanup });
          };
          renderFlight(0);
          rafId = requestAnimationFrame(tickF);
          timer = setTimeout(() => { if (standalone) cleanup(); else resolve({ destroy: cleanup }); }, 7200);
          return;
        }

        // Shinkansen 3-Act Parallax Interlude (6.6s):
        // Act 1 (0..1.4s): Departure city pulls cleanly away into the distance behind the train
        // Act 2 (0.4..4.4s): 3-layer parallax journey (far Fuji/hills -> mid tea/deer/torii/sea -> near catenary poles & speed lines!)
        // Act 3 (4.2..6.8s): Enlarged, luminous destination diorama rises & couple pops out with signature city gesture!
        const isDusk = (fromLower.includes('kyoto') && toLower.includes('tokyo')) || toLower.includes('osaka');
        const isKyotoToTokyo = fromLower.includes('kyoto') && toLower.includes('tokyo');
        // Hiroshige Yūyake sunset sky (yamabuki -> kaki -> akane -> edo-murasaki; yoru murasaki -> kon)
        const skyU = {
          uTop: { value: new THREE.Color(isDark ? 0x141a2e : isKyotoToTokyo ? 0x3b2654 : 0x5b3a6e) },
          uUpper: { value: new THREE.Color(isDark ? 0x221b38 : isKyotoToTokyo ? 0x8e3448 : isDusk ? 0xb7282e : 0xc44b48) },
          uMid: { value: new THREE.Color(isDark ? 0x2f2144 : 0xed8a3d) },
          uBot: { value: new THREE.Color(isDark ? 0x1d1a33 : 0xf6c555) },
          uTime: { value: 0 },
        };
        skyMat = new THREE.ShaderMaterial({ vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, uniforms: skyU, depthWrite: false });
        const sky = new THREE.Mesh(new THREE.PlaneGeometry(72, 22), skyMat);
        sky.position.set(0, 2.8, -20);
        threeScene.add(sky);
        threeScene.fog = new THREE.FogExp2(isDark ? 0x1d1a33 : 0xefb472, 0.011);

        camera = new THREE.PerspectiveCamera(36, 16 / 10, 0.2, 95);

        // Elevated Shinkansen viaduct sits in upper-middle (y = 0.55) keeping bottom ~38% calm!
        const railY = 0.55;
        const inkMat = kit.InkMaterial({ color: 0x2b2338, darkColor: 0x201a30 });
        const viaduct = kit.makeMerged([
          kit.boxGeo(32, 0.26, 1.25, 0, railY - 0.14, 0),
          kit.boxGeo(32, 0.07, 1.32, 0, railY - 0.01, 0),
        ], inkMat, { edges: false }).mesh;
        const railStrip = kit.makeMerged([
          kit.boxGeo(32, 0.055, 1.34, 0, railY - 0.07, 0),
        ], kit.HoloMaterial({ base: kit.PALETTE.tokyo, accent: kit.PALETTE.yamabuki, iridescence: 0.35, glow: 0.16 }), { edges: false }).mesh;
        threeScene.add(viaduct, railStrip);

        // ── Act 1: Departure City Silhouette (pulls cleanly back & left into distance — zero ghosting!)
        const depGroup = makeCityProp(THREE, kit, from);
        depGroup.position.set(-1.1, railY + 0.02, -1.8);
        depGroup.scale.setScalar(0.75);
        threeScene.add(depGroup);

        // ── Act 2 Parallax Layer 1 (FAR, z = -10, slow majestic drift): Smooth 36-seg Fuji / Hills
        const farGroup = new THREE.Group();
        const showFuji = toLower.includes('osaka') || toLower.includes('tokyo');
        if (showFuji) {
          farGroup.add(kit.makeMerged([kit.cylGeo(1.12, 3.85, 2.75, 36, 0, railY + 1.15, -10.2)],
            kit.HoloMaterial({ base: isKyotoToTokyo ? 0x5c4478 : 0x6f5585, accent: kit.PALETTE.sakura, iridescence: 0.28, inkRim: 0.22 }), { edges: false }).mesh);
          farGroup.add(kit.makeMerged([kit.cylGeo(0.38, 1.12, 1.05, 36, 0, railY + 3.05, -10.2)],
            kit.HoloMaterial({ base: 0xfff8f0, accent: kit.PALETTE.yamabuki, iridescence: 0.35, glow: 0.18 }), { edges: false }).mesh);
          // Warm Yūyake sunset sun disc beside Fuji
          farGroup.add(new THREE.Mesh(
            new THREE.CircleGeometry(1.15, 36),
            kit.GlowMaterial({ color: 0xf6c555, opacity: 0.92 }),
          ));
          farGroup.children[2].position.set(2.8, railY + 3.1, -11.5);
        } else if (toLower.includes('nara')) {
          farGroup.add(kit.makeMerged([kit.cylGeo(2.4, 5.2, 1.8, 32, 0, railY + 0.85, -10.2)],
            kit.HoloMaterial({ base: 0x829c5a, accent: kit.PALETTE.yamabuki, iridescence: 0.20, inkRim: 0.22 }), { edges: false }).mesh);
          farGroup.add(new THREE.Mesh(new THREE.CircleGeometry(1.05, 36), kit.GlowMaterial({ color: 0xf6c555, opacity: 0.92 })));
          farGroup.children[1].position.set(-2.4, railY + 2.8, -11.4);
        } else {
          farGroup.add(kit.makeMerged([kit.cylGeo(2.0, 5.4, 1.7, 32, -1.2, railY + 0.8, -10.5)],
            kit.HoloMaterial({ base: 0x6e5884, accent: kit.PALETTE.sakura, iridescence: 0.25 }), { edges: false }).mesh);
          const farSilhouette = makeCityProp(THREE, kit, to);
          farSilhouette.position.set(1.2, railY + 0.2, -9.2);
          farSilhouette.scale.setScalar(1.05);
          farGroup.add(farSilhouette);
        }
        threeScene.add(farGroup);

        // ── Act 2 Parallax Layer 2 (MID, z = -4.6, continuous scrolling instanced scenery!)
        const MID_COUNT = 12;
        const dummy = new THREE.Object3D();
        let midInst = null;
        let midSubInst = null;
        if (toLower.includes('nara')) {
          // Grazing low-poly deer & warm floating Kasuga lanterns across Nara meadow
          const dGeo = kit.mergeGeos([
            kit.boxGeo(0.28, 0.22, 0.56, 0, 0.42, 0),
            kit.boxGeo(0.14, 0.28, 0.16, 0, 0.62, 0.24),
            kit.cylGeo(0.03, 0.025, 0.34, 5, -0.09, 0.17, 0.18),
            kit.cylGeo(0.03, 0.025, 0.34, 5, 0.09, 0.17, 0.18),
            kit.cylGeo(0.03, 0.025, 0.34, 5, -0.09, 0.17, -0.18),
            kit.cylGeo(0.03, 0.025, 0.34, 5, 0.09, 0.17, -0.18),
          ]);
          midInst = new THREE.InstancedMesh(dGeo, kit.HoloMaterial({ base: 0xd99b6a, accent: kit.PALETTE.peach, iridescence: 0.38, inkRim: 0.55 }), MID_COUNT);
          midSubInst = new THREE.InstancedMesh(kit.cylGeo(1.1, 1.35, 0.35, 10, 0, 0.18, 0),
            kit.HoloMaterial({ base: 0x7fd1a8, accent: kit.PALETTE.mint, iridescence: 0.22 }), MID_COUNT);
        } else if (toLower.includes('kyoto')) {
          // Vermilion torii arches + swaying bamboo clusters gliding past!
          const tGeo = kit.mergeGeos([
            kit.cylGeo(0.055, 0.065, 1.28, 6, -0.45, 0.64, 0),
            kit.cylGeo(0.055, 0.065, 1.28, 6, 0.45, 0.64, 0),
            kit.boxGeo(1.28, 0.1, 0.1, 0, 1.3, 0),
            kit.boxGeo(1.06, 0.06, 0.07, 0, 1.06, 0),
          ]);
          midInst = new THREE.InstancedMesh(tGeo, kit.HoloMaterial({ base: 0xe44432, accent: kit.PALETTE.sakura, iridescence: 0.56, inkRim: 0.6 }), MID_COUNT);
          midSubInst = new THREE.InstancedMesh(kit.cylGeo(0.05, 0.06, 1.85, 6, 0, 0.92, 0),
            kit.HoloMaterial({ base: 0x62c49f, accent: kit.PALETTE.mint, iridescence: 0.42 }), MID_COUNT);
        } else if (toLower.includes('himeji') || toLower.includes('kobe')) {
          // Seto Inland Sea turquoise waves + fluttering koinobori pennants
          midInst = new THREE.InstancedMesh(kit.cylGeo(1.2, 1.45, 0.26, 10, 0, 0.13, 0),
            kit.HoloMaterial({ base: 0x6ba2e2, accent: kit.PALETTE.mint, iridescence: 0.72, glow: 0.15 }), MID_COUNT);
          midSubInst = new THREE.InstancedMesh(kit.coneGeo(0.22, 0.95, 6, 0, 0, 0, 0, 0, -Math.PI / 2),
            kit.HoloMaterial({ base: 0xff7b9c, accent: kit.PALETTE.lilac, iridescence: 0.72 }), MID_COUNT);
        } else {
          // Tokyo <-> Osaka: rows of lush sculpted green Shizuoka tea-field terraces & sunlit rice paddies + shimmering bay strip!
          const teaGeo = kit.mergeGeos([
            kit.cylGeo(0.95, 1.35, 0.56, 10, 0, 0.28, 0),
            kit.cylGeo(0.62, 0.92, 0.34, 10, 0.18, 0.64, -0.15),
          ]);
          midInst = new THREE.InstancedMesh(teaGeo,
            kit.HoloMaterial({ base: isKyotoToTokyo ? 0x5c9b82 : 0x68c696, accent: kit.PALETTE.mint, iridescence: 0.3, inkRim: 0.42 }), MID_COUNT);
          midSubInst = new THREE.InstancedMesh(kit.boxGeo(1.85, 0.12, 1.15, 0, 0.06, 0),
            kit.HoloMaterial({ base: isKyotoToTokyo ? 0xd9a77e : 0x99d9b2, accent: kit.PALETTE.peach, iridescence: 0.36 }), MID_COUNT);
        }
        threeScene.add(midInst, midSubInst);

        // ── Act 2 Parallax Layer 3 (NEAR, fast whipping catenary poles + holographic speed-line streaks!)
        const POLE_COUNT = 10;
        const poleGeo = kit.mergeGeos([
          kit.cylGeo(0.036, 0.045, 2.35, 6, 0, 1.18, 0),
          kit.boxGeo(0.05, 0.05, 1.15, 0, 2.15, 0.52),
        ]);
        const poleInst = new THREE.InstancedMesh(poleGeo, inkMat, POLE_COUNT);
        threeScene.add(poleInst);

        const STREAK_COUNT = 14;
        const streakInst = new THREE.InstancedMesh(
          kit.boxGeo(1.45, 0.026, 0.026),
          kit.GlowMaterial({ color: kit.PALETTE.mint, opacity: 0.85 }),
          STREAK_COUNT,
        );
        threeScene.add(streakInst);

        // ── Act 3: Larger, closer, well-lit Destination Diorama (hidden until Act 3!)
        const destGroup = makeCityProp(THREE, kit, to);
        const destDisc = kit.makeBaseDisc(3.6, toLower.includes('osaka') ? kit.PALETTE.osaka : toLower.includes('kyoto') ? kit.PALETTE.kyoto : kit.PALETTE.tokyo);
        destGroup.add(destDisc.group);
        destGroup.scale.setScalar(1.18);
        destGroup.position.set(0, -4.5, -0.2);
        destGroup.visible = false;
        threeScene.add(destGroup);

        // Sculpted N700 Shinkansen framed cleanly in upper-middle with BOTH smiling faces in the window!
        const sharedU = { uTime: skyU.uTime, uTheme: { value: isDark ? 1 : 0 }, uLightDir: { value: new THREE.Vector3(0.72, 0.48, 0.62).normalize() } };
        trainMat = new THREE.ShaderMaterial({ vertexShader: SKIN_VERT, fragmentShader: COUPLE_FRAG, uniforms: { ...sharedU, uOutline: { value: 0 } } });
        outlineMat = new THREE.ShaderMaterial({
          vertexShader: SKIN_VERT,
          fragmentShader: OUTLINE_FRAG,
          side: THREE.BackSide,
          transparent: true,
          depthWrite: false,
          uniforms: { ...sharedU, uOutline: { value: 0.008 } },
        });
        trainGeoPair = buildVehicleGeos(THREE, 'shinkansen');
        const train = new THREE.Group();
        train.add(new THREE.Mesh(trainGeoPair.body, trainMat), new THREE.Mesh(trainGeoPair.outline, outlineMat));
        train.rotation.y = Math.PI / 2;
        train.scale.setScalar(1.08);
        train.position.set(-0.35, railY + 0.02, 0.12);
        threeScene.add(train);

        // Arriving Couple (pops out joyfully onto the lit destination diorama!)
        couple = createCouple(THREE, kit, { theme: isDark ? 'dark' : 'light', scale: 1.06 });
        couple.group.position.set(-0.15, 0.22, 0.85);
        couple.group.visible = false;
        threeScene.add(couple.group);

        const cityGesture = toLower.includes('osaka') ? 'cheer'
          : (toLower.includes('kyoto') || toLower.includes('nara')) ? 'bow'
          : (toLower.includes('himeji') || toLower.includes('kobe')) ? 'point'
          : 'photo';

        let popped = false;
        size();

        const renderAt = (sec, dt) => {
          skyU.uTime.value = sec;
          kit.setTime(sec);

          // Act 1 (0..1.4s): Departure city pulls cleanly back & left into the distance behind the train
          const uDep = Math.min(1, sec / 1.45);
          const depEase = uDep * uDep;
          depGroup.visible = uDep < 0.96;
          if (depGroup.visible) {
            depGroup.scale.setScalar(Math.max(0.02, 0.75 * (1 - depEase)));
            depGroup.position.set(-1.1 - depEase * 6.5, railY + 0.02, -1.8 - depEase * 6.0);
          }

          // Act 2 (0..4.5s): 3-Layer continuous parallax scrolling right -> left!
          const rideVisible = sec < 4.75;
          const rideFade = sec > 4.0 ? Math.max(0, 1 - (sec - 4.0) / 0.75) : 1;
          farGroup.visible = rideVisible;
          midInst.visible = rideVisible;
          midSubInst.visible = rideVisible;
          poleInst.visible = rideVisible;
          streakInst.visible = rideVisible;
          viaduct.visible = rideVisible;
          railStrip.visible = rideVisible;

          if (rideVisible) {
            // Far layer: majestic Fuji / hills drifting smoothly across the sky right behind the train
            farGroup.position.set(2.4 - sec * 1.15, (1 - rideFade) * -1.8, 0);

            // Mid layer: continuous seamless scrolling tea hills / rice paddies / deer / torii
            const span = 22;
            for (let i = 0; i < MID_COUNT; i++) {
              const rawX = ((i * (span / MID_COUNT) - sec * 4.8) % span + span) % span - span * 0.5;
              const zRow = -4.2 - (i % 3) * 1.35;
              dummy.position.set(rawX, railY - 0.15 - (1 - rideFade) * 1.6, zRow);
              dummy.rotation.set(0, (i % 2 === 0 ? 0.35 : -0.35) + (toLower.includes('nara') ? Math.PI * 0.4 : 0), 0);
              dummy.scale.setScalar((0.82 + (i % 3) * 0.16) * rideFade);
              dummy.updateMatrix();
              midInst.setMatrixAt(i, dummy.matrix);

              const rawX2 = (((i + 0.5) * (span / MID_COUNT) - sec * 3.6) % span + span) % span - span * 0.5;
              const subY = (toLower.includes('himeji') || toLower.includes('kobe')) ? railY + 1.3 + (i % 2) * 0.4 : railY - 0.18;
              dummy.position.set(rawX2, subY - (1 - rideFade) * 1.6, -3.1 - (i % 2) * 1.2);
              dummy.rotation.set(0, 0, 0);
              dummy.scale.setScalar(rideFade);
              dummy.updateMatrix();
              midSubInst.setMatrixAt(i, dummy.matrix);
            }
            midInst.instanceMatrix.needsUpdate = true;
            midSubInst.instanceMatrix.needsUpdate = true;

            // Near layer: catenary poles whipping briskly past behind the rail
            const pSpan = 26;
            for (let i = 0; i < POLE_COUNT; i++) {
              const px = ((i * (pSpan / POLE_COUNT) - sec * 12.2) % pSpan + pSpan) % pSpan - pSpan * 0.5;
              dummy.position.set(px, railY - 0.05 - (1 - rideFade) * 2.0, -0.78);
              dummy.rotation.set(0, 0, 0);
              dummy.scale.setScalar(rideFade);
              dummy.updateMatrix();
              poleInst.setMatrixAt(i, dummy.matrix);
            }
            poleInst.instanceMatrix.needsUpdate = true;

            // Near layer: crisp holographic speed-line streaks
            const sSpan = 20;
            for (let i = 0; i < STREAK_COUNT; i++) {
              const sx = ((i * 2.7 - sec * 17.5) % sSpan + sSpan) % sSpan - sSpan * 0.5;
              dummy.position.set(sx, railY + 0.25 + ((i * 37) % 100) / 100 * 2.1, -1.6 + (i % 3) * 1.0);
              dummy.rotation.set(0, 0, 0);
              dummy.scale.set((0.7 + (i % 3) * 0.45) * rideFade, 1, 1);
              dummy.updateMatrix();
              streakInst.setMatrixAt(i, dummy.matrix);
            }
            streakInst.instanceMatrix.needsUpdate = true;

            viaduct.position.y = -(1 - rideFade) * 2.2;
            railStrip.position.y = -(1 - rideFade) * 2.2;
          }

          // N700 train stays framed in upper-middle with gentle rail sway, then zips off right at 4.15s
          if (sec < 4.75) {
            train.visible = true;
            const exitU = Math.max(0, (sec - 4.05) / 0.65);
            train.position.x = -0.25 + Math.sin(sec * 1.5) * 0.18 + exitU * exitU * 11.5;
            train.position.y = railY + 0.02 + Math.sin(sec * 13) * 0.026;
            train.rotation.z = Math.sin(sec * 6.5) * 0.028;
          } else {
            train.visible = false;
          }

          // Act 3 (4.0..6.8s): Larger, closer, well-lit destination diorama rises cleanly & couple pops out!
          destGroup.visible = sec >= 3.95;
          const uArr = Math.max(0, Math.min(1, (sec - 3.95) / 0.95));
          const easeArr = 1 - Math.pow(1 - uArr, 3);
          destGroup.position.y = -3.8 * (1 - easeArr) + 0.22 * easeArr;

          if (sec >= 4.45) {
            couple.group.visible = true;
            if (!popped) {
              popped = true;
              couple.setGesture(cityGesture);
            }
            const popU = Math.min(1, (sec - 4.45) / 0.34);
            const popSc = 0.68 + popU * 0.32 * (1 + Math.sin(popU * Math.PI) * 0.16);
            couple.group.scale.setScalar(1.06 * popSc);
            couple.update(sec, dt);
            if (destGroup.userData.bowDeer) {
              const bd = Math.min(1, (sec - 4.7) / 1.35);
              destGroup.userData.bowDeer.rotation.x = bd > 0 ? Math.sin(bd * Math.PI) * 0.88 : 0;
            }
          }

          // Responsive portrait framing: upper ~62% lively travel/arrival, bottom ~38% calm mist for B's copy!
          size();
          const pBoost = camera.aspect < 0.9 ? Math.min(1.58, 1.02 / Math.max(0.55, camera.aspect)) : 1.0;
          const arriveDolly = Math.max(0, Math.min(1, (sec - 4.1) / 1.4));
          const camZ = (7.4 - arriveDolly * 0.85) * pBoost;
          const camY = 2.15 + arriveDolly * 0.2;
          camera.position.set(Math.sin(sec * 0.35) * 0.25, camY, camZ);
          camera.lookAt(0, 0.05, -0.5);

          renderer.render(threeScene, camera);
          root.classList.add('c3d-cine-ready');
        };

        if (reduced) {
          renderAt(5.5, 0.016);
          resolve({ destroy: cleanup });
          return;
        }

        let t = 0, last = performance.now();
        const tick = (now) => {
          rafId = 0;
          if (destroyed) return;
          const dt = Math.min(0.05, Math.max(0.008, (now - last) / 1000));
          last = now;
          t += dt;
          renderAt(t, dt);
          if (t < 6.8) {
            rafId = requestAnimationFrame(tick);
          } else if (standalone) {
            cleanup();
          } else {
            resolve({ destroy: cleanup });
          }
        };
        renderAt(0, 0.016);
        rafId = requestAnimationFrame(tick);
        timer = setTimeout(() => { if (standalone) cleanup(); else resolve({ destroy: cleanup }); }, 7500);
      } catch {
        cleanup();
      }
    })();
  });

  promise.destroy = cleanup;
  promise.skip = cleanup;
  return promise;
}

export { playInterlude3D as playInterlude };

