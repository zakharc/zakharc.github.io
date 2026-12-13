// japan/scenes-tokyo.js — Tokyo & Tokyo Bay Yūyake 3D diorama
// Bevelled warm-washi & soft Japanese colours, smooth landmarks, per-day Yūyake sky moods.

export function build(THREE, kit, { sceneId = 'tokyo' } = {}) {
  const {
    PALETTE, HoloMaterial, InkMaterial, GlowMaterial,
    makeMerged, makeBaseDisc, makeContactShadow, boxGeo, rboxGeo, capsuleGeo, cylGeo, coneGeo, sphereGeo, mergeGeos,
  } = kit;

  const group = new THREE.Group();
  const base = makeBaseDisc(4.9, PALETTE.tokyo);
  group.add(base.group);

  // Soft Yūyake architecture palette: kinari washi, sakura, kaki, ai, vermilion
  const washiMat = HoloMaterial({ base: PALETTE.paper, accent: 0xf4dfcc, iridescence: 0.06, inkRim: 0.32 });
  const aiMat = InkMaterial({ color: 0x353956, darkColor: 0x24223a });
  const fujiBodyMat = HoloMaterial({ base: 0x6f5585, accent: PALETTE.sakura, iridescence: 0.20, inkRim: 0.22 });
  const fujiSnowMat = HoloMaterial({ base: 0xfffdf8, accent: PALETTE.yamabuki, iridescence: 0.26, glow: 0.12, inkRim: 0.16 });
  const towerMat = HoloMaterial({ base: 0xd9483b, accent: PALETTE.yamabuki, iridescence: 0.45, glow: 0.16, inkRim: 0.36 });
  const skytreeMat = HoloMaterial({ base: 0xf2eef6, accent: PALETTE.sakura, iridescence: 0.44, glow: 0.14, inkRim: 0.34 });
  const vermilionMat = HoloMaterial({ base: 0xcf382c, accent: PALETTE.kaki, iridescence: 0.36, glow: 0.12, inkRim: 0.36 });
  const lanternMat = GlowMaterial({ color: 0xe64e3e, opacity: 0.98 });
  const waterMat = HoloMaterial({
    base: 0x5674a8, accent: PALETTE.kaki, iridescence: 0.56, opacity: 0.86, glow: 0.14, inkRim: 0.14, transparent: true,
  });
  const yamanoteMat = HoloMaterial({ base: PALETTE.yamanote, accent: PALETTE.yamabuki, iridescence: 0.24, glow: 0.12, inkRim: 0.28 });
  const orbMat = GlowMaterial({ color: PALETTE.sakura, opacity: 0.94 });
  const signalMat = new THREE.MeshBasicMaterial({ color: 0x6ce3b8 });

  // ── 1. Smooth 32-seg Distant Mount Fuji Backdrop (-0.8, 0, -3.55) ───────
  const fx = -0.8, fz = -3.55;
  const fujiSlope = new THREE.Mesh(cylGeo(0.70, 1.84, 1.32, 32, fx, 0.66, fz), fujiBodyMat);
  const fujiCap = new THREE.Mesh(cylGeo(0.26, 0.70, 0.58, 32, fx, 1.61, fz), fujiSnowMat);
  group.add(fujiSlope, fujiCap);

  // ── 2. Tokyo Tower Warm Vermilion Lattice (-0.7, 0, -0.5) ───────────────
  const tx = -0.7, tz = -0.5;
  const towerGeos = [];
  for (const a of [0.785, 2.356, 3.927, 5.498]) {
    const ca = Math.cos(a), sa = Math.sin(a);
    towerGeos.push(cylGeo(0.072, 0.125, 1.56, 10, tx + ca * 0.46, 0.75, tz + sa * 0.46, sa * 0.25, 0, -ca * 0.25));
    towerGeos.push(cylGeo(0.042, 0.072, 1.38, 10, tx + ca * 0.19, 2.12, tz + sa * 0.19, sa * 0.11, 0, -ca * 0.11));
  }
  towerGeos.push(
    rboxGeo(0.94, 0.09, 0.94, 0.03, tx, 0.68, tz, 0, Math.PI / 4),
    rboxGeo(0.78, 0.22, 0.78, 0.045, tx, 1.52, tz),
    rboxGeo(0.42, 0.16, 0.42, 0.035, tx, 2.76, tz),
    cylGeo(0.022, 0.068, 1.05, 12, tx, 3.35, tz),
    cylGeo(0.011, 0.022, 0.36, 10, tx, 4.02, tz),
  );
  const { mesh: towerMesh } = makeMerged(towerGeos, towerMat, { edges: true, threshold: 35, edgeOpacity: 0.32, stopId: 'j13-07' });
  group.add(towerMesh);

  // ── 3. Smooth 20-seg Tokyo Skytree Lathe (1.85, 0, -1.95) ───────────────
  const sx = 1.85, sz = -1.95;
  const skyPts = [
    [0.46, 0.0], [0.37, 0.5], [0.27, 1.2], [0.21, 1.95],
    [0.32, 2.15], [0.32, 2.38], [0.18, 2.48], [0.14, 3.04],
    [0.22, 3.18], [0.22, 3.34], [0.095, 3.44], [0.048, 4.08], [0.014, 4.52],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const skyGeo = new THREE.LatheGeometry(skyPts, 20);
  skyGeo.translate(sx, 0, sz);
  const skyMesh = new THREE.Mesh(skyGeo, skytreeMat);
  skyMesh.userData.stopId = 'j2-04';
  group.add(skyMesh);

  // Soft baked contact shadows under Tokyo Tower, Skytree & Shibuya Sky
  group.add(
    makeContactShadow(1.05, 1.05, tx, 0.014, tz, 0.22),
    makeContactShadow(0.85, 0.85, sx, 0.014, sz, 0.20),
    makeContactShadow(0.75, 0.75, 1.72, 0.014, 1.18, 0.20),
  );

  // ── 4. Kaminarimon Gate + Nezu Shrine Vermilion Torii ───────────────────
  const kx = -2.25, kz = 1.25;
  const vermGeos = [
    cylGeo(0.085, 0.095, 1.22, 12, kx - 0.56, 0.61, kz),
    cylGeo(0.085, 0.095, 1.22, 12, kx + 0.56, 0.61, kz),
    rboxGeo(1.40, 0.12, 0.25, 0.03, kx, 1.14, kz),
  ];
  for (let i = 0; i < 9; i++) {
    const u = i / 8;
    const ang = -0.3 + u * 0.88;
    const x = -3.05 + u * 0.98;
    const z = -0.25 - Math.sin(u * Math.PI * 0.78) * 1.45;
    const h = 0.68 - u * 0.06;
    const w = 0.38;
    vermGeos.push(
      cylGeo(0.025, 0.03, h, 8, x - Math.cos(ang) * w * 0.5, h * 0.5, z - Math.sin(ang) * w * 0.5),
      cylGeo(0.025, 0.03, h, 8, x + Math.cos(ang) * w * 0.5, h * 0.5, z + Math.sin(ang) * w * 0.5),
      boxGeo(w * 1.38, 0.052, 0.062, x, h + 0.02, z, 0, -ang),
      boxGeo(w * 1.12, 0.034, 0.044, x, h - 0.11, z, 0, -ang),
    );
  }
  const { mesh: vermMesh } = makeMerged(vermGeos, vermilionMat, { edges: false, stopId: 'j13-02' });
  group.add(vermMesh);

  // Kaminarimon giant swaying smooth chōchin lantern
  const lanternPivot = new THREE.Group();
  lanternPivot.position.set(kx, 1.12, kz);
  const lanPts = [
    [0.09, -0.56], [0.22, -0.50], [0.295, -0.34], [0.295, -0.17], [0.21, -0.05], [0.09, 0.0],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const lanGeo = new THREE.LatheGeometry(lanPts, 18);
  const lanMesh = new THREE.Mesh(lanGeo, lanternMat);
  lanMesh.userData.stopId = 'j2-02';
  lanternPivot.add(lanMesh);
  group.add(lanternPivot);

  // ── 5. Bevelled Kinari Washi Landmarks: Tokyo Station & Shibuya Sky ─────
  const archGeos = [
    rboxGeo(1.14, 0.48, 0.40, 0.05, -0.95, 0.24, 1.50),
    cylGeo(0.17, 0.19, 0.20, 14, -1.40, 0.58, 1.50),
    cylGeo(0.17, 0.19, 0.20, 14, -0.50, 0.58, 1.50),
    coneGeo(0.20, 0.22, 14, -1.40, 0.78, 1.50),
    coneGeo(0.20, 0.22, 14, -0.50, 0.78, 1.50),
    rboxGeo(0.74, 1.88, 0.74, 0.07, 1.72, 0.94, 1.18),
    rboxGeo(0.60, 0.13, 0.60, 0.035, 1.72, 1.94, 1.18),
  ];
  const { mesh: archMesh } = makeMerged(archGeos, washiMat, { edges: true, threshold: 36, edgeOpacity: 0.28, stopId: 'j3-08' });
  group.add(archMesh);

  // ── 6. Ai-Sumi Batch: Kaminarimon eaves, Shibuya road pad, Yamanote viaduct
  const scX = 0.52, scZ = 1.85;
  const railR = 4.18;
  const inkGeos = [
    rboxGeo(1.68, 0.16, 0.70, 0.04, kx, 1.30, kz),
    rboxGeo(1.32, 0.17, 0.50, 0.04, kx, 1.45, kz),
    rboxGeo(1.78, 0.045, 1.58, 0.02, scX, 0.02, scZ),
  ];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const x = Math.cos(a) * railR;
    const z = Math.sin(a) * railR;
    inkGeos.push(boxGeo(0.21, 0.065, 1.14, x, 0.38, z, 0, -a));
    if (i % 3 === 0) inkGeos.push(cylGeo(0.04, 0.05, 0.38, 8, x, 0.19, z));
  }
  const { mesh: inkMesh } = makeMerged(inkGeos, aiMat, { edges: false });
  group.add(inkMesh);

  // ── 7. Shibuya Crosswalk Washi Stripes + Rounded Traffic Signal ─────────
  const stripeGeos = [];
  for (let i = -3; i <= 3; i++) {
    stripeGeos.push(boxGeo(0.075, 0.015, 0.46, scX + i * 0.16, 0.048, scZ - 0.48));
    stripeGeos.push(boxGeo(0.075, 0.015, 0.46, scX + i * 0.16, 0.048, scZ + 0.48));
    stripeGeos.push(boxGeo(0.46, 0.015, 0.075, scX - 0.56, 0.048, scZ + i * 0.145));
    stripeGeos.push(boxGeo(0.46, 0.015, 0.075, scX + 0.56, 0.048, scZ + i * 0.145));
    stripeGeos.push(boxGeo(0.065, 0.015, 0.38, scX + i * 0.145, 0.05, scZ + i * 0.125, 0, -0.78));
  }
  const { mesh: stripeMesh } = makeMerged(stripeGeos, washiMat, { edges: false, stopId: 'j3-06' });
  group.add(stripeMesh);

  const signalMesh = new THREE.Mesh(sphereGeo(0.068, 10, 8), signalMat);
  signalMesh.position.set(scX + 0.8, 0.56, scZ - 0.65);
  group.add(signalMesh);

  // ── 8. Tokyo Bay, Rainbow Bridge & teamLab Orbs (j12 / tokyo-bay) ───────
  const bayGeo = new THREE.CylinderGeometry(1.9, 1.9, 0.05, 32, 1, false, -0.8, 2.2);
  bayGeo.translate(2.25, 0.025, 0.45);
  const bayMesh = new THREE.Mesh(bayGeo, waterMat);
  bayMesh.userData.stopId = 'j12-07';
  group.add(bayMesh);

  const bx = 2.75, bz = -0.15;
  const brGeos = [
    rboxGeo(0.24, 0.08, 2.45, 0.025, bx, 0.56, bz, 0, 0.24),
    cylGeo(0.038, 0.042, 1.24, 8, bx - 0.1, 0.62, bz - 0.54),
    cylGeo(0.038, 0.042, 1.24, 8, bx + 0.1, 0.62, bz - 0.54),
    boxGeo(0.28, 0.065, 0.07, bx, 1.12, bz - 0.54),
    boxGeo(0.28, 0.055, 0.07, bx, 0.84, bz - 0.54),
    cylGeo(0.038, 0.042, 1.24, 8, bx - 0.1, 0.62, bz + 0.54),
    cylGeo(0.038, 0.042, 1.24, 8, bx + 0.1, 0.62, bz + 0.54),
    boxGeo(0.28, 0.065, 0.07, bx, 1.12, bz + 0.54),
    boxGeo(0.28, 0.055, 0.07, bx, 0.84, bz + 0.54),
  ];
  for (let i = -4; i <= 4; i++) {
    const zOff = i * 0.125;
    const h = 0.64 + (i * i) / 16 * 0.48;
    brGeos.push(cylGeo(0.014, 0.014, h - 0.56, 5, bx, (h + 0.56) * 0.5, bz + zOff));
  }
  const { mesh: bridgeMesh } = makeMerged(brGeos, skytreeMat, { edges: false, stopId: 'j12-11' });
  group.add(bridgeMesh);

  const orbInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.145, 16, 12), orbMat, 8);
  orbInst.userData.stopId = 'j12-10';
  const orbCenters = [
    [3.1, 0.34, 0.98, 0.95], [3.45, 0.46, 0.68, 1.2], [2.82, 0.38, 1.38, 0.8], [3.28, 0.48, 1.48, 1.05],
    [2.52, 0.32, 1.72, 0.82], [3.62, 0.36, 1.12, 0.92], [3.0, 0.6, 1.15, 0.68], [2.72, 0.42, 0.78, 0.88],
  ];
  group.add(orbInst);

  // ── 9. 120 Instanced Rounded Shibuya Scramble Walkers (1 draw call!) ────
  const WALKER_COUNT = 120;
  const walkerGeo = mergeGeos([
    cylGeo(0.019, 0.022, 0.095, 6, 0, 0.048, 0),
    sphereGeo(0.021, 6, 4, 0, 0.115, 0),
  ]);
  const walkerMat = HoloMaterial({ base: 0x3b3054, accent: PALETTE.sakura, iridescence: 0.25, inkRim: 0.22 });
  const walkerInst = new THREE.InstancedMesh(walkerGeo, walkerMat, WALKER_COUNT);
  walkerInst.userData.stopId = 'j3-06';

  const walkers = [];
  for (let i = 0; i < WALKER_COUNT; i++) {
    walkers.push({
      stream: i % 5,
      lane: ((i * 37) % 100) / 100 - 0.5,
      phase: ((i * 53) % 100) / 100,
      speed: 0.78 + ((i * 19) % 10) * 0.045,
    });
  }
  group.add(walkerInst);

  // ── 10. Bevelled Green Yamanote Loop Train (4 instanced cars, 1 draw!) ──
  const trainInst = new THREE.InstancedMesh(rboxGeo(0.18, 0.145, 0.54, 0.036, 0, 0.072, 0), yamanoteMat, 4);
  trainInst.userData.stopId = 'j1-08';
  group.add(trainInst);

  const dummy = new THREE.Object3D();

  function updateWalkers(t) {
    const cyc = t % 8.0;
    const green = cyc < 5.2;
    signalMat.color.setHex(green ? 0x6ce3b8 : 0xe85a50);
    const wave = green ? Math.min(1, cyc / 4.6) : 0;

    for (let i = 0; i < WALKER_COUNT; i++) {
      const w = walkers[i];
      const p = green ? (w.phase * 0.35 + wave * w.speed) % 1 : w.phase * 0.14;
      const s = p * 1.34 - 0.67;
      const l = w.lane * 0.74;
      let x = scX, z = scZ, yaw = 0;
      if (w.stream === 0) { x = scX + l * 0.75; z = scZ + s; yaw = 0; }
      else if (w.stream === 1) { x = scX + l * 0.75; z = scZ - s; yaw = Math.PI; }
      else if (w.stream === 2) { x = scX + s; z = scZ + l * 0.72; yaw = Math.PI / 2; }
      else if (w.stream === 3) { x = scX - s; z = scZ + l * 0.72; yaw = -Math.PI / 2; }
      else { x = scX + s * 0.78 + l * 0.22; z = scZ + s * 0.72 - l * 0.22; yaw = 0.78; }

      const bob = green ? Math.abs(Math.sin(t * 9.0 + i)) * 0.022 : 0;
      dummy.position.set(x, 0.045 + bob, z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      walkerInst.setMatrixAt(i, dummy.matrix);
    }
    walkerInst.instanceMatrix.needsUpdate = true;
  }

  function updateTrain(t) {
    const baseAngle = t * 0.34;
    for (let i = 0; i < 4; i++) {
      const a = baseAngle - i * 0.136;
      dummy.position.set(Math.cos(a) * railR, 0.42, Math.sin(a) * railR);
      dummy.rotation.set(0, -a, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      trainInst.setMatrixAt(i, dummy.matrix);
    }
    trainInst.instanceMatrix.needsUpdate = true;
  }

  function updateOrbs(t) {
    for (let i = 0; i < orbCenters.length; i++) {
      const [ox, oy, oz, sc] = orbCenters[i];
      dummy.position.set(ox, oy + Math.sin(t * 1.4 + i * 1.1) * 0.09, oz);
      dummy.rotation.set(0, t * 0.35 + i, 0);
      dummy.scale.setScalar(sc * (0.94 + Math.sin(t * 1.9 + i) * 0.06));
      dummy.updateMatrix();
      orbInst.setMatrixAt(i, dummy.matrix);
    }
    orbInst.instanceMatrix.needsUpdate = true;
  }

  updateWalkers(1.4);
  updateTrain(0);
  updateOrbs(0);

  const focus = {
    default: sceneId === 'tokyo-bay'
      ? { pos: [6.8, 2.35, 4.4], target: [2.15, 0.85, 0.3], mood: { kind: 'sunset', fog: 0xe69f78, darkFog: 0x161932, lightDir: [-0.55, 0.44, 0.65] } }
      : { pos: [-2.6, 5.1, 13.0], target: [-0.15, 1.65, -0.1], mood: { kind: 'day', fog: 0xf4d2b4, darkFog: 0x1b1933, lightDir: [0.68, 0.56, 0.55] } },
    j1: { pos: [-2.6, 5.1, 13.0], target: [-0.15, 1.65, -0.1], mood: { kind: 'day', fog: 0xf4d2b4, darkFog: 0x1b1933, lightDir: [0.68, 0.56, 0.55] } },
    j2: { pos: [-5.6, 2.25, 6.2], target: [0.05, 1.95, -0.55], mood: { kind: 'dawn', fog: 0xf5d4be, darkFog: 0x201834, lightDir: [0.82, 0.42, 0.38] } },
    j3: { pos: [3.2, 5.4, 6.0], target: [0.5, 0.55, 1.55], mood: { kind: 'sunset', fog: 0xec9e6c, darkFog: 0x241936, lightDir: [-0.82, 0.36, 0.48] } },
    j12: { pos: [7.4, 2.75, 5.0], target: [2.1, 1.05, 0.25], mood: { kind: 'sunset', fog: 0xe69f78, darkFog: 0x161932, lightDir: [-0.55, 0.44, 0.65] } },
    'tokyo-bay': { pos: [7.4, 2.75, 5.0], target: [2.1, 1.05, 0.25], mood: { kind: 'sunset', fog: 0xe69f78, darkFog: 0x161932, lightDir: [-0.55, 0.44, 0.65] } },
    j13: { pos: [-5.4, 2.65, 5.1], target: [-0.85, 2.05, -0.45], mood: { kind: 'night', night: true, fog: 0x241d38, darkFog: 0x141830, lightDir: [-0.35, 0.65, 0.62] } },
  };

  const trailAnchors = {
    default: [[-2.1, 0.06, 2.45], [-1.1, 0.06, 2.0], [0.1, 0.06, 1.65], [1.2, 0.06, 1.75]],
    j1: [[-2.15, 0.06, 2.55], [-1.25, 0.06, 2.15], [-0.35, 0.06, 1.3], [-0.15, 0.06, 0.35]],
    j2: [[-2.85, 0.06, 2.25], [-2.1, 0.06, 1.85], [-0.65, 0.06, 0.85], [1.1, 0.06, -0.75]],
    j3: [[-1.05, 0.06, 2.85], [-0.1, 0.06, 2.25], [0.55, 0.06, 1.82], [1.35, 0.06, 2.05]],
    j12: [[1.45, 0.06, 2.5], [2.25, 0.06, 1.95], [3.05, 0.06, 1.25], [3.35, 0.06, 0.25]],
    'tokyo-bay': [[1.45, 0.06, 2.5], [2.25, 0.06, 1.95], [3.05, 0.06, 1.25], [3.35, 0.06, 0.25]],
    j13: [[-3.35, 0.06, 0.5], [-2.4, 0.06, -0.45], [-1.45, 0.06, 0.35], [-0.35, 0.06, 0.7]],
  };

  return {
    group,
    focus,
    trailAnchors,
    update(t) {
      lanternPivot.rotation.z = Math.sin(t * 1.55) * 0.08;
      lanternPivot.rotation.x = Math.cos(t * 1.15) * 0.035;
      updateWalkers(t);
      updateTrain(t);
      updateOrbs(t);
    },
    dispose() {
      kit.disposeObject(group);
    },
  };
}
