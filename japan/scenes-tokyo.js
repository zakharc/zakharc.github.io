// japan/scenes-tokyo.js — Tokyo & Tokyo Bay holographic ukiyo-e 3D diorama
// Covers j1 (Ginza/Station), j2 (Sensō-ji/Skytree), j3 (Shibuya Sky/Scramble),
// j12 / tokyo-bay (Rainbow Bridge/teamLab), j13 (Nezu torii/Tokyo Tower).

export function build(THREE, kit, { sceneId = 'tokyo' } = {}) {
  const {
    PALETTE, HoloMaterial, InkMaterial, GlowMaterial,
    makeMerged, makeBaseDisc, boxGeo, cylGeo, coneGeo, place, mergeGeos, inkEdges,
  } = kit;

  const group = new THREE.Group();
  const base = makeBaseDisc(5.5, PALETTE.tokyo);
  group.add(base.group);

  // Shared materials
  const paperMat = HoloMaterial({ base: 0xf9f9fc, accent: PALETTE.lilac, iridescence: 0.34, inkRim: 0.6 });
  const inkMat = InkMaterial({ color: PALETTE.ink, darkColor: 0x223059 });
  const towerMat = HoloMaterial({ base: 0xff7b9c, accent: PALETTE.peach, iridescence: 0.58, glow: 0.14, inkRim: 0.55 });
  const skytreeMat = HoloMaterial({ base: 0xdbe6ff, accent: PALETTE.mint, iridescence: 0.72, glow: 0.12, inkRim: 0.55 });
  const vermilionMat = HoloMaterial({ base: 0xe84c5c, accent: PALETTE.sakura, iridescence: 0.48, glow: 0.1, inkRim: 0.5 });
  const waterMat = HoloMaterial({
    base: 0x9ff3e0, accent: PALETTE.lilac, iridescence: 0.76, opacity: 0.84, glow: 0.16, inkRim: 0.2, transparent: true,
  });
  const lanternMat = GlowMaterial({ color: 0xff6b8b, opacity: 0.96 });
  const yamanoteMat = HoloMaterial({ base: PALETTE.yamanote, accent: PALETTE.mint, iridescence: 0.42, glow: 0.18, inkRim: 0.45 });
  const orbMat = GlowMaterial({ color: PALETTE.lilac, opacity: 0.92 });
  const signalMat = new THREE.MeshBasicMaterial({ color: 0x9ff3e0 });

  // ── 1. Tokyo Tower Lattice (-0.65, 0, -0.55) ─────────────────────────────
  const tx = -0.65, tz = -0.55;
  const towerGeos = [];
  const legAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
  for (const a of legAngles) {
    const ca = Math.cos(a), sa = Math.sin(a);
    // Lower flared leg
    towerGeos.push(cylGeo(0.085, 0.14, 1.75, 6, tx + ca * 0.52, 0.84, tz + sa * 0.52, sa * 0.26, 0, -ca * 0.26));
    // Upper converging leg
    towerGeos.push(cylGeo(0.05, 0.085, 1.55, 6, tx + ca * 0.22, 2.38, tz + sa * 0.22, sa * 0.11, 0, -ca * 0.11));
  }
  // Cross-bracing rings & observation decks
  towerGeos.push(
    boxGeo(1.06, 0.1, 1.06, tx, 0.76, tz, 0, Math.PI / 4),
    boxGeo(0.86, 0.26, 0.86, tx, 1.72, tz),
    boxGeo(0.46, 0.18, 0.46, tx, 3.12, tz),
    cylGeo(0.025, 0.08, 1.25, 8, tx, 3.82, tz),
    cylGeo(0.012, 0.024, 0.42, 6, tx, 4.62, tz),
  );
  const { mesh: towerMesh } = makeMerged(towerGeos, towerMat, { threshold: 20, stopId: 'j13-07' });
  group.add(towerMesh);

  // ── 2. Tokyo Skytree Lathe (2.15, 0, -2.05) ──────────────────────────────
  const sx = 2.15, sz = -2.05;
  const skyPts = [
    [0.52, 0.0], [0.42, 0.55], [0.31, 1.35], [0.24, 2.25],
    [0.36, 2.48], [0.36, 2.74], [0.21, 2.86], [0.16, 3.52],
    [0.25, 3.68], [0.25, 3.86], [0.11, 3.96], [0.055, 4.72], [0.015, 5.28],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const skyGeo = new THREE.LatheGeometry(skyPts, 12);
  skyGeo.translate(sx, 0, sz);
  const skyMesh = new THREE.Mesh(skyGeo, skytreeMat);
  skyMesh.userData.stopId = 'j2-04';
  skyMesh.add(inkEdges(skyGeo, 18, PALETTE.ink, 0.75));
  group.add(skyMesh);

  // ── 3. Vermilion Group: Kaminarimon pillars + Nezu Shrine torii tunnel ───
  const vermGeos = [];
  // Kaminarimon gate frame (-2.55, 0, 1.35)
  const kx = -2.55, kz = 1.35;
  vermGeos.push(
    cylGeo(0.085, 0.095, 1.25, 8, kx - 0.58, 0.625, kz),
    cylGeo(0.085, 0.095, 1.25, 8, kx + 0.58, 0.625, kz),
    boxGeo(1.42, 0.11, 0.24, kx, 1.16, kz),
  );
  // Nezu Shrine curved torii tunnel (11 arches curving from -3.55,-0.55 toward -2.55,-1.95)
  for (let i = 0; i < 11; i++) {
    const u = i / 10;
    const ang = -0.35 + u * 0.95;
    const x = -3.45 + u * 1.15;
    const z = -0.25 - Math.sin(u * Math.PI * 0.78) * 1.75;
    const h = 0.74 - u * 0.08;
    const w = 0.42;
    vermGeos.push(
      cylGeo(0.028, 0.032, h, 6, x - Math.cos(ang) * w * 0.5, h * 0.5, z - Math.sin(ang) * w * 0.5),
      cylGeo(0.028, 0.032, h, 6, x + Math.cos(ang) * w * 0.5, h * 0.5, z + Math.sin(ang) * w * 0.5),
      boxGeo(w * 1.36, 0.055, 0.065, x, h + 0.02, z, 0, -ang),
      boxGeo(w * 1.12, 0.035, 0.045, x, h - 0.12, z, 0, -ang),
    );
  }
  const { mesh: vermMesh } = makeMerged(vermGeos, vermilionMat, { threshold: 25, stopId: 'j13-02' });
  group.add(vermMesh);

  // Kaminarimon giant swaying lantern
  const lanternPivot = new THREE.Group();
  lanternPivot.position.set(kx, 1.14, kz);
  const lanPts = [
    [0.09, -0.58], [0.22, -0.52], [0.29, -0.36], [0.29, -0.18], [0.21, -0.05], [0.09, 0.0],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const lanGeo = new THREE.LatheGeometry(lanPts, 12);
  const lanMesh = new THREE.Mesh(lanGeo, lanternMat);
  lanMesh.userData.stopId = 'j2-02';
  lanMesh.add(inkEdges(lanGeo, 20, PALETTE.ink, 0.72));
  lanternPivot.add(lanMesh);
  group.add(lanternPivot);

  // ── 4. Paper / Holo Architecture: Ginza, Tokyo Station, Shibuya Sky, Fuji snow, Clouds
  const archGeos = [];
  // Tokyo Station Marunouchi domes & wings (-1.05, 0, 1.65)
  archGeos.push(
    boxGeo(1.18, 0.52, 0.42, -1.05, 0.26, 1.65),
    cylGeo(0.18, 0.2, 0.22, 10, -1.52, 0.62, 1.65),
    cylGeo(0.18, 0.2, 0.22, 10, -0.58, 0.62, 1.65),
    coneGeo(0.21, 0.24, 10, -1.52, 0.84, 1.65),
    coneGeo(0.21, 0.24, 10, -0.58, 0.84, 1.65),
  );
  // Ginza minimalist towers beside station
  archGeos.push(
    boxGeo(0.46, 1.18, 0.46, -1.78, 0.59, 0.55),
    boxGeo(0.42, 0.88, 0.42, -1.25, 0.44, 0.42),
  );
  // Shibuya Sky glass observation tower (1.92, 0, 1.32) + neighbor towers
  archGeos.push(
    boxGeo(0.76, 2.08, 0.76, 1.92, 1.04, 1.32),
    boxGeo(0.62, 0.14, 0.62, 1.92, 2.14, 1.32), // rooftop sky deck rim
    boxGeo(0.48, 1.36, 0.48, 1.24, 0.68, 0.62),
    boxGeo(0.52, 1.12, 0.46, 2.54, 0.56, 0.65),
  );
  // Mount Fuji snow cap (-1.2, 0, -3.55)
  archGeos.push(
    place(new THREE.CylinderGeometry(0.32, 0.82, 0.74, 16), -1.2, 1.96, -3.55),
  );
  const { mesh: archMesh } = makeMerged(archGeos, paperMat, { threshold: 22, stopId: 'j3-08' });
  group.add(archMesh);

  // ── 5. Prussian Ink Batch: Fuji body, Kaminarimon roof, Shibuya road pad ─
  const inkGeos = [];
  // Fuji mountain slope
  inkGeos.push(cylGeo(0.82, 1.95, 1.62, 16, -1.2, 0.81, -3.55));
  // Kaminarimon curved eaves
  inkGeos.push(
    boxGeo(1.72, 0.16, 0.72, kx, 1.32, kz),
    boxGeo(1.36, 0.18, 0.52, kx, 1.48, kz),
  );
  // Shibuya scramble intersection dark pad (0.58, 0, 2.15)
  const scX = 0.58, scZ = 2.15;
  inkGeos.push(boxGeo(1.92, 0.04, 1.72, scX, 0.02, scZ));
  // Elevated Yamanote viaduct rail bed ring (16 clean segments)
  const railR = 4.68;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const x = Math.cos(a) * railR;
    const z = Math.sin(a) * railR;
    inkGeos.push(boxGeo(0.24, 0.07, 1.28, x, 0.42, z, 0, -a));
    if (i % 3 === 0) inkGeos.push(cylGeo(0.045, 0.055, 0.42, 6, x, 0.21, z));
  }
  const { mesh: inkMesh } = makeMerged(inkGeos, inkMat, { edges: true, threshold: 28, edgeColor: PALETTE.ink });
  group.add(inkMesh);

  // ── 6. Shibuya Crosswalk White Stripes + Traffic Signal ──────────────────
  const stripeGeos = [];
  for (let i = -3; i <= 3; i++) {
    stripeGeos.push(boxGeo(0.08, 0.015, 0.52, scX + i * 0.18, 0.048, scZ - 0.54));
    stripeGeos.push(boxGeo(0.08, 0.015, 0.52, scX + i * 0.18, 0.048, scZ + 0.54));
    stripeGeos.push(boxGeo(0.52, 0.015, 0.08, scX - 0.62, 0.048, scZ + i * 0.16));
    stripeGeos.push(boxGeo(0.52, 0.015, 0.08, scX + 0.62, 0.048, scZ + i * 0.16));
  }
  // Diagonal scramble zebra
  for (let i = -3; i <= 3; i++) {
    stripeGeos.push(boxGeo(0.07, 0.015, 0.42, scX + i * 0.16, 0.05, scZ + i * 0.14, 0, -0.78));
  }
  const { mesh: stripeMesh } = makeMerged(stripeGeos, paperMat, { edges: false, stopId: 'j3-06' });
  group.add(stripeMesh);

  const signalGeo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
  const signalMesh = new THREE.Mesh(signalGeo, signalMat);
  signalMesh.position.set(scX + 0.88, 0.62, scZ - 0.72);
  group.add(signalMesh);

  // ── 7. Tokyo Bay, Rainbow Bridge & teamLab Planets Orbs (j12 / tokyo-bay)
  const bayGeo = new THREE.CylinderGeometry(2.15, 2.15, 0.05, 24, 1, false, -0.8, 2.2);
  bayGeo.translate(2.55, 0.025, 0.55);
  const bayMesh = new THREE.Mesh(bayGeo, waterMat);
  bayMesh.userData.stopId = 'j12-07';
  group.add(bayMesh);

  // Rainbow Bridge deck + twin H-pylons + catenary cables spanning right-back to right-front
  const brGeos = [];
  const bx = 3.15, bz = -0.15;
  brGeos.push(
    boxGeo(0.28, 0.09, 2.75, bx, 0.62, bz, 0, 0.24),
    // North & South towers
    boxGeo(0.08, 1.38, 0.08, bx - 0.12, 0.69, bz - 0.62),
    boxGeo(0.08, 1.38, 0.08, bx + 0.12, 0.69, bz - 0.62),
    boxGeo(0.32, 0.08, 0.08, bx, 1.24, bz - 0.62),
    boxGeo(0.32, 0.07, 0.08, bx, 0.94, bz - 0.62),
    boxGeo(0.08, 1.38, 0.08, bx - 0.12, 0.69, bz + 0.62),
    boxGeo(0.08, 1.38, 0.08, bx + 0.12, 0.69, bz + 0.62),
    boxGeo(0.32, 0.08, 0.08, bx, 1.24, bz + 0.62),
    boxGeo(0.32, 0.07, 0.08, bx, 0.94, bz + 0.62),
  );
  // Suspension cable chords
  for (let i = -4; i <= 4; i++) {
    const zOff = i * 0.14;
    const h = 0.72 + (i * i) / 16 * 0.55;
    brGeos.push(boxGeo(0.03, h - 0.62, 0.03, bx, (h + 0.62) * 0.5, bz + zOff));
  }
  const { mesh: bridgeMesh } = makeMerged(brGeos, skytreeMat, { threshold: 25, stopId: 'j12-11' });
  group.add(bridgeMesh);

  // teamLab Planets floating holo orbs (8 instanced spheres)
  const orbGeo = new THREE.SphereGeometry(0.16, 12, 10);
  const orbInst = new THREE.InstancedMesh(orbGeo, orbMat, 8);
  orbInst.userData.stopId = 'j12-10';
  const orbCenters = [
    [3.55, 0.36, 1.15, 0.9], [3.95, 0.48, 0.85, 1.2], [3.25, 0.42, 1.55, 0.75], [3.75, 0.52, 1.68, 1.05],
    [2.85, 0.34, 1.95, 0.8], [4.15, 0.38, 1.32, 0.9], [3.42, 0.64, 1.32, 0.65], [3.08, 0.44, 0.92, 0.85],
  ];
  group.add(orbInst);

  // ── 8. 120 Instanced Shibuya Scramble Walkers (1 draw call!) ─────────────
  const WALKER_COUNT = 120;
  const walkerGeo = mergeGeos([
    boxGeo(0.048, 0.11, 0.042, 0, 0.055, 0),
    boxGeo(0.038, 0.038, 0.038, 0, 0.132, 0),
  ]);
  const walkerMat = HoloMaterial({ base: PALETTE.ink, accent: PALETTE.sakura, iridescence: 0.45, inkRim: 0.25 });
  const walkerInst = new THREE.InstancedMesh(walkerGeo, walkerMat, WALKER_COUNT);
  walkerInst.userData.stopId = 'j3-06';

  const walkers = [];
  for (let i = 0; i < WALKER_COUNT; i++) {
    const stream = i % 5; // 0:N-S, 1:S-N, 2:E-W, 3:W-E, 4:diagonal
    const lane = ((i * 37) % 100) / 100 - 0.5;
    const phase = ((i * 53) % 100) / 100;
    const speed = 0.78 + ((i * 19) % 10) * 0.045;
    walkers.push({ stream, lane, phase, speed });
  }
  group.add(walkerInst);

  // ── 9. Green Yamanote Loop Train (4 instanced cars, 1 draw call!) ────────
  const carGeo = boxGeo(0.18, 0.15, 0.56, 0, 0.075, 0);
  const trainInst = new THREE.InstancedMesh(carGeo, yamanoteMat, 4);
  trainInst.userData.stopId = 'j1-08';
  group.add(trainInst);

  const dummy = new THREE.Object3D();

  function updateWalkers(t) {
    // 8s traffic cycle: 0..5.2s GREEN surge, 5.2..8s RED gather at curbs
    const cyc = t % 8.0;
    const green = cyc < 5.2;
    signalMat.color.setHex(green ? 0x62f5c8 : 0xff6b8b);
    const wave = green ? Math.min(1, cyc / 4.6) : 0;

    for (let i = 0; i < WALKER_COUNT; i++) {
      const w = walkers[i];
      let p = green
        ? (w.phase * 0.35 + wave * w.speed) % 1
        : (w.phase * 0.14); // waiting bunched near curb
      const s = p * 1.48 - 0.74;
      const l = w.lane * 0.82;
      let x = scX, z = scZ, yaw = 0;
      if (w.stream === 0) { x = scX + l * 0.75; z = scZ + s; yaw = 0; }
      else if (w.stream === 1) { x = scX + l * 0.75; z = scZ - s; yaw = Math.PI; }
      else if (w.stream === 2) { x = scX + s; z = scZ + l * 0.72; yaw = Math.PI / 2; }
      else if (w.stream === 3) { x = scX - s; z = scZ + l * 0.72; yaw = -Math.PI / 2; }
      else { x = scX + s * 0.78 + l * 0.25; z = scZ + s * 0.72 - l * 0.25; yaw = 0.78; }

      const bob = green ? Math.abs(Math.sin(t * 9.5 + i)) * 0.025 : 0;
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
      const a = baseAngle - i * 0.132;
      const x = Math.cos(a) * railR;
      const z = Math.sin(a) * railR;
      dummy.position.set(x, 0.455, z);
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
      dummy.position.set(ox, oy + Math.sin(t * 1.4 + i * 1.1) * 0.11, oz);
      dummy.rotation.set(0, t * 0.4 + i, 0);
      dummy.scale.setScalar(sc * (0.94 + Math.sin(t * 2 + i) * 0.06));
      dummy.updateMatrix();
      orbInst.setMatrixAt(i, dummy.matrix);
    }
    orbInst.instanceMatrix.needsUpdate = true;
  }

  updateWalkers(1.2);
  updateTrain(0);
  updateOrbs(0);

  const focus = {
    default: sceneId === 'tokyo-bay'
      ? { pos: [8.4, 4.3, 6.4], target: [2.4, 1.0, 0.4] }
      : { pos: [-1.2, 6.2, 13.0], target: [0.0, 1.9, -0.1] },
    j1: { pos: [-2.4, 5.8, 12.6], target: [-0.3, 1.75, 0.2] },      // Ginza / Tokyo Station + Tower overview
    j2: { pos: [-6.8, 5.5, 9.0], target: [0.0, 2.15, -0.5] },       // Kaminarimon & Skytree
    j3: { pos: [3.8, 5.4, 10.6], target: [0.75, 1.35, 1.35] },      // Shibuya Scramble & Sky
    j12: { pos: [8.4, 4.3, 6.4], target: [2.4, 1.0, 0.4] },         // Tokyo Bay / Rainbow Bridge / teamLab
    'tokyo-bay': { pos: [8.4, 4.3, 6.4], target: [2.4, 1.0, 0.4] },
    j13: { pos: [-7.0, 5.6, 7.2], target: [-1.2, 1.9, -0.5] },      // Nezu torii + Tokyo Tower
  };

  return {
    group,
    focus,
    update(t) {
      lanternPivot.rotation.z = Math.sin(t * 1.65) * 0.085;
      lanternPivot.rotation.x = Math.cos(t * 1.2) * 0.04;
      updateWalkers(t);
      updateTrain(t);
      updateOrbs(t);
    },
    dispose() {
      kit.disposeObject(group);
    },
  };
}
