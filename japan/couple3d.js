// japan/couple3d.js — Holographic ukiyo-e 3D couple (Mykola & Киця):
// Articulated 6-bone SkinnedMesh figurines (≤6 draws, ≤4k tris), hand-in-hand walk cycle,
// 10 expressive gestures, mini travel vehicles (train/shinkansen/taxi/boat), & character-select turntable.

import { springStep } from '../scene-motion.js';
import { coupleSvg, attachHolo } from './art.js';
import { supports3D, createKit, getSharedRendererForSelect, loadThreeLibs } from './city3d.js';

export const COUPLE_PALETTE = Object.freeze({
  skin: 0xf4dcc8,
  blush: 0xeea4a4,
  manTop: 0x4a5370,
  manLapel: 0x38405c,
  manLegs: 0x2f3650,
  hairM: 0x8a6744,
  eyeM: 0x4d6a48,
  dress: 0xd8a7a7,
  dressDark: 0xc18d8f,
  hairW: 0x2b1f1d,
  eyeW: 0x5c3c28,
  belt: 0xd59a17,
  collar: 0xfafbff,
  scarf: 0xe9dcc8,
  shoeM: 0x262a3a,
  shoeW: 0x7a4b55,
  lipW: 0xc9646f,
  lipM: 0x9a6358,
  white: 0xffffff,
  ink: 0x1d2a4d,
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

vec3 holoHue(float p) {
  vec3 s = vec3(1.00, 0.561, 0.694);
  vec3 l = vec3(0.725, 0.651, 1.00);
  vec3 m = vec3(0.624, 0.953, 0.878);
  vec3 pe = vec3(1.00, 0.824, 0.561);
  float f = fract(p) * 4.0;
  if (f < 1.0) return mix(s, l, f);
  if (f < 2.0) return mix(l, m, f - 1.0);
  if (f < 3.0) return mix(m, pe, f - 2.0);
  return mix(pe, s, f - 3.0);
}

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(vViewDir);
  vec3 L = normalize(uLightDir);
  float ndl = dot(N, L) * 0.5 + 0.5;
  float cel = smoothstep(0.18, 0.28, ndl) * 0.28 + smoothstep(0.58, 0.68, ndl) * 0.24 + 0.52;
  float ndv = clamp(dot(N, V), 0.0, 1.0);
  float fresnel = pow(1.0 - ndv, 2.2);

  vec3 irid = holoHue(ndv * 0.8 + vWorldPos.y * 0.35 + uTime * 0.14);
  vec3 col = vColor * cel * mix(1.0, 0.9, uTheme);
  // Soft holographic rim glow so figurines pop at 140px band height
  col += irid * fresnel * (0.28 + uTheme * 0.24);
  // Crisp woodblock ink inner contour
  vec3 inkCol = mix(vec3(0.114, 0.165, 0.302), vec3(0.84, 0.89, 1.0), uTheme);
  float rim = smoothstep(0.76, 0.93, 1.0 - ndv);
  col = mix(col, inkCol, rim * 0.38);
  col = clamp(col, 0.0, 1.0);
  gl_FragColor = vec4(col, 1.0);
}
`;

const OUTLINE_FRAG = /* glsl */ `
uniform float uTheme;
void main() {
  vec3 ink = mix(vec3(0.114, 0.165, 0.302), vec3(0.78, 0.85, 1.0), uTheme * 0.85);
  gl_FragColor = vec4(ink, 1.0);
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
  float d = length(vUv - vec2(0.5)) * 2.0;
  float a = smoothstep(1.0, 0.1, d) * mix(0.24, 0.38, uTheme);
  vec3 c = mix(vec3(0.114, 0.165, 0.302), vec3(0.03, 0.05, 0.12), uTheme);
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

// Build one adorable chibi figurine (1 SkinnedMesh + 1 Outline SkinnedMesh = 2 draw calls!)
function buildChibiFigurine(THREE, isWoman, bodyMat, outlineMat, { highRes = false } = {}) {
  const P = COUPLE_PALETTE;
  const parts = [];
  const add = (raw, hex, bone, opts) => parts.push(makeRiggedPart(THREE, raw, hex, bone, opts));

  // Chibi proportions: big cute expressive head, compact warm torso, bouncy limbs
  const hipY = isWoman ? 0.52 : 0.55;
  const shY = isWoman ? 1.08 : 1.12;
  const shX = isWoman ? 0.28 : 0.34;
  const headY = isWoman ? 1.44 : 1.48;
  const hr = isWoman ? 0.36 : 0.38;
  const segH = highRes ? 18 : 10;
  const segV = highRes ? 14 : 8;
  const segCyl = highRes ? 16 : 10;

  // Bone hierarchy (0=body, 1=head, 2=armL, 3=armR, 4=legL, 5=legR)
  const bBody = new THREE.Bone(); bBody.position.set(0, hipY, 0);
  const bHead = new THREE.Bone(); bHead.position.set(0, headY - hipY, 0); bBody.add(bHead);
  const bArmL = new THREE.Bone(); bArmL.position.set(-shX, shY - hipY, 0); bBody.add(bArmL);
  const bArmR = new THREE.Bone(); bArmR.position.set(shX, shY - hipY, 0); bBody.add(bArmR);
  const bLegL = new THREE.Bone(); bLegL.position.set(isWoman ? -0.11 : -0.13, 0, 0); bBody.add(bLegL);
  const bLegR = new THREE.Bone(); bLegR.position.set(isWoman ? 0.11 : 0.13, 0, 0); bBody.add(bLegR);
  const bones = [bBody, bHead, bArmL, bArmR, bLegL, bLegR];

  // ── Torso & Outfit (Bone 0) ──
  if (isWoman) {
    // Киця: rose dress + flared skirt + gold belt + crisp white collar
    add(new THREE.CylinderGeometry(0.18, 0.25, 0.44, segCyl), P.dress, 0, { y: hipY + 0.34, sz: 0.86 });
    add(new THREE.CylinderGeometry(0.24, 0.45, 0.41, segCyl), P.dress, 0, { y: hipY + 0.04, sz: 0.9 });
    add(new THREE.TorusGeometry(0.22, 0.032, 6, segCyl), P.belt, 0, { y: hipY + 0.22, rx: Math.PI / 2, sz: 0.88, outline: false });
    add(new THREE.TorusGeometry(0.15, 0.035, 6, segCyl), P.collar, 0, { y: hipY + 0.56, rx: Math.PI / 2, outline: false });
  } else {
    // Mykola: slate-blue jacket + dark trousers waist + cream scarf
    add(new THREE.CylinderGeometry(0.24, 0.27, 0.52, segCyl), P.manTop, 0, { y: hipY + 0.32, sz: 0.82 });
    add(new THREE.CylinderGeometry(0.27, 0.26, 0.14, segCyl), P.manLegs, 0, { y: hipY + 0.06, sz: 0.82 });
    add(new THREE.TorusGeometry(0.19, 0.052, 6, segCyl), P.scarf, 0, { y: hipY + 0.56, rx: Math.PI / 2, outline: false });
    add(new THREE.BoxGeometry(0.08, 0.22, 0.05), P.scarf, 0, { x: 0.12, y: hipY + 0.42, z: 0.22, rx: 0.22, outline: false });
  }

  // ── Head, Hair & Crisp Expressive Chibi Face (Bone 1) ──
  add(new THREE.SphereGeometry(hr, segH, segV), P.skin, 1, { y: headY, sx: 1.04, sy: 0.98, sz: 0.96 });
  const eyeCol = isWoman ? P.eyeW : P.eyeM;
  const eyeSeg = highRes ? 10 : 6;
  for (const s of [-1, 1]) {
    // Crisp eyes with bright white catchlight + warm rosy blush
    add(new THREE.SphereGeometry(0.062, eyeSeg, highRes ? 8 : 5), eyeCol, 1, { x: s * 0.13, y: headY + 0.015, z: hr * 0.88, sy: 1.12, sz: 0.46, outline: false });
    add(new THREE.SphereGeometry(0.024, highRes ? 8 : 4, 4), P.white, 1, { x: s * 0.112, y: headY + 0.04, z: hr * 0.96, outline: false });
    add(new THREE.SphereGeometry(0.058, highRes ? 10 : 5, 4), P.blush, 1, { x: s * 0.205, y: headY - 0.068, z: hr * 0.84, sy: 0.55, sz: 0.32, outline: false });
    if (highRes) {
      // Soft eyebrows on select turntable
      add(new THREE.BoxGeometry(0.09, 0.018, 0.016), isWoman ? P.hairW : 0x6a4c30, 1, { x: s * 0.13, y: headY + 0.12, z: hr * 0.91, rz: s * (isWoman ? -0.12 : 0.08), outline: false });
    }
  }
  // Curved warm smile (highRes uses torus arc; compact uses crisp curved segments)
  if (highRes) {
    add(new THREE.TorusGeometry(0.052, 0.015, 6, 12, Math.PI), isWoman ? P.lipW : P.lipM, 1, { y: headY - 0.095, z: hr * 0.94, rz: Math.PI, outline: false });
  } else {
    add(new THREE.BoxGeometry(0.098, 0.024, 0.02), isWoman ? P.lipW : P.lipM, 1, { y: headY - 0.115, z: hr * 0.93, outline: false });
  }

  if (isWoman) {
    // Киця: dark espresso hair dome + sweeping side fringe + long flowing back hair + shoulder locks
    add(new THREE.SphereGeometry(hr * 1.08, segH, highRes ? 10 : 7, 0, Math.PI * 2, 0, 1.72), P.hairW, 1, { y: headY + 0.04, z: -0.04 });
    add(new THREE.BoxGeometry(0.48, 0.56, 0.18), P.hairW, 1, { y: headY - 0.34, z: -0.24 });
    add(new THREE.CylinderGeometry(0.068, 0.056, 0.45, highRes ? 10 : 6), P.hairW, 1, { x: -hr * 0.88, y: headY - 0.24, z: 0.08, rz: -0.1, outline: false });
    add(new THREE.CylinderGeometry(0.068, 0.056, 0.45, highRes ? 10 : 6), P.hairW, 1, { x: hr * 0.88, y: headY - 0.24, z: 0.08, rz: 0.1, outline: false });
  } else {
    // Mykola: warm brown hair cap + charming swept quiff
    add(new THREE.SphereGeometry(hr * 1.06, segH, highRes ? 10 : 7, 0, Math.PI * 2, 0, 1.38), P.hairM, 1, { y: headY + 0.05, z: -0.04 });
    add(new THREE.BoxGeometry(0.28, 0.14, 0.18), P.hairM, 1, { x: 0.06, y: headY + hr * 0.88, z: 0.18, rx: -0.35, rz: -0.24 });
  }

  // ── Arms (Bone 2 = armL, Bone 3 = armR) ──
  const armCol = isWoman ? P.dress : P.manTop;
  const armR = isWoman ? 0.072 : 0.084;
  const armLen = isWoman ? 0.36 : 0.4;
  const limbSeg = highRes ? 10 : 7;
  for (const [bId, sx] of [[2, -shX], [3, shX]]) {
    add(new THREE.CylinderGeometry(armR * 0.95, armR * 0.85, armLen, limbSeg), armCol, bId, { x: sx, y: shY - armLen * 0.52, z: 0 });
    add(new THREE.SphereGeometry(armR * 0.95, limbSeg, highRes ? 8 : 6), P.skin, bId, { x: sx, y: shY - armLen - 0.03, z: 0, outline: false });
  }

  // ── Legs & Shoes (Bone 4 = legL, Bone 5 = legR) ──
  const legCol = isWoman ? P.skin : P.manLegs;
  const shoeCol = isWoman ? P.shoeW : P.shoeM;
  const legR = isWoman ? 0.07 : 0.095;
  const legLen = hipY - 0.1;
  for (const [bId, lx] of [[4, isWoman ? -0.11 : -0.13], [5, isWoman ? 0.11 : 0.13]]) {
    add(new THREE.CylinderGeometry(legR, legR * 0.88, legLen, limbSeg), legCol, bId, { x: lx, y: hipY - legLen * 0.5, z: 0 });
    add(new THREE.BoxGeometry(legR * 2.1, 0.11, legR * 2.9), shoeCol, bId, { x: lx, y: 0.055, z: 0.04 });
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

// ── Sculpted Collectible Mini Travel Vehicles (1 holo mesh + 1 BackSide ink outline = 2 draws while riding!)
function buildVehicleGeos(THREE, mode) {
  const P = COUPLE_PALETTE;
  const parts = [];
  const add = (raw, hex, opts = {}) => parts.push(makeRiggedPart(THREE, raw, hex, 0, opts));

  // Side-by-side smiling faces of Mykola & Киця framed clearly inside the vehicle window
  const addWindowCouple = (y, zCenter, sideX = 0.0, sideFacing = false) => {
    const dx = sideFacing ? 0 : 0.16;
    const dz = sideFacing ? 0.17 : 0;
    const xA = sideX - dx, zA = zCenter + dz;
    const xB = sideX + dx, zB = zCenter - dz;
    // Mykola (warm brown quiff + cute eyes)
    add(new THREE.SphereGeometry(0.145, 8, 6), P.skin, { x: xA, y, z: zA, outline: false });
    add(new THREE.SphereGeometry(0.155, 8, 6, 0, Math.PI * 2, 0, 1.35), P.hairM, { x: xA, y: y + 0.035, z: zA, outline: false });
    add(new THREE.BoxGeometry(0.1, 0.055, 0.08), P.hairM, { x: xA + 0.02, y: y + 0.14, z: zA + 0.04, outline: false });
    // Киця (dark hair + side locks + rosy cheeks)
    add(new THREE.SphereGeometry(0.14, 8, 6), P.skin, { x: xB, y, z: zB, outline: false });
    add(new THREE.SphereGeometry(0.155, 8, 6, 0, Math.PI * 2, 0, 1.72), P.hairW, { x: xB, y: y + 0.035, z: zB, outline: false });
    add(new THREE.BoxGeometry(0.18, 0.16, 0.1), P.hairW, { x: xB, y: y - 0.1, z: zB - (sideFacing ? 0 : 0.08), outline: false });
  };

  if (mode === 'shinkansen') {
    // Signature Shinkansen N700: long white fuselage + extruded aerodynamic duck-bill nose + double #0072bc stripes
    const s = new THREE.Shape();
    s.moveTo(-1.15, 0.1);
    s.lineTo(1.22, 0.1);
    // Signature N700 duck-bill nose sweep (low protruding snout -> concave bridge -> swept forehead -> roof!)
    s.quadraticCurveTo(1.52, 0.12, 1.56, 0.22);
    s.quadraticCurveTo(1.52, 0.34, 1.24, 0.42);
    s.quadraticCurveTo(0.95, 0.56, 0.62, 0.74);
    s.lineTo(-1.05, 0.74);
    s.quadraticCurveTo(-1.18, 0.74, -1.18, 0.58);
    s.lineTo(-1.18, 0.14);
    s.closePath();

    const bodyGeo = new THREE.ExtrudeGeometry(s, {
      depth: 0.64,
      bevelEnabled: true,
      bevelThickness: 0.09,
      bevelSize: 0.07,
      bevelSegments: 2,
      curveSegments: 8,
    });
    // Extrude is in XY (+X nose, +Y up, Z width) -> rotate so +Z is forward nose!
    bodyGeo.translate(0, 0, -0.32);
    bodyGeo.rotateY(-Math.PI / 2);
    add(bodyGeo, 0xf9fafc);

    // Tapered nose cone cap for extra duck-bill sleekness
    add(new THREE.CylinderGeometry(0.06, 0.24, 0.54, 8), 0xf9fafc, { y: 0.24, z: 1.38, rx: Math.PI / 2, sx: 1.35, sy: 0.72 });

    // Dark underbody bogie skirt & wheels
    add(new THREE.BoxGeometry(0.68, 0.12, 2.25), 0x2a334d, { y: 0.08, z: -0.05 });

    // Double Shinkansen #0072bc blue stripes wrapping both sides + nose tip
    add(new THREE.BoxGeometry(0.84, 0.095, 2.38), 0x0072bc, { y: 0.27, z: 0.08, outline: false });
    add(new THREE.BoxGeometry(0.83, 0.036, 2.15), 0x0072bc, { y: 0.41, z: -0.02, outline: false });
    add(new THREE.BoxGeometry(0.56, 0.07, 0.52), 0x0072bc, { y: 0.24, z: 1.28, outline: false });

    // Wrap-around dark indigo cockpit windshield + twin warm headlights
    add(new THREE.BoxGeometry(0.56, 0.14, 0.36), 0x1d2a4d, { y: 0.58, z: 0.78, rx: 0.48, outline: false });
    add(new THREE.BoxGeometry(0.11, 0.06, 0.08), 0xffd28f, { x: -0.22, y: 0.29, z: 1.48, outline: false });
    add(new THREE.BoxGeometry(0.11, 0.06, 0.08), 0xffd28f, { x: 0.22, y: 0.29, z: 1.48, outline: false });

    // Row of passenger windows along both sides (hero open bay in the middle framing both heads!)
    for (const wz of [-0.88, -0.5, 0.34]) {
      add(new THREE.BoxGeometry(0.84, 0.17, 0.24), 0x1d2a4d, { y: 0.55, z: wz, outline: false });
    }
    // Wide panoramic hero window on BOTH sides with warm interior glow + Mykola & Киця visible right in the window!
    add(new THREE.BoxGeometry(0.85, 0.24, 0.46), 0x263560, { y: 0.56, z: -0.08, outline: false });
    addWindowCouple(0.55, -0.08, 0.36, true);
    addWindowCouple(0.55, -0.08, -0.36, true);
  } else if (mode === 'taxi') {
    // Classic Japanese Crown Comfort Taxi: boxy 3-box two-tone sedan (Prussian ink + warm cream + glowing roof TAXI lamp)
    const s = new THREE.Shape();
    s.moveTo(-0.92, 0.16);
    s.lineTo(0.96, 0.16);
    s.lineTo(0.96, 0.44);
    s.lineTo(0.46, 0.48); // hood
    s.lineTo(0.28, 0.84); // front windshield
    s.lineTo(-0.46, 0.84); // boxy flat sedan roof
    s.lineTo(-0.62, 0.48); // rear window
    s.lineTo(-0.92, 0.46); // trunk deck
    s.closePath();

    const lowerGeo = new THREE.BoxGeometry(0.96, 0.32, 1.88);
    add(lowerGeo, 0x1d2a4d, { y: 0.32 });
    // Two-tone warm cream upper roof & pillars + mint waist pinstripe
    add(new THREE.BoxGeometry(0.98, 0.06, 1.9), 0x9ff3e0, { y: 0.44, outline: false });
    add(new THREE.BoxGeometry(0.86, 0.08, 0.86), 0xf8f5ec, { y: 0.86, z: -0.08 });
    for (const [px, pz] of [[-0.4, 0.32], [0.4, 0.32], [-0.4, -0.48], [0.4, -0.48]]) {
      add(new THREE.BoxGeometry(0.065, 0.38, 0.065), 0xf8f5ec, { x: px, y: 0.66, z: pz, outline: false });
    }
    // Glowing Japanese roof "TAXI" lantern (amber/sakura crown lamp!)
    add(new THREE.BoxGeometry(0.32, 0.13, 0.16), 0xff8fb1, { y: 0.96, z: -0.04 });
    add(new THREE.BoxGeometry(0.22, 0.06, 0.18), 0xffd28f, { y: 0.96, z: -0.04, outline: false });
    // Chrome grille, twin round headlights, red taillights & 4 wheels with silver hubcaps
    add(new THREE.BoxGeometry(0.42, 0.13, 0.06), 0xdbe6ff, { y: 0.3, z: 0.94, outline: false });
    for (const sx of [-0.34, 0.34]) {
      add(new THREE.CylinderGeometry(0.065, 0.065, 0.05, 8), 0xffd28f, { x: sx, y: 0.33, z: 0.95, rx: Math.PI / 2, outline: false });
      add(new THREE.BoxGeometry(0.14, 0.08, 0.05), 0xe8442e, { x: sx, y: 0.33, z: -0.95, outline: false });
    }
    for (const [wx, wz] of [[-0.48, 0.56], [0.48, 0.56], [-0.48, -0.56], [0.48, -0.56]]) {
      add(new THREE.CylinderGeometry(0.17, 0.17, 0.11, 10), 0x1b1f2e, { x: wx, y: 0.17, z: wz, rz: Math.PI / 2 });
      add(new THREE.CylinderGeometry(0.085, 0.085, 0.12, 8), 0xdbe6ff, { x: wx, y: 0.17, z: wz, rz: Math.PI / 2, outline: false });
    }
    // Mykola & Киця smiling clearly in the open cabin!
    addWindowCouple(0.64, -0.1, 0, false);
  } else if (mode === 'boat') {
    // Ukiyo-e Sightseeing Boat: sculpted pointed wooden hull + mint gunwale + curved canopy + bow/stern lanterns
    const hull = new THREE.Shape();
    hull.moveTo(0, 1.12);
    hull.quadraticCurveTo(0.48, 0.65, 0.46, -0.88);
    hull.lineTo(-0.46, -0.88);
    hull.quadraticCurveTo(-0.48, 0.65, 0, 1.12);
    const hullGeo = new THREE.ExtrudeGeometry(hull, { depth: 0.28, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 2 });
    hullGeo.rotateX(Math.PI / 2);
    hullGeo.translate(0, 0.32, 0);
    add(hullGeo, 0x8e5d4c);

    // Mint holo gunwale stripe + pale wood deck bench
    add(new THREE.BoxGeometry(0.96, 0.055, 1.48), 0x9ff3e0, { y: 0.33, z: -0.1, outline: false });
    add(new THREE.BoxGeometry(0.72, 0.06, 0.34), 0xe9dcc8, { y: 0.38, z: -0.08, outline: false });
    // 4 slender timber canopy posts + curved cream/sakura sightseeing canopy roof
    for (const [px, pz] of [[-0.36, 0.36], [0.36, 0.36], [-0.36, -0.56], [0.36, -0.56]]) {
      add(new THREE.CylinderGeometry(0.028, 0.032, 0.56, 6), 0x5c3c28, { x: px, y: 0.62, z: pz, outline: false });
    }
    add(new THREE.CylinderGeometry(0.48, 0.48, 1.08, 10, 1, false, -Math.PI * 0.38, Math.PI * 0.76), 0xf8f5ec, { y: 0.58, z: -0.1, rx: Math.PI / 2 });
    add(new THREE.BoxGeometry(0.86, 0.06, 1.1), 0xff8fb1, { y: 0.88, z: -0.1, outline: false });
    // Warm glowing paper bow lantern
    add(new THREE.SphereGeometry(0.095, 8, 6), 0xffd28f, { y: 0.54, z: 0.92, outline: false });
    addWindowCouple(0.58, -0.06, 0, false);
  } else {
    // Yamanote Commuter Car ('train'): rounded-end silver body + bright #80c342 green stripe + AC roof pods + window row
    const car = new THREE.Shape();
    const w = 1.06, h = 0.72, r = 0.14;
    car.moveTo(-w + r, 0.12);
    car.lineTo(w - r, 0.12);
    car.quadraticCurveTo(w, 0.12, w, 0.12 + r);
    car.lineTo(w, h - r);
    car.quadraticCurveTo(w, h, w - r, h);
    car.lineTo(-w + r, h);
    car.quadraticCurveTo(-w, h, -w, h - r);
    car.lineTo(-w, 0.12 + r);
    car.quadraticCurveTo(-w, 0.12, -w + r, 0.12);
    const carGeo = new THREE.ExtrudeGeometry(car, { depth: 0.68, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.06, bevelSegments: 2 });
    carGeo.translate(0, 0, -0.34);
    carGeo.rotateY(-Math.PI / 2);
    add(carGeo, 0xe2e8f0);

    // Dark underframe bogies + roof AC pods
    add(new THREE.BoxGeometry(0.7, 0.11, 1.96), 0x2a334d, { y: 0.08 });
    add(new THREE.BoxGeometry(0.42, 0.09, 0.55), 0xcbd5e1, { y: 0.82, z: -0.42 });
    add(new THREE.BoxGeometry(0.42, 0.09, 0.55), 0xcbd5e1, { y: 0.82, z: 0.42 });

    // Signature Yamanote #80c342 green belt wrapping sides & rounded ends
    add(new THREE.BoxGeometry(0.84, 0.12, 2.26), 0x80c342, { y: 0.3, outline: false });
    add(new THREE.BoxGeometry(0.83, 0.04, 2.18), 0x80c342, { y: 0.72, outline: false });

    // Front driver cab window & twin headlights
    add(new THREE.BoxGeometry(0.56, 0.2, 0.08), 0x1d2a4d, { y: 0.54, z: 1.11, outline: false });
    add(new THREE.BoxGeometry(0.11, 0.06, 0.08), 0xffd28f, { x: -0.22, y: 0.3, z: 1.12, outline: false });
    add(new THREE.BoxGeometry(0.11, 0.06, 0.08), 0xffd28f, { x: 0.22, y: 0.3, z: 1.12, outline: false });

    // Commuter side windows + doors + central hero window with Mykola & Киця smiling out!
    for (const wz of [-0.72, 0.72]) {
      add(new THREE.BoxGeometry(0.84, 0.22, 0.32), 0x1d2a4d, { y: 0.53, z: wz, outline: false });
    }
    add(new THREE.BoxGeometry(0.85, 0.26, 0.52), 0x263560, { y: 0.54, z: 0.0, outline: false });
    addWindowCouple(0.54, 0.0, 0.37, true);
    addWindowCouple(0.54, 0.0, -0.37, true);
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
    uLightDir: { value: new THREE.Vector3(0.55, 0.85, 0.65).normalize() },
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
    uniforms: { ...sharedU, uOutline: { value: 0.026 } },
  });

  const vehicleMat = new THREE.ShaderMaterial({
    vertexShader: SKIN_VERT,
    fragmentShader: COUPLE_FRAG,
    uniforms: { ...sharedU, uOutline: { value: 0 } },
  });

  // 4 draw calls: Mykola (body + ink outline) + Киця (body + ink outline)
  const figA = buildChibiFigurine(THREE, false, bodyMat, outlineMat); // Mykola (left, -x)
  const figB = buildChibiFigurine(THREE, true, bodyMat, outlineMat);  // Киця (right, +x)
  const figsGroup = new THREE.Group();
  figsGroup.add(figA.root, figB.root);
  group.add(figsGroup);

  // 5th draw call: Instanced emote & hand-hold props (index 0 = hand-hold glow orb, 1..6 = hearts/stars/flash/think dots)
  const EMOTE_COUNT = 7;
  const emoteGeo = new THREE.OctahedronGeometry(0.095, 0);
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

    const wb = walkBlend;
    const stride = Math.sin(walkPhase) * 0.72 * wb;
    const stepBob = Math.abs(Math.sin(walkPhase)) * 0.08 * wb;
    const idleBreath = Math.sin(t * 2.2) * 0.018 * (1 - wb);
    const cheerBounce = target.bounce ? Math.abs(Math.sin(t * 7.5)) * 0.22 : 0;
    const waveWag = target.wave ? Math.sin(t * 9.5) * 0.32 : 0;

    // RPS: 3 rhythmic fist shakes over 1.8s then reveal hold
    let rpsShake = 0;
    if (target.rps) {
      rpsShake = gestureT < 1.8 ? Math.sin(gestureT * Math.PI * 3.33) * 0.45 : -0.25;
    }

    // Position Mykola (-x) & Киця (+x)
    const g = wb > 0.15 ? 0.34 : cur.gap;
    figA.root.position.set(-g, stepBob + cheerBounce, 0);
    figB.root.position.set(g, stepBob + cheerBounce, 0);
    figA.root.rotation.y = cur.faceA * (1 - wb);
    figB.root.rotation.y = cur.faceB * (1 - wb);

    // Body lean + breathing
    figA.bones.body.rotation.x = cur.leanA * (1 - wb) + wb * 0.06;
    figB.bones.body.rotation.x = cur.leanB * (1 - wb) + wb * 0.06;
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
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      canvasWrap.appendChild(renderer.domElement);

      kit = createKit(THREE, BufferGeometryUtils);
      threeScene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(32, 16 / 10, 0.2, 40);
      camera.position.set(0, 1.78, 5.15);
      camera.lookAt(0, 0.94, 0);

      turnGroup = new THREE.Group();
      baseDisc = kit.makeBaseDisc(1.8, kit.PALETTE.sakura);
      turnGroup.add(baseDisc.group);

      sharedU = {
        uTime: { value: 0 },
        uTheme: { value: currentTheme === 'dark' ? 1 : 0 },
        uLightDir: { value: new THREE.Vector3(0.42, 0.86, 0.72).normalize() },
      };
      bodyMat = new THREE.ShaderMaterial({ vertexShader: SKIN_VERT, fragmentShader: COUPLE_FRAG, uniforms: { ...sharedU, uOutline: { value: 0 } } });
      outlineMat = new THREE.ShaderMaterial({ vertexShader: SKIN_VERT, fragmentShader: OUTLINE_FRAG, side: THREE.BackSide, uniforms: { ...sharedU, uOutline: { value: 0.017 } } });

      figA = buildChibiFigurine(THREE, false, bodyMat, outlineMat, { highRes: true });
      figB = buildChibiFigurine(THREE, true, bodyMat, outlineMat, { highRes: true });
      figA.root.position.set(-0.66, 0, 0);
      figB.root.position.set(0.66, 0, 0);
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
      shadowA.position.set(-0.64, 0.012, stepA);
      shadowB.position.set(0.64, 0.012, stepB);
      turnGroup.add(shadowA, shadowB);

      threeScene.add(turnGroup);

      const applyTheme = () => {
        const dark = currentTheme === 'dark';
        threeScene.background = new THREE.Color(dark ? kit.PALETTE.darkBg : kit.PALETTE.paper);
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

      const tick = (now) => {
        rafId = 0;
        if (destroyed) return;
        const dt = Math.min(0.05, Math.max(0.008, (now - last) / 1000));
        last = now;
        simT += reduced ? 0 : dt;
        sharedU.uTime.value = simT;
        kit.setTime(simT);

        // Chosen figurine steps forward & waves; other politely bows; gentle breathing, sway & hair bob
        const goalAngle = currentRole === 'me' ? 0.34 : -0.34;
        [turnAngle, turnVel] = springStep(turnAngle, turnVel, goalAngle, 5.2, dt);
        turnGroup.rotation.y = turnAngle + (reduced ? 0 : Math.sin(simT * 0.7) * 0.045);

        const goalA = currentRole === 'me' ? 0.46 : -0.14;
        const goalB = currentRole === 'her' ? 0.46 : -0.14;
        stepA += (goalA - stepA) * Math.min(1, dt * 6);
        stepB += (goalB - stepB) * Math.min(1, dt * 6);
        const breathA = reduced ? 0 : Math.sin(simT * 2.4) * 0.022;
        const breathB = reduced ? 0 : Math.sin(simT * 2.4 + 0.9) * 0.022;
        const swayA = reduced ? 0 : Math.sin(simT * 1.45) * 0.032;
        const swayB = reduced ? 0 : Math.sin(simT * 1.45 + 1.1) * 0.032;

        figA.root.position.set(-0.64, 0, stepA);
        figB.root.position.set(0.64, 0, stepB);
        shadowA.position.set(-0.64, 0.012, stepA);
        shadowB.position.set(0.64, 0.012, stepB);

        const wave = reduced ? 0 : Math.sin(simT * 8.2) * 0.32;
        const hairBob = reduced ? 0 : Math.sin(simT * 3.1) * 0.045;
        const meSel = currentRole === 'me';

        // Mykola: gentle breathing/sway, waves OUTER left arm if chosen, bows politely if other
        figA.bones.body.position.y = 0.55 + breathA;
        figA.bones.body.rotation.set(meSel ? 0 : 0.42, 0, swayA);
        figA.bones.head.rotation.set(meSel ? -0.04 : 0.24, 0, hairBob);
        figA.bones.armL.rotation.set(meSel ? -2.42 : 0.12, 0, meSel ? -0.46 + wave : -0.08);
        figA.bones.armR.rotation.set(-0.08, 0, 0.12);

        // Киця: gentle breathing/sway + hair bob, waves OUTER right arm if chosen, bows politely if other
        figB.bones.body.position.y = 0.52 + breathB;
        figB.bones.body.rotation.set(meSel ? 0.42 : 0, 0, swayB);
        figB.bones.head.rotation.set(meSel ? 0.24 : -0.04, 0, -hairBob * 1.15);
        figB.bones.armR.rotation.set(meSel ? 0.12 : -2.42, 0, meSel ? 0.08 : 0.46 - wave);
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
        threeScene.background.setHex(currentTheme === 'dark' ? kit.PALETTE.darkBg : kit.PALETTE.paper);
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
