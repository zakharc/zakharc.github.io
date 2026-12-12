// japan/scenes-journey.js — Day trips & journey 3D scenes:
// himeji-kobe (j6), nara (j7), flight-out (j0), flight-home (j14), shinkansen.

const GLOBE_VERT = /* glsl */ `
varying vec3 vNormalW;
varying vec3 vViewDir;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const GLOBE_FRAG = /* glsl */ `
uniform vec3 uSunDir;
uniform float uTheme;
uniform float uTime;
varying vec3 vNormalW;
varying vec3 vViewDir;
void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(vViewDir);
  float ndl = dot(N, normalize(uSunDir));
  float dayMask = smoothstep(-0.18, 0.22, ndl);
  float twilight = exp(-pow(ndl * 4.5, 2.0));
  float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.4);

  vec3 dayCol = mix(vec3(0.74, 0.83, 0.98), vec3(0.62, 0.95, 0.88), fresnel * 0.5);
  vec3 nightCol = vec3(0.11, 0.16, 0.30);
  vec3 col = mix(nightCol, dayCol, dayMask * mix(1.0, 0.72, uTheme));
  col += vec3(1.0, 0.56, 0.69) * twilight * 0.48;
  col += vec3(0.72, 0.65, 1.0) * fresnel * (0.32 + uTheme * 0.24);
  col = clamp(col, 0.0, 1.0);
  gl_FragColor = vec4(col, 1.0);
}
`;

// ── 1. Himeji Castle (assembling floor-by-floor) + Koinobori + Kobe Port Tower (j6)
function buildHimejiKobe(THREE, kit) {
  const {
    PALETTE, HoloMaterial, InkMaterial, GlowMaterial,
    makeMerged, makeBaseDisc, boxGeo, cylGeo, coneGeo, inkEdges,
  } = kit;

  const group = new THREE.Group();
  group.add(makeBaseDisc(4.9, PALETTE.osaka).group);

  const matteMat = HoloMaterial({ base: 0xffffff, accent: 0xf1f4fc, iridescence: 0.14, inkRim: 0.62 });
  const roofMat = HoloMaterial({ base: 0xd4dcf4, accent: PALETTE.lilac, iridescence: 0.78, glow: 0.14, inkRim: 0.65 });
  const inkMat = InkMaterial({ color: PALETTE.ink, darkColor: 0x223059 });
  const kobeMat = HoloMaterial({ base: 0xf05248, accent: PALETTE.sakura, iridescence: 0.84, glow: 0.28, inkRim: 0.56 });
  const waterMat = HoloMaterial({
    base: 0x6798dc, accent: PALETTE.mint, iridescence: 0.82, opacity: 0.86, glow: 0.18, inkRim: 0.2, transparent: true,
  });
  const carpMats = [
    HoloMaterial({ base: PALETTE.sakura, accent: PALETTE.peach, iridescence: 0.75, glow: 0.2, inkRim: 0.45 }),
    HoloMaterial({ base: PALETTE.lilac, accent: PALETTE.mint, iridescence: 0.75, glow: 0.2, inkRim: 0.45 }),
    HoloMaterial({ base: PALETTE.mint, accent: PALETTE.peach, iridescence: 0.75, glow: 0.2, inkRim: 0.45 }),
  ];

  // White Heron Castle stone ishigaki foundation (-1.05, 0, -0.55)
  const hx = -1.05, hz = -0.55;
  const { mesh: stoneBase } = makeMerged([
    cylGeo(1.22, 1.65, 0.86, 4, hx, 0.43, hz, 0, Math.PI / 4),
    boxGeo(1.1, 0.45, 0.9, hx - 1.02, 0.225, hz + 0.52),
  ], inkMat, { threshold: 24, stopId: 'j6-02' });
  group.add(stoneBase);

  // 4 assembling White Heron floors (drop smoothly into place floor-by-floor on first view!)
  const floorDefs = [
    { y: 0.86, w: 1.56, h: 0.44, r: 1.44, delay: 0.0 },
    { y: 1.38, w: 1.24, h: 0.4, r: 1.18, delay: 0.35 },
    { y: 1.86, w: 0.94, h: 0.36, r: 0.94, delay: 0.7 },
    { y: 2.3, w: 0.66, h: 0.34, r: 0.74, delay: 1.05 },
  ];
  const floors = floorDefs.map((f, idx) => {
    const fg = new THREE.Group();
    const wallGeos = [boxGeo(f.w, f.h, f.w * 0.92, hx, f.h * 0.5, hz)];
    // Gabled chidori-hafu wings on floors 1 & 2
    if (idx < 2) wallGeos.push(coneGeo(f.w * 0.32, 0.28, 4, hx, f.h + 0.08, hz + f.w * 0.46, 0, Math.PI / 4));
    const { mesh: wMesh } = makeMerged(wallGeos, matteMat, { threshold: 22, stopId: 'j6-02' });
    const rGeos = [cylGeo(f.r * 0.52, f.r, 0.24, 4, hx, f.h + 0.1, hz, 0, Math.PI / 4)];
    if (idx === 3) {
      rGeos.push(coneGeo(0.08, 0.26, 6, hx - 0.18, f.h + 0.34, hz), coneGeo(0.08, 0.26, 6, hx + 0.18, f.h + 0.34, hz));
    }
    const { mesh: rMesh } = makeMerged(rGeos, roofMat, { threshold: 22, stopId: 'j6-02' });
    fg.add(wMesh, rMesh);
    fg.position.y = f.y;
    group.add(fg);
    return { g: fg, targetY: f.y, delay: f.delay };
  });

  // Children's Day Koinobori carp streamers rippling on bamboo pole (-3.15, 0, 0.75)
  const px = -3.15, pz = 0.75;
  const poleMesh = new THREE.Mesh(cylGeo(0.032, 0.045, 3.1, 8, px, 1.55, pz), inkMat);
  group.add(poleMesh);

  const carps = [];
  const carpSpecs = [
    { y: 2.75, len: 1.15, r: 0.13 },
    { y: 2.34, len: 0.94, r: 0.11 },
    { y: 1.98, len: 0.76, r: 0.092 },
  ];
  carpSpecs.forEach((sp, ci) => {
    const geo = new THREE.CylinderGeometry(sp.r * 0.38, sp.r, sp.len, 8, 8);
    geo.rotateZ(-Math.PI / 2);
    geo.translate(sp.len * 0.5 + 0.08, 0, 0);
    const pos = geo.attributes.position;
    const baseZ = new Float32Array(pos.count);
    const baseY = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      baseZ[i] = pos.getZ(i);
      baseY[i] = pos.getY(i);
    }
    const mesh = new THREE.Mesh(geo, carpMats[ci]);
    mesh.position.set(px, sp.y, pz);
    mesh.userData.stopId = 'j6-02';
    group.add(mesh);
    carps.push({ pos, baseZ, baseY, phase: ci * 1.1 });
  });

  // Kobe Harbor Meriken water + Kobe Port Tower hyperboloid lattice (2.35, 0, 0.65)
  const kx = 2.35, kz = 0.65;
  const bayGeo = new THREE.CylinderGeometry(2.05, 2.05, 0.05, 24, 1, false, -0.7, 2.35);
  bayGeo.translate(2.0, 0.025, 0.85);
  group.add(new THREE.Mesh(bayGeo, waterMat));

  const ktGeos = [];
  const STRUTS = 14;
  for (let i = 0; i < STRUTS; i++) {
    const a = (i / STRUTS) * Math.PI * 2;
    const dir = i % 2 === 0 ? 1 : -1;
    // Skewed straight bars generate the iconic hyperboloid hourglass waist
    const x0 = kx + Math.cos(a) * 0.44, z0 = kz + Math.sin(a) * 0.44;
    const x1 = kx + Math.cos(a + dir * 1.15) * 0.34, z1 = kz + Math.sin(a + dir * 1.15) * 0.34;
    const mx = (x0 + x1) * 0.5, mz = (z0 + z1) * 0.5;
    const dx = x1 - x0, dy = 2.35, dz = z1 - z0;
    const len = Math.hypot(dx, dy, dz);
    const g = new THREE.CylinderGeometry(0.022, 0.024, len, 5);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize());
    g.applyQuaternion(q);
    g.translate(mx, 1.18, mz);
    ktGeos.push(g);
  }
  ktGeos.push(
    cylGeo(0.42, 0.34, 0.34, 12, kx, 2.48, kz),
    cylGeo(0.28, 0.4, 0.16, 12, kx, 2.72, kz),
    cylGeo(0.018, 0.045, 0.62, 8, kx, 3.08, kz),
  );
  const { mesh: kobeMesh } = makeMerged(ktGeos, kobeMat, { threshold: 25, stopId: 'j6-08' });
  group.add(kobeMesh);

  // Maritime museum white wave roof beside Kobe Port Tower
  const { mesh: museumMesh } = makeMerged([
    boxGeo(0.95, 0.32, 0.65, kx - 0.95, 0.16, kz + 0.95, 0, 0.3),
    coneGeo(0.56, 0.52, 4, kx - 0.95, 0.52, kz + 0.95, 0, 0.7),
  ], matteMat, { threshold: 24, stopId: 'j6-08' });
  group.add(museumMesh);

  const focus = {
    default: { pos: [-2.8, 3.8, 10.6], target: [-0.65, 1.5, -0.3], mood: { sky: 0xf1f6fd, lightDir: [0.65, 0.82, 0.55] } },
    j6: { pos: [-3.2, 3.5, 9.8], target: [-0.95, 1.55, -0.35], mood: { sky: 0xf1f6fd, lightDir: [0.65, 0.82, 0.55] } },
    kobe: { pos: [6.8, 2.75, 5.9], target: [2.15, 1.55, 0.65], mood: { night: true, sky: 0x1d1a3a, darkSky: 0x11152c, lightDir: [-0.5, 0.5, 0.7] } },
    'j6-kobe': { pos: [6.8, 2.75, 5.9], target: [2.15, 1.55, 0.65], mood: { night: true, sky: 0x1d1a3a, darkSky: 0x11152c, lightDir: [-0.5, 0.5, 0.7] } },
  };

  return {
    group,
    focus,
    update(t) {
      // Floor-by-floor White Heron Castle assembly during initial 2.4s
      for (const f of floors) {
        const u = Math.max(0, Math.min(1, (t - f.delay) / 0.85));
        const ease = 1 - Math.pow(1 - u, 3);
        f.g.position.y = f.targetY + (1 - ease) * 1.15;
        const sc = 0.88 + ease * 0.12;
        f.g.scale.set(sc, sc, sc);
      }
      // Rippling koinobori carp streamers
      for (const c of carps) {
        for (let i = 0; i < c.pos.count; i++) {
          const x = c.pos.getX(i);
          const amp = Math.max(0, (x - 0.08) * 0.14);
          c.pos.setZ(i, c.baseZ[i] + Math.sin(x * 4.8 - t * 4.4 + c.phase) * amp);
          c.pos.setY(i, c.baseY[i] + Math.cos(x * 3.4 - t * 3.2 + c.phase) * amp * 0.35);
        }
        c.pos.needsUpdate = true;
      }
    },
    dispose() {
      kit.disposeObject(group);
    },
  };
}

// ── 2. Nara (j7): Bowing Deer on Tap + Heart Particles + Tōdai-ji + Floating Lanterns
function buildNara(THREE, kit) {
  const {
    PALETTE, HoloMaterial, InkMaterial, GlowMaterial,
    makeMerged, makeBaseDisc, boxGeo, cylGeo, coneGeo, mergeGeos, inkEdges,
  } = kit;

  const group = new THREE.Group();
  group.add(makeBaseDisc(4.85, PALETTE.kyoto).group);

  const matteMat = HoloMaterial({ base: 0xf8f6f2, accent: 0xf1edf5, iridescence: 0.1, inkRim: 0.62 });
  const roofMat = HoloMaterial({ base: 0x26355f, accent: PALETTE.lilac, iridescence: 0.74, glow: 0.14, inkRim: 0.68 });
  const parkMat = HoloMaterial({ base: 0x86cfa9, accent: PALETTE.mint, iridescence: 0.25, inkRim: 0.4 });
  const deerMat = HoloMaterial({ base: 0xd99b6a, accent: PALETTE.peach, iridescence: 0.42, inkRim: 0.62 });
  const goldMat = HoloMaterial({ base: PALETTE.gold, accent: PALETTE.peach, iridescence: 0.86, glow: 0.28, inkRim: 0.5 });
  const lanternMat = GlowMaterial({ color: 0xffc08c, opacity: 0.98 });
  const heartMat = GlowMaterial({ color: PALETTE.me, opacity: 0.96 });

  // Soft Nara Park meadow mound
  const meadow = new THREE.Mesh(cylGeo(4.1, 4.35, 0.12, 32, 0, 0.06, 0.15), parkMat);
  group.add(meadow);

  // Tōdai-ji Great Buddha Hall silhouette (0, 0, -1.95)
  const tx = 0, tz = -1.95;
  const { mesh: hallWalls } = makeMerged([
    boxGeo(3.35, 0.92, 1.38, tx, 0.52, tz),
    boxGeo(2.5, 0.56, 1.06, tx, 1.48, tz),
    // Front pillars
    ...[-1.35, -0.82, -0.28, 0.28, 0.82, 1.35].map((x) => cylGeo(0.055, 0.062, 0.92, 6, x, 0.52, tz + 0.72)),
  ], matteMat, { threshold: 22, stopId: 'j7-04' });
  group.add(hallWalls);

  const { mesh: hallRoof } = makeMerged([
    boxGeo(3.85, 0.18, 1.72, tx, 1.05, tz),
    cylGeo(1.15, 2.32, 0.46, 4, tx, 1.24, tz, 0, Math.PI / 4),
    boxGeo(3.05, 0.16, 1.32, tx, 1.82, tz),
    cylGeo(0.75, 1.85, 0.54, 4, tx, 2.12, tz, 0, Math.PI / 4),
    // Central karahafu curved gable arch
    boxGeo(0.95, 0.24, 0.32, tx, 1.52, tz + 0.68),
  ], roofMat, { threshold: 22, stopId: 'j7-04' });
  group.add(hallRoof);

  // Iconic golden shibi roof horns
  const { mesh: shibi } = makeMerged([
    coneGeo(0.11, 0.34, 6, tx - 0.92, 2.48, tz, 0, 0, 0.25),
    coneGeo(0.11, 0.34, 6, tx + 0.92, 2.48, tz, 0, 0, -0.25),
  ], goldMat, { threshold: 24, stopId: 'j7-04' });
  group.add(shibi);

  // 10 Floating Kasuga stone lanterns
  const lanGeo = mergeGeos([
    boxGeo(0.22, 0.26, 0.22, 0, 0, 0),
    coneGeo(0.22, 0.14, 4, 0, 0.2, 0, 0, Math.PI / 4),
    boxGeo(0.26, 0.05, 0.26, 0, -0.15, 0),
  ]);
  const lanInst = new THREE.InstancedMesh(lanGeo, lanternMat, 10);
  lanInst.userData.stopId = 'j7-06';
  const lanSpots = [
    [-2.8, 1.45, -0.9], [-2.4, 1.2, 0.6], [-2.1, 1.38, 1.9], [-1.3, 1.65, -0.5], [-0.4, 1.8, -0.3],
    [0.5, 1.75, -0.4], [1.4, 1.55, -0.6], [2.2, 1.35, 0.5], [2.7, 1.5, -0.9], [1.9, 1.28, 1.95],
  ];
  group.add(lanInst);

  // 5 Low-Poly Nara Deer (articulated neck/head that BOWS on tap!)
  const bodyProto = mergeGeos([
    boxGeo(0.28, 0.24, 0.58, 0, 0.44, 0),
    cylGeo(0.032, 0.024, 0.36, 6, -0.1, 0.18, 0.2),
    cylGeo(0.032, 0.024, 0.36, 6, 0.1, 0.18, 0.2),
    cylGeo(0.032, 0.024, 0.36, 6, -0.1, 0.18, -0.2),
    cylGeo(0.032, 0.024, 0.36, 6, 0.1, 0.18, -0.2),
    boxGeo(0.08, 0.08, 0.1, 0, 0.5, -0.32),
  ]);
  const headProto = mergeGeos([
    boxGeo(0.11, 0.32, 0.12, 0, 0.16, 0.02, 0.18),
    boxGeo(0.16, 0.14, 0.26, 0, 0.34, 0.12),
    boxGeo(0.04, 0.11, 0.06, -0.09, 0.44, 0.04, 0, 0, 0.35),
    boxGeo(0.04, 0.11, 0.06, 0.09, 0.44, 0.04, 0, 0, -0.35),
    cylGeo(0.012, 0.016, 0.18, 5, -0.05, 0.49, 0.06, -0.2, 0, 0.28),
    cylGeo(0.012, 0.016, 0.18, 5, 0.05, 0.49, 0.06, -0.2, 0, -0.28),
  ]);

  const deerSpecs = [
    [-0.95, 1.35, 0.42],
    [0.55, 1.55, -0.52],
    [-1.75, 0.45, 1.05],
    [1.65, 0.72, -1.15],
    [0.05, 0.45, 0.08],
  ];
  const deerBodyInst = new THREE.InstancedMesh(bodyProto, deerMat, deerSpecs.length);
  deerBodyInst.userData.stopId = 'j7-02';
  const deerHeadInst = new THREE.InstancedMesh(headProto, deerMat, deerSpecs.length);
  deerHeadInst.userData.stopId = 'j7-02';
  group.add(deerBodyInst, deerHeadInst);

  const dummy = new THREE.Object3D();
  const deers = deerSpecs.map(([x, z, yaw], i) => {
    dummy.position.set(x, 0.12, z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    deerBodyInst.setMatrixAt(i, dummy.matrix);
    return { x, z, yaw, bowStart: i === 0 ? 0.5 : -10 };
  });
  deerBodyInst.instanceMatrix.needsUpdate = true;

  // 16 Instanced floating heart particles spawned when a deer bows on tap!
  const HEART_COUNT = 16;
  const heartGeo = mergeGeos([
    coneGeo(0.075, 0.13, 4, 0, -0.02, 0, Math.PI, Math.PI / 4),
    boxGeo(0.07, 0.07, 0.05, -0.036, 0.045, 0, 0, 0, 0.35),
    boxGeo(0.07, 0.07, 0.05, 0.036, 0.045, 0, 0, 0, -0.35),
  ]);
  const heartInst = new THREE.InstancedMesh(heartGeo, heartMat, HEART_COUNT);
  const hearts = Array.from({ length: HEART_COUNT }, () => ({ x: 0, y: -10, z: 0, vx: 0, vy: 0, vz: 0, age: 99 }));
  group.add(heartInst);

  let lastT = 0;
  function spawnHearts(cx, cz) {
    for (let i = 0; i < HEART_COUNT; i++) {
      const a = (i / HEART_COUNT) * Math.PI * 2;
      hearts[i] = {
        x: cx + Math.cos(a) * 0.18,
        y: 0.95 + (i % 3) * 0.12,
        z: cz + Math.sin(a) * 0.18,
        vx: Math.cos(a) * (0.28 + (i % 4) * 0.08),
        vy: 0.75 + (i % 3) * 0.22,
        vz: Math.sin(a) * (0.28 + (i % 4) * 0.08),
        age: 0,
      };
    }
  }

  const focus = {
    default: { pos: [-1.4, 3.3, 8.6], target: [0.0, 1.05, 0.25], mood: { sky: 0xf4faf3, darkSky: 0x121d24, lightDir: [0.6, 0.85, 0.55] } },
    j7: { pos: [-1.4, 3.3, 8.6], target: [0.0, 1.05, 0.25], mood: { sky: 0xf4faf3, darkSky: 0x121d24, lightDir: [0.6, 0.85, 0.55] } },
  };

  return {
    group,
    focus,
    onTap(stopId, hitPoint) {
      let target = deers[0];
      if (hitPoint) {
        let best = Infinity;
        for (const d of deers) {
          const dist = Math.hypot(d.x - hitPoint.x, d.z - hitPoint.z);
          if (dist < best) { best = dist; target = d; }
        }
      }
      target.bowStart = lastT;
      spawnHearts(target.x, target.z);
    },
    update(t, dt = 0.016) {
      lastT = t;
      for (let i = 0; i < lanSpots.length; i++) {
        const [lx, ly, lz] = lanSpots[i];
        dummy.position.set(lx, ly + Math.sin(t * 1.4 + i) * 0.12, lz);
        dummy.rotation.set(0, t * 0.25 + i, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        lanInst.setMatrixAt(i, dummy.matrix);
      }
      lanInst.instanceMatrix.needsUpdate = true;

      // Deer bowing (each head pivots smoothly around neck base!)
      for (let i = 0; i < deers.length; i++) {
        const d = deers[i];
        const age = t - d.bowStart;
        let bow = 0;
        if (age >= 0 && age < 1.65) {
          bow = Math.sin((age / 1.65) * Math.PI) * 0.96;
        } else {
          const cyc = (t + i * 2.1) % 7.5;
          bow = cyc < 1.2 ? Math.sin((cyc / 1.2) * Math.PI) * 0.34 : Math.sin(t * 1.6 + i) * 0.05;
        }
        dummy.position.set(d.x + Math.sin(d.yaw) * 0.24, 0.6, d.z + Math.cos(d.yaw) * 0.24);
        dummy.rotation.set(bow, d.yaw, 0, 'YXZ');
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        deerHeadInst.setMatrixAt(i, dummy.matrix);
      }
      deerHeadInst.instanceMatrix.needsUpdate = true;

      // Floating sakura heart particles
      for (let i = 0; i < HEART_COUNT; i++) {
        const h = hearts[i];
        if (h.age < 1.6) {
          h.age += dt;
          h.x += h.vx * dt;
          h.y += h.vy * dt;
          h.z += h.vz * dt;
          const sc = Math.sin((h.age / 1.6) * Math.PI) * 1.15;
          dummy.position.set(h.x, h.y, h.z);
          dummy.rotation.set(0, t * 2.6 + i, 0);
          dummy.scale.setScalar(Math.max(0.001, sc));
        } else {
          dummy.position.set(0, -20, 0);
          dummy.scale.setScalar(0.001);
        }
        dummy.updateMatrix();
        heartInst.setMatrixAt(i, dummy.matrix);
      }
      heartInst.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      bodyProto.dispose();
      headProto.dispose();
      kit.disposeObject(group);
    },
  };
}

// ── 3. Flights (j0 MUC->HND, j14 HND->MUC): Dot Globe + Terminator + Great-Circle Arc + Plane
function buildFlight(THREE, kit, reverse = false) {
  const { PALETTE, HoloMaterial, GlowMaterial, makeMerged, boxGeo, cylGeo, sphereGeo } = kit;
  const group = new THREE.Group();
  const R = 2.55;

  const globeUniforms = {
    uSunDir: { value: new THREE.Vector3(0.75, 0.42, 0.52).normalize() },
    uTheme: { value: 0 },
    uTime: { value: 0 },
  };
  const globeMat = new THREE.ShaderMaterial({
    vertexShader: GLOBE_VERT,
    fragmentShader: GLOBE_FRAG,
    uniforms: globeUniforms,
  });
  const globe = new THREE.Mesh(new THREE.SphereGeometry(R, 32, 24), globeMat);
  globe.position.y = 0.25;
  group.add(globe);

  // 220 Instanced dot-matrix points wrapping the globe (1 draw call!)
  const DOT_COUNT = 220;
  const dotInst = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.042, 6, 5),
    HoloMaterial({ base: PALETTE.ink, accent: PALETTE.mint, iridescence: 0.45, glow: 0.16, inkRim: 0.1 }),
    DOT_COUNT,
  );
  const dummy = new THREE.Object3D();
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < DOT_COUNT; i++) {
    const y = 1 - (i / (DOT_COUNT - 1)) * 2;
    const rad = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = golden * i;
    dummy.position.set(Math.cos(theta) * rad * (R + 0.03), 0.25 + y * (R + 0.03), Math.sin(theta) * rad * (R + 0.03));
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    dotInst.setMatrixAt(i, dummy.matrix);
  }
  dotInst.instanceMatrix.needsUpdate = true;
  group.add(dotInst);

  // Helper: lat/lng (deg) -> 3D point on globe oriented so Europe->Japan faces the camera
  function ll(lat, lng, alt = 0) {
    const phi = (90 - lat) * Math.PI / 180;
    const th = (lng - 75) * Math.PI / 180; // center Eurasia facing +Z camera
    const r = R + alt;
    return new THREE.Vector3(r * Math.sin(phi) * Math.sin(th), 0.25 + r * Math.cos(phi), r * Math.sin(phi) * Math.cos(th));
  }

  const pMuc = ll(48.14, 11.58, 0.05);
  const pHnd = ll(35.55, 139.78, 0.05);
  const pFrom = reverse ? pHnd : pMuc;
  const pTo = reverse ? pMuc : pHnd;

  // Great-circle arc via normalized spherical interpolation + altitude bulge
  const arcPts = [];
  const center = new THREE.Vector3(0, 0.25, 0);
  const v0 = pFrom.clone().sub(center).normalize();
  const v1 = pTo.clone().sub(center).normalize();
  for (let i = 0; i <= 40; i++) {
    const u = i / 40;
    const dir = v0.clone().lerp(v1, u).normalize();
    const lift = Math.sin(u * Math.PI) * 0.62;
    arcPts.push(center.clone().addScaledVector(dir, R + 0.05 + lift));
  }
  const curve = new THREE.CatmullRomCurve3(arcPts);
  const arcGeo = new THREE.TubeGeometry(curve, 44, 0.032, 6, false);
  const arcMat = GlowMaterial({ color: reverse ? PALETTE.peach : PALETTE.sakura, opacity: 0.96 });
  group.add(new THREE.Mesh(arcGeo, arcMat));

  // City pins: MUC (#d6336c) & HND (#0f9488)
  const mucPin = new THREE.Mesh(sphereGeo(0.11, 10, 8, pMuc.x, pMuc.y, pMuc.z), GlowMaterial({ color: PALETTE.me }));
  mucPin.userData.stopId = reverse ? 'j14-04' : 'j0-02';
  const hndPin = new THREE.Mesh(sphereGeo(0.11, 10, 8, pHnd.x, pHnd.y, pHnd.z), GlowMaterial({ color: PALETTE.her }));
  hndPin.userData.stopId = reverse ? 'j14-04' : 'j0-02';
  group.add(mucPin, hndPin);

  // Sleek 3D Boeing 787 / A350 airplane
  const planeGroup = new THREE.Group();
  const planeMat = HoloMaterial({ base: 0xffffff, accent: PALETTE.lilac, iridescence: 0.72, glow: 0.24, inkRim: 0.55 });
  const { mesh: planeMesh } = makeMerged([
    cylGeo(0.032, 0.052, 0.48, 8, 0, 0, 0, Math.PI / 2),
    boxGeo(0.56, 0.022, 0.13, 0, 0, 0.03, 0, 0),
    boxGeo(0.22, 0.02, 0.075, 0, 0, -0.18),
    boxGeo(0.022, 0.14, 0.1, 0, 0.075, -0.19),
  ], planeMat, { threshold: 25, stopId: reverse ? 'j14-04' : 'j0-02' });
  planeGroup.add(planeMesh);
  group.add(planeGroup);

  // For flight-home (j14): 8 trailing circular eki-stamp tokens flying home!
  let stampsInst = null;
  if (reverse) {
    const stGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.024, 14);
    stGeo.rotateX(Math.PI / 2);
    stampsInst = new THREE.InstancedMesh(stGeo, GlowMaterial({ color: PALETTE.sakura, opacity: 0.9 }), 8);
    group.add(stampsInst);
  }

  let explicitProgress = null;

  function placePlane(p, t) {
    const u = Math.max(0.01, Math.min(0.99, p));
    const pos = curve.getPointAt(u);
    const next = curve.getPointAt(Math.min(1, u + 0.02));
    planeGroup.position.copy(pos);
    planeGroup.lookAt(next);

    if (stampsInst) {
      for (let i = 0; i < 8; i++) {
        const su = Math.max(0.01, u - 0.06 - i * 0.055);
        const sp = curve.getPointAt(su);
        dummy.position.set(sp.x + Math.sin(t * 2 + i) * 0.14, sp.y + Math.cos(t * 1.8 + i) * 0.14, sp.z);
        dummy.rotation.set(t + i, t * 0.8 + i, 0);
        dummy.scale.setScalar(0.85 - i * 0.06);
        dummy.updateMatrix();
        stampsInst.setMatrixAt(i, dummy.matrix);
      }
      stampsInst.instanceMatrix.needsUpdate = true;
    }
  }
  placePlane(0.42, 0);

  const dayKey = reverse ? 'j14' : 'j0';
  const focus = {
    default: {
      pos: [0.0, 2.75, 9.6],
      target: [0.0, 0.75, 0.0],
      mood: reverse
        ? { night: true, sky: 0x171d3a, darkSky: 0x0e1428, lightDir: [-0.6, 0.5, 0.6] }
        : { sky: 0xf0f4fd, darkSky: 0x0f162c, lightDir: [0.6, 0.6, 0.6] },
    },
    [dayKey]: {
      pos: [0.0, 2.75, 9.6],
      target: [0.0, 0.75, 0.0],
      mood: reverse
        ? { night: true, sky: 0x171d3a, darkSky: 0x0e1428, lightDir: [-0.6, 0.5, 0.6] }
        : { sky: 0xf0f4fd, darkSky: 0x0f162c, lightDir: [0.6, 0.6, 0.6] },
    },
  };

  return {
    group,
    focus,
    setTheme(theme) {
      globeUniforms.uTheme.value = theme === 'dark' ? 1 : 0;
    },
    setProgress(p) {
      explicitProgress = Math.max(0, Math.min(1, p));
      placePlane(explicitProgress, globeUniforms.uTime.value);
    },
    update(t) {
      globeUniforms.uTime.value = t;
      globeUniforms.uSunDir.value.set(Math.cos(t * 0.15 + 0.6), 0.42, Math.sin(t * 0.15 + 0.6)).normalize();
      const p = explicitProgress != null ? explicitProgress : (0.14 + ((t * 0.08) % 0.76));
      placePlane(p, t);
    },
    dispose() {
      kit.disposeObject(group);
    },
  };
}

// ── 4. Shinkansen N700 Gliding Past Mount Fuji (seat E preview)
function buildShinkansen(THREE, kit) {
  const { PALETTE, HoloMaterial, InkMaterial, GlowMaterial, makeMerged, makeBaseDisc, boxGeo, cylGeo } = kit;
  const group = new THREE.Group();
  group.add(makeBaseDisc(4.85, PALETTE.tokyo).group);

  const matteMat = HoloMaterial({ base: 0xf8f8fb, accent: 0xedf2fc, iridescence: 0.14, inkRim: 0.6 });
  const blueMat = HoloMaterial({ base: PALETTE.tokyo, accent: PALETTE.mint, iridescence: 0.72, glow: 0.22, inkRim: 0.4 });
  const fujiBodyMat = HoloMaterial({ base: 0xc2cff4, accent: PALETTE.lilac, iridescence: 0.45, inkRim: 0.4 });
  const fujiSnowMat = HoloMaterial({ base: 0xffffff, accent: PALETTE.sakura, iridescence: 0.55, glow: 0.16, inkRim: 0.3 });
  const inkMat = InkMaterial({ color: PALETTE.ink, darkColor: 0x223059 });
  const petalMat = GlowMaterial({ color: PALETTE.sakura, opacity: 0.92 });

  // Iconic Mount Fuji (seat E backdrop)
  group.add(makeMerged([cylGeo(0.92, 2.55, 1.85, 24, 0, 0.925, -1.65)], fujiBodyMat, { threshold: 34 }).mesh);
  group.add(makeMerged([cylGeo(0.32, 0.92, 0.8, 24, 0, 2.25, -1.65)], fujiSnowMat, { threshold: 34 }).mesh);

  // Viaduct & Shinkansen blue speed strip
  group.add(makeMerged([
    boxGeo(8.2, 0.24, 0.72, 0, 0.46, 1.45),
    ...[-3.2, -1.6, 0, 1.6, 3.2].map((x) => boxGeo(0.24, 0.44, 0.44, x, 0.22, 1.45)),
  ], inkMat, { threshold: 25 }).mesh);

  // N700 Bullet Train group gliding across the viaduct
  const trainGroup = new THREE.Group();
  trainGroup.add(makeMerged([
    boxGeo(3.6, 0.42, 0.44, -0.3, 0.82, 1.45),
    cylGeo(0.06, 0.24, 0.95, 10, 1.92, 0.76, 1.45, 0, 0, -Math.PI / 2),
  ], matteMat, { threshold: 24 }).mesh);
  trainGroup.add(makeMerged([
    boxGeo(4.15, 0.09, 0.46, -0.05, 0.74, 1.45),
    boxGeo(0.5, 0.12, 0.46, 1.55, 0.92, 1.45, 0, 0, -0.25),
  ], blueMat, { edges: false }).mesh);
  group.add(trainGroup);

  const petals = new THREE.InstancedMesh(boxGeo(0.08, 0.014, 0.048, 0, 0, 0), petalMat, 18);
  group.add(petals);
  const dummy = new THREE.Object3D();

  const focus = {
    default: { pos: [0.0, 2.85, 9.6], target: [0.0, 1.35, -0.1], mood: { sky: 0xf2f7fe, lightDir: [0.6, 0.8, 0.6] } },
    shinkansen: { pos: [0.0, 2.85, 9.6], target: [0.0, 1.35, -0.1], mood: { sky: 0xf2f7fe, lightDir: [0.6, 0.8, 0.6] } },
  };

  return {
    group,
    focus,
    update(t) {
      trainGroup.position.x = ((t * 2.2) % 9.6) - 4.8;
      for (let i = 0; i < 18; i++) {
        const s = i * 1.3;
        dummy.position.set(((i * 53) % 100) / 100 * 7 - 3.5 + Math.sin(t + s) * 0.4, 2.8 - ((t * 0.25 + s) % 1) * 2.5, -0.6 + (i % 4) * 0.65);
        dummy.rotation.set(t * 1.4 + s, t + s, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        petals.setMatrixAt(i, dummy.matrix);
      }
      petals.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      kit.disposeObject(group);
    },
  };
}

export const scenes = {
  'himeji-kobe': { build: buildHimejiKobe },
  nara: { build: buildNara },
  'flight-out': { build: (THREE, kit) => buildFlight(THREE, kit, false) },
  'flight-home': { build: (THREE, kit) => buildFlight(THREE, kit, true) },
  shinkansen: { build: buildShinkansen },
};
