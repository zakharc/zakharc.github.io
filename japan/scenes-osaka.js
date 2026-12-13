// japan/scenes-osaka.js — Osaka Yūyake 3D diorama
// Bevelled warm-washi & sunset-lit architecture, glowing Dōtonbori canal, Osaka Castle, Umeda Sky & Tsūtenkaku.

export function build(THREE, kit) {
  const {
    PALETTE, HoloMaterial, GlowMaterial,
    makeMerged, makeBaseDisc, makeContactShadow, boxGeo, rboxGeo, capsuleGeo, cylGeo, coneGeo, sphereGeo, mergeGeos,
  } = kit;

  const group = new THREE.Group();
  const base = makeBaseDisc(4.85, PALETTE.osaka);
  group.add(base.group);

  // Soft Yūyake palette: warm kinari washi, blush sakura, kaki coral, ai indigo, verdigris & yamabuki neon
  const washiMat = HoloMaterial({ base: PALETTE.paper, accent: 0xf3dfd0, iridescence: 0.06, inkRim: 0.34 });
  const blushWallMat = HoloMaterial({ base: 0xf4d2d6, accent: PALETTE.peach, iridescence: 0.14, inkRim: 0.34 });
  const aiStoneMat = HoloMaterial({ base: 0x3b4466, accent: PALETTE.murasaki, iridescence: 0.12, inkRim: 0.32 });
  const castleRoofMat = HoloMaterial({ base: 0x62b59c, accent: PALETTE.yamabuki, iridescence: 0.42, glow: 0.12, inkRim: 0.36 });
  const coralMat = HoloMaterial({ base: 0xe6583e, accent: PALETTE.yamabuki, iridescence: 0.44, glow: 0.18, inkRim: 0.36 });
  const runnerMat = GlowMaterial({ color: PALETTE.yamabuki, opacity: 0.98 });
  const billboardBgMat = HoloMaterial({ base: 0x2c4284, accent: PALETTE.murasaki, iridescence: 0.52, glow: 0.28, inkRim: 0.30 });
  const neonMat = GlowMaterial({ color: 0xf6c555, opacity: 0.96 });
  const waterMat = HoloMaterial({
    base: 0x3a4d84, accent: PALETTE.kaki, iridescence: 0.56, opacity: 0.88, glow: 0.16, inkRim: 0.15, transparent: true,
  });
  const towerMat = HoloMaterial({ base: 0xe86b68, accent: PALETTE.yamabuki, iridescence: 0.48, glow: 0.18, inkRim: 0.36 });

  // ── 1. Animated Sunset-Reflective Dōtonbori Canal ────────────────────────
  const canalGeo = new THREE.PlaneGeometry(6.4, 1.32, 24, 5);
  canalGeo.rotateX(-Math.PI / 2);
  canalGeo.translate(0, 0.055, 1.5);
  const canalPos = canalGeo.attributes.position;
  const canalBaseY = new Float32Array(canalPos.count);
  for (let i = 0; i < canalPos.count; i++) canalBaseY[i] = canalPos.getY(i);
  const canalMesh = new THREE.Mesh(canalGeo, waterMat);
  canalMesh.userData.stopId = 'j4-10';
  group.add(canalMesh);

  // ── 2. Bevelled Kinari Washi Architecture: Castle tiers, Umeda Sky, Ebisu bridge
  const cx = 1.68, cz = -1.85;
  const ux = -2.42, uz = 0.42;
  const archGeos = [
    rboxGeo(1.42, 0.48, 1.42, 0.055, cx, 1.06, cz),
    rboxGeo(1.14, 0.42, 1.14, 0.05, cx, 1.56, cz),
    rboxGeo(0.88, 0.36, 0.88, 0.045, cx, 2.02, cz),
    rboxGeo(0.64, 0.32, 0.64, 0.04, cx, 2.42, cz),
    rboxGeo(0.50, 2.24, 0.66, 0.06, ux - 0.52, 1.12, uz),
    rboxGeo(0.50, 2.24, 0.66, 0.06, ux + 0.52, 1.12, uz),
    capsuleGeo(0.042, 0.82, 3, 8, ux, 1.92, uz + 0.08, 0, 0, Math.PI / 2 + 0.32),
    capsuleGeo(0.042, 0.82, 3, 8, ux, 1.92, uz - 0.08, 0, 0, Math.PI / 2 - 0.32),
    rboxGeo(0.74, 0.10, 1.58, 0.03, -0.32, 0.30, 1.50),
    rboxGeo(0.06, 0.16, 1.56, 0.02, -0.66, 0.41, 1.50),
    rboxGeo(0.06, 0.16, 1.56, 0.02, 0.02, 0.41, 1.50),
  ];
  const { mesh: archMesh } = makeMerged(archGeos, washiMat, { edges: true, threshold: 36, edgeOpacity: 0.30, stopId: 'j5-10' });
  group.add(archMesh);

  // Soft sakura-blush bevelled Dōtonbori canal facades (replaces flat grey boxes!)
  const { mesh: facadeMesh } = makeMerged([
    rboxGeo(1.30, 1.48, 0.74, 0.07, -0.32, 0.74, -0.14),
    rboxGeo(1.22, 1.34, 0.72, 0.07, 1.38, 0.67, -0.06),
  ], blushWallMat, { edges: false, stopId: 'j4-10' });
  group.add(facadeMesh);

  // Soft baked contact shadows under hero structures
  group.add(
    makeContactShadow(1.55, 1.55, cx, 0.014, cz, 0.24),
    makeContactShadow(1.15, 0.85, ux, 0.014, uz, 0.22),
  );

  // ── 3. Ai-Indigo Stone Batch: Castle Ishigaki foundation & Bevelled Canal Quays
  const inkGeos = [
    cylGeo(1.1, 1.52, 0.84, 4, cx, 0.42, cz, 0, Math.PI / 4),
    rboxGeo(6.3, 0.20, 0.28, 0.035, 0, 0.10, 0.74),
    rboxGeo(5.7, 0.20, 0.28, 0.035, 0, 0.10, 2.24),
    rboxGeo(0.68, 0.24, 0.16, 0.03, -0.32, 0.15, 0.86),
    rboxGeo(0.68, 0.24, 0.16, 0.03, -0.32, 0.15, 2.12),
  ];
  const { mesh: inkMesh } = makeMerged(inkGeos, aiStoneMat, { edges: false, stopId: 'j5-02' });
  group.add(inkMesh);

  // ── 4. Verdigris-Matcha Castle Roofs + Smooth Umeda Floating Garden Ring ─
  const roofGeos = [];
  for (const [r, h, y] of [[1.28, 0.2, 1.34], [1.04, 0.19, 1.82], [0.82, 0.18, 2.24], [0.62, 0.26, 2.66]]) {
    roofGeos.push(cylGeo(r * 0.6, r, h, 4, cx, y, cz, 0, Math.PI / 4));
  }
  roofGeos.push(
    coneGeo(0.075, 0.22, 8, cx - 0.2, 2.88, cz),
    coneGeo(0.075, 0.22, 8, cx + 0.2, 2.88, cz),
  );
  const ringGeo = new THREE.TorusGeometry(0.66, 0.165, 12, 28);
  ringGeo.rotateX(Math.PI / 2);
  ringGeo.scale(1.16, 0.72, 0.82);
  ringGeo.translate(ux, 2.28, uz);
  roofGeos.push(ringGeo);
  const { mesh: roofMesh } = makeMerged(roofGeos, castleRoofMat, { edges: true, threshold: 34, edgeOpacity: 0.34, stopId: 'j5-02' });
  group.add(roofMesh);

  // ── 5. Bevelled Dōtonbori Runner Billboard (-0.32, 1.4, 0.3) ─────────────
  const bx = -0.32, by = 1.4, bz = 0.3;
  const { mesh: bbMesh } = makeMerged([
    rboxGeo(1.38, 1.52, 0.15, 0.06, bx, by, bz),
    capsuleGeo(0.05, 1.42, 3, 8, bx - 0.68, by, bz + 0.02),
    capsuleGeo(0.05, 1.42, 3, 8, bx + 0.68, by, bz + 0.02),
  ], billboardBgMat, { edges: false, stopId: 'j4-10' });
  group.add(bbMesh);

  const { mesh: runnerMesh } = makeMerged([
    sphereGeo(0.11, 12, 10, bx, by + 0.42, bz + 0.095),
    capsuleGeo(0.072, 0.24, 4, 8, bx, by + 0.15, bz + 0.095),
    capsuleGeo(0.036, 0.34, 3, 8, bx - 0.21, by + 0.36, bz + 0.095, 0, 0, 0.58),
    capsuleGeo(0.036, 0.34, 3, 8, bx + 0.21, by + 0.36, bz + 0.095, 0, 0, -0.58),
    capsuleGeo(0.04, 0.36, 3, 8, bx - 0.13, by - 0.21, bz + 0.095, 0, 0, -0.34),
    capsuleGeo(0.04, 0.24, 3, 8, bx + 0.13, by - 0.15, bz + 0.095, 0, 0, 0.54),
    capsuleGeo(0.04, 0.20, 3, 8, bx + 0.21, by - 0.36, bz + 0.095, 0, 0, -0.22),
    capsuleGeo(0.028, 1.06, 3, 8, bx, by - 0.50, bz + 0.095, 0, 0, Math.PI / 2),
  ], runnerMat, { edges: false, stopId: 'j4-10' });
  group.add(runnerMesh);

  // ── 6. Smooth Waving Dōtonbori Crab (1.38, 1.18, 0.42) ──────────────────
  const crabX = 1.38, crabY = 1.18, crabZ = 0.42;
  const crabBodyGeo = mergeGeos([
    sphereGeo(0.31, 16, 12, 0, 0, 0),
    sphereGeo(0.075, 10, 8, -0.13, 0.22, 0.17),
    sphereGeo(0.075, 10, 8, 0.13, 0.22, 0.17),
  ]);
  crabBodyGeo.scale(1.3, 0.84, 0.64);
  const crabBody = new THREE.Mesh(crabBodyGeo, coralMat);
  crabBody.position.set(crabX, crabY, crabZ);
  crabBody.userData.stopId = 'j4-10';
  group.add(crabBody);

  function makeCrabSide(sign) {
    const pivot = new THREE.Group();
    pivot.position.set(crabX + sign * 0.34, crabY, crabZ + 0.04);
    const { mesh } = makeMerged([
      capsuleGeo(0.052, 0.24, 3, 8, sign * 0.17, 0.17, 0, 0, 0, Math.PI / 2 + sign * 0.42),
      capsuleGeo(0.058, 0.14, 4, 8, sign * 0.36, 0.34, 0.02, 0, 0, Math.PI / 2 + sign * 1.15),
      capsuleGeo(0.044, 0.12, 3, 8, sign * 0.45, 0.43, 0.02, 0, 0, Math.PI / 2 + sign * 0.45),
      capsuleGeo(0.028, 0.26, 3, 6, sign * 0.19, -0.04, 0, 0, 0, Math.PI / 2 - sign * 0.25),
      capsuleGeo(0.028, 0.26, 3, 6, sign * 0.17, -0.17, 0, 0, 0, Math.PI / 2 - sign * 0.48),
      capsuleGeo(0.028, 0.22, 3, 6, sign * 0.13, -0.28, 0, 0, 0, Math.PI / 2 - sign * 0.70),
    ], coralMat, { edges: false, stopId: 'j4-10' });
    pivot.add(mesh);
    group.add(pivot);
    return pivot;
  }
  const crabLeft = makeCrabSide(-1);
  const crabRight = makeCrabSide(1);

  // ── 7. Smooth Tsūtenkaku Tower (-1.95, 0, -1.65) ────────────────────────
  const tsx = -1.95, tsz = -1.65;
  const { mesh: tsMesh } = makeMerged([
    cylGeo(0.055, 0.095, 1.05, 10, tsx - 0.24, 0.52, tsz - 0.24, 0.16, 0, -0.16),
    cylGeo(0.055, 0.095, 1.05, 10, tsx + 0.24, 0.52, tsz - 0.24, 0.16, 0, 0.16),
    cylGeo(0.055, 0.095, 1.05, 10, tsx - 0.24, 0.52, tsz + 0.24, -0.16, 0, -0.16),
    cylGeo(0.055, 0.095, 1.05, 10, tsx + 0.24, 0.52, tsz + 0.24, -0.16, 0, 0.16),
    cylGeo(0.22, 0.26, 1.02, 14, tsx, 1.48, tsz),
    cylGeo(0.32, 0.32, 0.35, 14, tsx, 2.15, tsz),
    cylGeo(0.16, 0.27, 0.25, 14, tsx, 2.44, tsz),
    cylGeo(0.018, 0.055, 0.62, 10, tsx, 2.86, tsz),
  ], towerMat, { edges: true, threshold: 35, edgeOpacity: 0.30, stopId: 'j5-07' });
  group.add(tsMesh);

  // ── 8. 16 Instanced Warm Glowing Lanterns & Neon Signs ──────────────────
  const signInst = new THREE.InstancedMesh(capsuleGeo(0.078, 0.22, 4, 8, 0, 0, 0), neonMat, 16);
  signInst.userData.stopId = 'j4-10';
  const signSpots = [
    [-1.32, 0.82, 0.38, 1.02], [-1.02, 1.24, 0.40, 0.88], [0.52, 0.88, 0.42, 0.96], [0.78, 1.34, 0.40, 0.82],
    [2.15, 0.94, 0.52, 0.92], [2.48, 1.28, 0.54, 0.86], [2.75, 0.80, 0.58, 0.78], [-1.64, 1.04, 0.48, 0.90],
    [-2.10, 0.36, 0.82, 0.45], [-1.20, 0.36, 0.82, 0.45], [0.45, 0.36, 0.82, 0.45], [1.35, 0.36, 0.82, 0.45],
    [2.25, 0.36, 0.82, 0.45], [-1.40, 0.36, 2.16, 0.45], [0.65, 0.36, 2.16, 0.45], [1.65, 0.36, 2.16, 0.45],
  ];
  group.add(signInst);

  // ── 9. Smooth Rounded Tombori River Cruise Boat ─────────────────────────
  const { mesh: boatMesh } = makeMerged([
    rboxGeo(0.74, 0.13, 0.28, 0.05, 0, 0.06, 0),
    rboxGeo(0.44, 0.10, 0.23, 0.04, 0, 0.16, 0),
  ], washiMat, { edges: false, stopId: 'j4-10' });
  boatMesh.position.set(1.1, 0.06, 1.5);
  group.add(boatMesh);

  const dummy = new THREE.Object3D();

  function updateSigns(t) {
    for (let i = 0; i < signSpots.length; i++) {
      const [x, y, z, sc] = signSpots[i];
      const sway = i >= 8 ? Math.sin(t * 2.1 + i) * 0.07 : 0;
      const pulse = 0.94 + Math.sin(t * 2.4 + i * 0.8) * 0.06;
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, 0, sway);
      dummy.scale.set(sc, sc * pulse, sc);
      dummy.updateMatrix();
      signInst.setMatrixAt(i, dummy.matrix);
    }
    signInst.instanceMatrix.needsUpdate = true;
  }
  updateSigns(0);

  const focus = {
    default: {
      pos: [0.45, 2.35, 6.8], target: [0.25, 1.15, 0.25],
      mood: { kind: 'night', night: true, fog: 0x261e3a, darkFog: 0x161930, lightDir: [-0.42, 0.56, 0.66], sunColor: 0xffc882, fillColor: 0x453264 },
    },
    j4: {
      pos: [0.45, 2.35, 6.8], target: [0.25, 1.15, 0.25],
      mood: { kind: 'night', night: true, fog: 0x261e3a, darkFog: 0x161930, lightDir: [-0.42, 0.56, 0.66], sunColor: 0xffc882, fillColor: 0x453264 },
    },
    j5: {
      pos: [-4.2, 5.2, 10.6], target: [0.1, 1.45, -0.75],
      mood: { kind: 'day', fog: 0xf4cfa8, darkFog: 0x1b1933, lightDir: [0.72, 0.54, 0.52] },
    },
  };

  const trailAnchors = {
    default: [[-1.95, 0.06, 2.62], [-0.75, 0.06, 2.52], [0.42, 0.06, 2.52], [1.45, 0.06, 2.42]],
    j4: [[-1.95, 0.06, 2.64], [-0.75, 0.06, 2.52], [0.38, 0.06, 2.52], [1.38, 0.06, 2.42]],
    j5: [[1.85, 0.06, -0.35], [0.45, 0.06, -0.8], [-1.25, 0.06, -0.65], [-2.05, 0.06, 1.35]],
  };

  return {
    group,
    focus,
    trailAnchors,
    update(t) {
      for (let i = 0; i < canalPos.count; i++) {
        const x = canalPos.getX(i);
        const z = canalPos.getZ(i);
        canalPos.setY(i, canalBaseY[i] + Math.sin(x * 1.5 - t * 2.1) * 0.026 + Math.cos(z * 3.0 + t * 1.4) * 0.012);
      }
      canalPos.needsUpdate = true;
      crabLeft.rotation.z = Math.sin(t * 2.2) * 0.22;
      crabRight.rotation.z = -Math.sin(t * 2.2 + 0.55) * 0.22;
      crabBody.position.y = crabY + Math.sin(t * 2.2) * 0.022;
      boatMesh.position.set(Math.sin(t * 0.34) * 2.1, 0.072 + Math.sin(t * 2.3) * 0.014, 1.5 + Math.cos(t * 0.68) * 0.13);
      boatMesh.rotation.z = Math.sin(t * 2.0) * 0.03;
      runnerMesh.position.y = Math.sin(t * 2.0) * 0.02;
      updateSigns(t);
    },
    dispose() {
      kit.disposeObject(group);
    },
  };
}
