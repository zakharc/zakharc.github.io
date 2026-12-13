// japan/scenes-kyoto.js — Kyoto Yūyake 3D diorama
// Sculpted Fushimi Inari vermilion torii tunnel (j11), bevelled Yasaka Pagoda, Kiyomizu stage,
// Arashiyama matcha bamboo + Kinkaku-ji gold reflection, Gion warm lanterns + Kamo River.

export function build(THREE, kit) {
  const {
    PALETTE, HoloMaterial, InkMaterial, GlowMaterial,
    makeMerged, makeBaseDisc, makeContactShadow, boxGeo, rboxGeo, capsuleGeo, cylGeo, coneGeo, sphereGeo, mergeGeos,
  } = kit;

  const group = new THREE.Group();
  const base = makeBaseDisc(4.95, PALETTE.kyoto);
  group.add(base.group);

  const washiMat = HoloMaterial({ base: PALETTE.paper, accent: 0xf4e0d2, iridescence: 0.06, inkRim: 0.34 });
  const inkMat = InkMaterial({ color: 0x2a2438, darkColor: 0x201b32 });
  const pagodaRoofMat = HoloMaterial({ base: 0x3a3760, accent: PALETTE.murasaki, iridescence: 0.36, glow: 0.08, inkRim: 0.36 });
  const timberMat = HoloMaterial({ base: 0x9b6248, accent: PALETTE.kaki, iridescence: 0.14, inkRim: 0.34 });
  const goldMat = HoloMaterial({ base: PALETTE.yamabuki, accent: PALETTE.kaki, iridescence: 0.56, glow: 0.24, inkRim: 0.32 });
  const goldReflMat = HoloMaterial({
    base: PALETTE.yamabuki, accent: PALETTE.sakura, iridescence: 0.50, opacity: 0.44, glow: 0.20, inkRim: 0.08, transparent: true,
  });
  const toriiMat = HoloMaterial({ base: 0xd93c28, accent: PALETTE.kaki, iridescence: 0.34, glow: 0.14, inkRim: 0.36 });
  const bambooMat = HoloMaterial({ base: 0x769c56, accent: PALETTE.matcha, iridescence: 0.24, glow: 0.06, inkRim: 0.30 });
  const lanternMat = GlowMaterial({ color: 0xf6c555, opacity: 0.98 });
  const waterMat = HoloMaterial({
    base: 0x5c7eb2, accent: PALETTE.sakura, iridescence: 0.52, opacity: 0.84, glow: 0.14, inkRim: 0.14, transparent: true,
  });
  const petalMat = GlowMaterial({ color: PALETTE.sakura, opacity: 0.92 });

  // ── 1. Organic Kamo River & Kinkaku-ji Mirror Pond ──────────────────────
  const pondGeo = new THREE.CircleGeometry(2.35, 40);
  pondGeo.rotateX(-Math.PI / 2);
  pondGeo.scale(1.16, 1, 1.0);
  pondGeo.translate(-1.32, 0.045, 0.14);
  const wPos = pondGeo.attributes.position;
  const wBaseY = new Float32Array(wPos.count);
  for (let i = 0; i < wPos.count; i++) wBaseY[i] = wPos.getY(i);
  const waterMesh = new THREE.Mesh(pondGeo, waterMat);
  waterMesh.userData.stopId = 'j8-08';
  group.add(waterMesh);

  // ── 2. Warm Cedar Timber Batch: Kiyomizu stage, Togetsukyō bridge, Gion machiya
  const kmx = 0.6, kmz = -1.98;
  const gx = -2.05, gz = 1.72;
  const timberGeos = [rboxGeo(1.62, 0.11, 1.14, 0.03, kmx, 1.14, kmz)];
  for (let ix = -1.5; ix <= 1.5; ix += 1) {
    for (let iz = -1; iz <= 1; iz += 1) {
      timberGeos.push(cylGeo(0.034, 0.04, 1.14, 8, kmx + ix * 0.44, 0.57, kmz + iz * 0.4));
    }
    timberGeos.push(boxGeo(0.042, 0.042, 0.88, kmx + ix * 0.44, 0.52, kmz));
    timberGeos.push(boxGeo(0.042, 0.042, 0.88, kmx + ix * 0.44, 0.85, kmz));
  }
  for (let iz = -1; iz <= 1; iz += 1) {
    timberGeos.push(boxGeo(1.4, 0.042, 0.042, kmx, 0.66, kmz + iz * 0.4));
  }
  timberGeos.push(
    boxGeo(1.62, 0.13, 0.045, kmx, 1.26, kmz + 0.54),
    boxGeo(0.045, 0.13, 1.14, kmx - 0.79, 1.26, kmz),
    boxGeo(0.045, 0.13, 1.14, kmx + 0.79, 1.26, kmz),
    cylGeo(0.016, 0.048, 0.66, 10, -1.05, 2.88, -1.2),
    rboxGeo(1.52, 0.085, 0.38, 0.025, -1.72, 0.22, 0.44, 0, -0.28),
    boxGeo(1.5, 0.11, 0.038, -1.72, 0.31, 0.26, 0, -0.28),
    boxGeo(1.5, 0.11, 0.038, -1.72, 0.31, 0.62, 0, -0.28),
    rboxGeo(0.84, 0.70, 0.62, 0.05, gx - 0.48, 0.35, gz),
    rboxGeo(0.78, 0.78, 0.60, 0.05, gx + 0.40, 0.39, gz + 0.11),
    rboxGeo(0.72, 0.66, 0.56, 0.05, gx + 1.20, 0.33, gz + 0.22),
  );
  const { mesh: timberMesh } = makeMerged(timberGeos, timberMat, { edges: false, stopId: 'j9-02' });
  group.add(timberMesh);

  // ── 3. Bevelled Kinari Washi Plaster: Yasaka Pagoda cores, Kiyomizu hall, Kamo stones
  const px = -1.05, pz = -1.2;
  const paperGeos = [];
  for (let i = 0; i < 5; i++) {
    const w = 0.66 - i * 0.078;
    paperGeos.push(rboxGeo(w, 0.38, w, 0.035, px, 0.30 + i * 0.47, pz));
  }
  paperGeos.push(rboxGeo(1.32, 0.56, 0.66, 0.05, kmx, 1.48, kmz - 0.16));
  for (let i = 0; i < 5; i++) {
    paperGeos.push(cylGeo(0.13, 0.145, 0.065, 12, -0.52 - i * 0.33, 0.055, 1.4 + Math.sin(i) * 0.12));
  }
  const { mesh: paperMesh } = makeMerged(paperGeos, washiMat, { edges: false, stopId: 'j9-03' });
  group.add(paperMesh);

  // ── 4. Indigo-Murasaki Roofs: Yasaka 5-story Pagoda + Kiyomizu + Machiya ─
  const roofGeos = [];
  for (let i = 0; i < 5; i++) {
    const r = 0.70 - i * 0.082;
    roofGeos.push(cylGeo(r * 0.50, r, 0.20, 4, px, 0.57 + i * 0.47, pz, 0, Math.PI / 4));
  }
  roofGeos.push(
    cylGeo(0.54, 1.26, 0.40, 4, kmx, 1.96, kmz - 0.13, 0, Math.PI / 4),
    rboxGeo(1.72, 0.11, 0.94, 0.03, kmx, 1.78, kmz - 0.13),
    rboxGeo(0.96, 0.15, 0.76, 0.04, gx - 0.48, 0.76, gz),
    rboxGeo(0.90, 0.15, 0.74, 0.04, gx + 0.40, 0.84, gz + 0.11),
    rboxGeo(0.84, 0.14, 0.70, 0.04, gx + 1.20, 0.72, gz + 0.22),
  );
  const { mesh: roofMesh } = makeMerged(roofGeos, pagodaRoofMat, { edges: true, threshold: 35, edgeOpacity: 0.32, stopId: 'j9-03' });
  group.add(roofMesh);

  // Soft terraced matcha hillside beneath Kiyomizu-dera + contact shadow under Yasaka Pagoda
  const { mesh: hillMesh } = makeMerged([
    cylGeo(1.28, 1.74, 0.20, 24, 0.95, 0.10, -1.72),
    cylGeo(0.84, 1.24, 0.16, 22, 0.84, 0.26, -1.88),
  ], bambooMat, { edges: false, stopId: 'j9-02' });
  group.add(hillMesh, makeContactShadow(0.92, 0.92, px, 0.014, pz, 0.22));

  // ── 5. Kinkaku-ji (Golden Pavilion) + Shimmering Gold Reflection ────────
  const kkx = -2.3, kkz = -1.85;
  function buildKinkakuGeos(flipY = 1, yOff = 0) {
    const s = (y) => yOff + flipY * y;
    return [
      rboxGeo(0.80, 0.32, 0.68, 0.035, kkx, s(0.20), kkz),
      cylGeo(0.42, 0.72, 0.15, 4, kkx, s(0.42), kkz, flipY < 0 ? Math.PI : 0, Math.PI / 4),
      rboxGeo(0.66, 0.32, 0.58, 0.03, kkx, s(0.62), kkz),
      cylGeo(0.35, 0.62, 0.15, 4, kkx, s(0.84), kkz, flipY < 0 ? Math.PI : 0, Math.PI / 4),
      rboxGeo(0.44, 0.30, 0.44, 0.028, kkx, s(1.05), kkz),
      cylGeo(0.075, 0.50, 0.24, 4, kkx, s(1.32), kkz, flipY < 0 ? Math.PI : 0, Math.PI / 4),
      coneGeo(0.075, 0.17, 8, kkx, s(1.50), kkz, flipY < 0 ? Math.PI : 0),
    ];
  }
  const { mesh: kinkakuMesh } = makeMerged(buildKinkakuGeos(1, 0.04), goldMat, { edges: true, threshold: 35, edgeOpacity: 0.30, stopId: 'j10-09' });
  group.add(kinkakuMesh);

  const { mesh: kinkakuRefl } = makeMerged(buildKinkakuGeos(-0.45, 0.02), goldReflMat, { edges: false });
  kinkakuRefl.position.y = -0.02;
  group.add(kinkakuRefl);

  // ── 6. Arashiyama Matcha Bamboo Grove (46 swaying stalks) ───────────────
  const BAMBOO_COUNT = 46;
  const bambooGeo = mergeGeos([
    cylGeo(0.038, 0.048, 1.85, 6, 0, 0.925, 0),
    cylGeo(0.056, 0.056, 0.036, 6, 0, 0.52, 0),
    cylGeo(0.054, 0.054, 0.036, 6, 0, 1.04, 0),
    cylGeo(0.05, 0.05, 0.036, 6, 0, 1.54, 0),
    boxGeo(0.24, 0.032, 0.075, 0.14, 1.72, 0, 0, 0, 0.32),
  ]);
  const bambooInst = new THREE.InstancedMesh(bambooGeo, bambooMat, BAMBOO_COUNT);
  bambooInst.userData.stopId = 'j10-03';
  const stalks = [];
  for (let i = 0; i < BAMBOO_COUNT; i++) {
    const a = -2.42 + (i / BAMBOO_COUNT) * 1.42;
    const r = 2.9 + ((i * 29) % 100) / 100 * 1.35;
    stalks.push({
      x: Math.cos(a) * r,
      z: Math.sin(a) * r,
      h: 0.72 + ((i * 17) % 10) * 0.055,
      rot: ((i * 43) % 100) * 0.06,
      phase: i * 0.41,
    });
  }
  group.add(bambooInst);

  // ── 7. Sculpted Fushimi Inari Vermilion Torii Tunnel (32 smooth arches with generous clearance!)
  const TORII_COUNT = 32;
  const toriiBodyGeo = mergeGeos([
    cylGeo(0.048, 0.058, 1.28, 8, -0.50, 0.64, 0, 0, 0, -0.04),
    cylGeo(0.048, 0.058, 1.28, 8, 0.50, 0.64, 0, 0, 0, 0.04),
    boxGeo(1.30, 0.072, 0.066, 0, 1.04, 0),
    boxGeo(0.11, 0.18, 0.072, 0, 1.15, 0),
    boxGeo(1.06, 0.082, 0.098, 0, 1.28, 0),
    boxGeo(0.32, 0.078, 0.098, -0.66, 1.31, 0, 0, 0, -0.22),
    boxGeo(0.32, 0.078, 0.098, 0.66, 1.31, 0, 0, 0, 0.22),
  ]);
  const toriiCapGeo = mergeGeos([
    boxGeo(1.08, 0.042, 0.116, 0, 1.335, 0),
    boxGeo(0.34, 0.042, 0.116, -0.67, 1.368, 0, 0, 0, -0.22),
    boxGeo(0.34, 0.042, 0.116, 0.67, 1.368, 0, 0, 0, 0.22),
    cylGeo(0.070, 0.082, 0.16, 8, -0.52, 0.08, 0),
    cylGeo(0.070, 0.082, 0.16, 8, 0.52, 0.08, 0),
  ]);
  const toriiInst = new THREE.InstancedMesh(toriiBodyGeo, toriiMat, TORII_COUNT);
  toriiInst.userData.stopId = 'j11-02';
  const toriiCapInst = new THREE.InstancedMesh(toriiCapGeo, inkMat, TORII_COUNT);
  toriiCapInst.userData.stopId = 'j11-02';
  group.add(toriiInst);
  group.add(toriiCapInst);

  function toriiPoint(u) {
    const ang = 1.48 - u * 2.28;
    const rad = 2.92 + Math.sin(u * Math.PI * 1.6) * 0.42;
    const x = 0.22 + Math.cos(ang) * rad;
    const z = 0.15 + Math.sin(ang) * rad;
    const y = Math.max(0, u * 0.62);
    return { x, y, z };
  }

  const spiritOrb = new THREE.Mesh(sphereGeo(0.082, 12, 10, 0, 0, 0), lanternMat);
  spiritOrb.userData.stopId = 'j11-02';
  group.add(spiritOrb);

  // ── 8. 18 Instanced Warm Glowing Gion / Pontochō Rounded Lanterns ───────
  const LANTERN_COUNT = 18;
  const lanInst = new THREE.InstancedMesh(capsuleGeo(0.062, 0.09, 3, 8, 0, -0.09, 0), lanternMat, LANTERN_COUNT);
  lanInst.userData.stopId = 'j8-08';
  const lanPos = [];
  for (let i = 0; i < LANTERN_COUNT; i++) {
    const row = i < 10 ? 0 : 1;
    const idx = row === 0 ? i : i - 10;
    lanPos.push({
      x: row === 0 ? -2.85 + idx * 0.33 : -2.42 + idx * 0.35,
      y: row === 0 ? 0.66 + (idx % 2) * 0.07 : 0.60,
      z: row === 0 ? 1.38 + idx * 0.05 : 2.12 + idx * 0.04,
      phase: i * 0.7,
    });
  }
  group.add(lanInst);

  // ── 9. 22 Instanced Drifting Sakura Petals ──────────────────────────────
  const PETAL_COUNT = 22;
  const petalInst = new THREE.InstancedMesh(sphereGeo(0.036, 6, 4, 0, 0, 0), petalMat, PETAL_COUNT);
  group.add(petalInst);

  const dummy = new THREE.Object3D();
  let toriiWalk = 0;

  function placeToriiTunnel() {
    for (let i = 0; i < TORII_COUNT; i++) {
      const u = i / (TORII_COUNT - 1);
      const p0 = toriiPoint(u);
      const p1 = toriiPoint(Math.min(1, u + 0.02));
      const yaw = Math.atan2(p1.x - p0.x, p1.z - p0.z);
      dummy.position.set(p0.x, p0.y, p0.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      toriiInst.setMatrixAt(i, dummy.matrix);
      toriiCapInst.setMatrixAt(i, dummy.matrix);
    }
    toriiInst.instanceMatrix.needsUpdate = true;
    toriiCapInst.instanceMatrix.needsUpdate = true;
  }

  function updateBamboo(t) {
    for (let i = 0; i < BAMBOO_COUNT; i++) {
      const s = stalks[i];
      dummy.position.set(s.x, 0, s.z);
      dummy.rotation.set(Math.sin(t * 0.85 + s.phase) * 0.038, s.rot, Math.cos(t * 0.72 + s.phase) * 0.035);
      dummy.scale.set(1, s.h, 1);
      dummy.updateMatrix();
      bambooInst.setMatrixAt(i, dummy.matrix);
    }
    bambooInst.instanceMatrix.needsUpdate = true;
  }

  function updateLanterns(t) {
    for (let i = 0; i < LANTERN_COUNT; i++) {
      const l = lanPos[i];
      dummy.position.set(l.x, l.y, l.z);
      dummy.rotation.set(Math.cos(t * 1.3 + l.phase) * 0.055, 0, Math.sin(t * 1.65 + l.phase) * 0.095);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      lanInst.setMatrixAt(i, dummy.matrix);
    }
    lanInst.instanceMatrix.needsUpdate = true;
  }

  function updatePetals(t) {
    for (let i = 0; i < PETAL_COUNT; i++) {
      const seed = i * 1.37;
      const fall = (t * 0.12 + seed) % 1;
      const x = -2.2 + ((i * 73) % 100) / 100 * 4.8 + Math.sin(t * 1.1 + seed) * 0.3;
      const z = -2.2 + ((i * 41) % 100) / 100 * 4.4 + Math.cos(t * 0.85 + seed) * 0.25;
      dummy.position.set(x, 2.8 - fall * 2.65, z);
      dummy.rotation.set(t * 1.3 + seed, t * 0.85 + seed, t * 1.0);
      dummy.scale.set(1.3, 0.32, 0.85);
      dummy.updateMatrix();
      petalInst.setMatrixAt(i, dummy.matrix);
    }
    petalInst.instanceMatrix.needsUpdate = true;
  }

  placeToriiTunnel();
  updateBamboo(0);
  updateLanterns(0);
  updatePetals(0);

  function tunnelCam(walkU) {
    const u = Math.max(0, Math.min(0.62, walkU));
    const p0 = toriiPoint(u);
    const p1 = toriiPoint(Math.min(0.98, u + 0.06));
    const dx = p1.x - p0.x, dz = p1.z - p0.z;
    const len = Math.hypot(dx, dz) || 1;
    // Frame cleanly outside mouth of Fushimi Inari torii corridor so arches + couple read with zero clipping!
    const back = u < 0.04 ? 2.25 : 1.35;
    const side = u < 0.04 ? 0.55 : 0.25;
    const pLook = toriiPoint(Math.min(0.98, u + 0.26));
    return {
      pos: [p0.x - (dx / len) * back - (dz / len) * side, p0.y + 1.02, p0.z - (dz / len) * back + (dx / len) * side],
      target: [pLook.x, pLook.y + 0.62, pLook.z],
    };
  }
  const j11Base = tunnelCam(0);

  const focus = {
    default: { pos: [-0.8, 5.4, 12.2], target: [0.0, 1.3, -0.15], mood: { kind: 'sunset', fog: 0xf0ba88, darkFog: 0x1b1832, lightDir: [0.65, 0.56, 0.54] } },
    j8: { pos: [-4.8, 2.15, 5.8], target: [-1.55, 0.72, 1.35], mood: { kind: 'night', night: true, fog: 0x261d3a, darkFog: 0x14172e, lightDir: [-0.35, 0.62, 0.68] } },
    j9: { pos: [0.85, 4.3, 9.2], target: [-0.25, 1.45, -1.45], mood: { kind: 'dawn', fog: 0xf4cbb8, darkFog: 0x1d1730, lightDir: [0.80, 0.44, 0.42] } },
    j10: { pos: [-6.4, 2.65, 2.5], target: [-2.15, 1.0, -1.55], mood: { kind: 'day', fog: 0xf4d8b4, darkFog: 0x161c2e, lightDir: [0.65, 0.58, 0.50] } },
    j11: { pos: j11Base.pos, target: j11Base.target, mood: { kind: 'sunset', fog: 0xeeaa74, darkFog: 0x221730, lightDir: [0.74, 0.46, 0.48] } },
  };

  const trailAnchors = {
    default: [[-2.4, 0.06, 2.5], [-1.0, 0.06, 2.2], [0.4, 0.06, 2.1], [1.7, 0.06, 1.7]],
    j8: [[-0.4, 0.08, 1.55], [-1.35, 0.08, 1.75], [-2.1, 0.06, 2.55], [-2.9, 0.06, 2.2]],
    j9: [[1.35, 0.06, 0.15], [0.45, 0.06, -0.25], [-0.45, 0.06, 0.15], [-1.35, 0.06, 0.25]],
    j10: [[-1.15, 0.28, 0.62], [-2.3, 0.06, 0.2], [-2.85, 0.06, -0.85], [-2.1, 0.06, -0.95]],
    // Start couple slightly inside the glowing tunnel (u=0.09..0.72) so they frame cleanly under the vermilion arches!
    j11: [0.09, 0.28, 0.50, 0.74].map((u) => { const p = toriiPoint(u); return [p.x, p.y + 0.04, p.z]; }),
  };

  return {
    group,
    focus,
    trailAnchors,
    onDrag(dx) {
      toriiWalk = Math.max(0, Math.min(0.64, toriiWalk - dx * 0.85));
    },
    getCameraOverride(dayId) {
      if (dayId !== 'j11') return null;
      return tunnelCam(toriiWalk);
    },
    update(t) {
      for (let i = 0; i < wPos.count; i++) {
        const x = wPos.getX(i);
        const z = wPos.getZ(i);
        wPos.setY(i, wBaseY[i] + Math.sin(x * 1.6 + t * 1.6) * 0.015 + Math.cos(z * 1.8 - t * 1.2) * 0.010);
      }
      wPos.needsUpdate = true;
      kinkakuRefl.scale.x = 1 + Math.sin(t * 2.0) * 0.02;

      const su = (toriiWalk + 0.18 + ((t * 0.05) % 0.45)) % 0.94;
      const sp = toriiPoint(su);
      spiritOrb.position.set(sp.x, sp.y + 0.64 + Math.sin(t * 3.0) * 0.05, sp.z);

      updateBamboo(t);
      updateLanterns(t);
      updatePetals(t);
    },
    dispose() {
      kit.disposeObject(group);
    },
  };
}
