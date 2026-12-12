// japan/scenes-osaka.js — Osaka holographic ukiyo-e 3D diorama
// Distinct j4 Dōtonbori neon-night canal close-up vs j5 Osaka Castle & Umeda Sky daytime vista.

export function build(THREE, kit) {
  const {
    PALETTE, HoloMaterial, InkMaterial, GlowMaterial,
    makeMerged, makeBaseDisc, boxGeo, cylGeo, coneGeo, sphereGeo, mergeGeos, inkEdges,
  } = kit;

  const group = new THREE.Group();
  const base = makeBaseDisc(4.85, PALETTE.osaka);
  group.add(base.group);

  const matteMat = HoloMaterial({ base: 0xf7f7f5, accent: 0xedf1fa, iridescence: 0.08, inkRim: 0.65 });
  const inkMat = InkMaterial({ color: PALETTE.ink, darkColor: 0x202d54 });
  const castleRoofMat = HoloMaterial({ base: 0x74e5cc, accent: PALETTE.mint, iridescence: 0.85, glow: 0.22, inkRim: 0.62 });
  const coralMat = HoloMaterial({ base: 0xf05642, accent: PALETTE.peach, iridescence: 0.68, glow: 0.22, inkRim: 0.56 });
  const runnerMat = GlowMaterial({ color: 0xff8fb1, opacity: 0.98 });
  const billboardBgMat = HoloMaterial({ base: 0x2856cc, accent: PALETTE.lilac, iridescence: 0.88, glow: 0.42, inkRim: 0.45 });
  const neonMat = GlowMaterial({ color: PALETTE.peach, opacity: 0.96 });
  const waterMat = HoloMaterial({
    base: 0x4b74c8, accent: PALETTE.mint, iridescence: 0.84, opacity: 0.88, glow: 0.2, inkRim: 0.25, transparent: true,
  });
  const towerMat = HoloMaterial({ base: 0xff8fb1, accent: PALETTE.mint, iridescence: 0.82, glow: 0.24, inkRim: 0.58 });

  // ── 1. Animated Ink-Wave Dōtonbori Canal (cleanly tucked inside disc) ───
  const canalGeo = new THREE.PlaneGeometry(6.4, 1.32, 22, 4);
  canalGeo.rotateX(-Math.PI / 2);
  canalGeo.translate(0, 0.055, 1.5);
  const canalPos = canalGeo.attributes.position;
  const canalBaseY = new Float32Array(canalPos.count);
  for (let i = 0; i < canalPos.count; i++) canalBaseY[i] = canalPos.getY(i);
  const canalMesh = new THREE.Mesh(canalGeo, waterMat);
  canalMesh.userData.stopId = 'j4-10';
  group.add(canalMesh);

  // ── 2. Matte Architecture: Osaka Castle walls, Umeda Sky towers, Dōtonbori facades, Ebisu bridge
  const cx = 1.68, cz = -1.85;
  const ux = -2.42, uz = 0.42;
  const archGeos = [
    boxGeo(1.42, 0.48, 1.42, cx, 1.06, cz),
    boxGeo(1.14, 0.42, 1.14, cx, 1.56, cz),
    boxGeo(0.88, 0.36, 0.88, cx, 2.02, cz),
    boxGeo(0.64, 0.32, 0.64, cx, 2.42, cz),
    boxGeo(0.5, 2.24, 0.66, ux - 0.52, 1.12, uz),
    boxGeo(0.5, 2.24, 0.66, ux + 0.52, 1.12, uz),
    boxGeo(0.88, 0.075, 0.09, ux, 1.92, uz + 0.08, 0, 0, 0.32),
    boxGeo(0.88, 0.075, 0.09, ux, 1.92, uz - 0.08, 0, 0, -0.32),
    boxGeo(1.26, 1.46, 0.72, -0.32, 0.73, -0.14),
    boxGeo(1.18, 1.32, 0.7, 1.38, 0.66, -0.06),
    boxGeo(0.72, 0.09, 1.56, -0.32, 0.3, 1.5),
    boxGeo(0.055, 0.16, 1.56, -0.66, 0.41, 1.5),
    boxGeo(0.055, 0.16, 1.56, 0.02, 0.41, 1.5),
  ];
  const { mesh: archMesh } = makeMerged(archGeos, matteMat, { threshold: 22, stopId: 'j5-10' });
  group.add(archMesh);

  // ── 3. Prussian Ink Batch: Castle Ishigaki foundation & Canal quays ─────
  const inkGeos = [
    cylGeo(1.1, 1.52, 0.84, 4, cx, 0.42, cz, 0, Math.PI / 4),
    boxGeo(6.3, 0.2, 0.28, 0, 0.1, 0.74),
    boxGeo(5.7, 0.2, 0.28, 0, 0.1, 2.24),
    boxGeo(0.68, 0.24, 0.16, -0.32, 0.15, 0.86),
    boxGeo(0.68, 0.24, 0.16, -0.32, 0.15, 2.12),
  ];
  const { mesh: inkMesh } = makeMerged(inkGeos, inkMat, { threshold: 25, stopId: 'j5-02' });
  group.add(inkMesh);

  // ── 4. Holographic Verdigris Castle Roofs + Umeda Floating Garden Ring ──
  const roofGeos = [];
  for (const [r, h, y] of [[1.28, 0.2, 1.34], [1.04, 0.19, 1.82], [0.82, 0.18, 2.24], [0.62, 0.26, 2.66]]) {
    roofGeos.push(cylGeo(r * 0.6, r, h, 4, cx, y, cz, 0, Math.PI / 4));
  }
  roofGeos.push(
    coneGeo(0.075, 0.22, 6, cx - 0.2, 2.88, cz),
    coneGeo(0.075, 0.22, 6, cx + 0.2, 2.88, cz),
  );
  const ringGeo = new THREE.TorusGeometry(0.66, 0.165, 8, 20);
  ringGeo.rotateX(Math.PI / 2);
  ringGeo.scale(1.16, 0.72, 0.82);
  ringGeo.translate(ux, 2.28, uz);
  roofGeos.push(ringGeo);
  const { mesh: roofMesh } = makeMerged(roofGeos, castleRoofMat, { threshold: 22, stopId: 'j5-02' });
  group.add(roofMesh);

  // ── 5. Dōtonbori Holo Runner Billboard (-0.32, 1.4, 0.3) ────────────────
  const bx = -0.32, by = 1.4, bz = 0.3;
  const { mesh: bbMesh } = makeMerged([
    boxGeo(1.34, 1.48, 0.13, bx, by, bz),
    boxGeo(0.085, 1.54, 0.18, bx - 0.68, by, bz + 0.02),
    boxGeo(0.085, 1.54, 0.18, bx + 0.68, by, bz + 0.02),
  ], billboardBgMat, { threshold: 24, stopId: 'j4-10' });
  group.add(bbMesh);

  const { mesh: runnerMesh } = makeMerged([
    sphereGeo(0.105, 10, 8, bx, by + 0.42, bz + 0.095),
    boxGeo(0.15, 0.36, 0.065, bx, by + 0.15, bz + 0.095),
    boxGeo(0.068, 0.42, 0.065, bx - 0.21, by + 0.36, bz + 0.095, 0, 0, 0.58),
    boxGeo(0.068, 0.42, 0.065, bx + 0.21, by + 0.36, bz + 0.095, 0, 0, -0.58),
    boxGeo(0.075, 0.44, 0.065, bx - 0.13, by - 0.21, bz + 0.095, 0, 0, -0.34),
    boxGeo(0.075, 0.32, 0.065, bx + 0.13, by - 0.15, bz + 0.095, 0, 0, 0.54),
    boxGeo(0.075, 0.26, 0.065, bx + 0.21, by - 0.36, bz + 0.095, 0, 0, -0.22),
    boxGeo(1.1, 0.052, 0.038, bx, by - 0.5, bz + 0.095),
  ], runnerMat, { edges: false, stopId: 'j4-10' });
  group.add(runnerMesh);

  // ── 6. Waving Dōtonbori Crab (1.38, 1.18, 0.42) ─────────────────────────
  const crabX = 1.38, crabY = 1.18, crabZ = 0.42;
  const crabBodyGeo = mergeGeos([
    sphereGeo(0.3, 12, 8, 0, 0, 0),
    boxGeo(0.13, 0.11, 0.11, -0.13, 0.21, 0.17),
    boxGeo(0.13, 0.11, 0.11, 0.13, 0.21, 0.17),
  ]);
  crabBodyGeo.scale(1.3, 0.84, 0.64);
  const crabBody = new THREE.Mesh(crabBodyGeo, coralMat);
  crabBody.position.set(crabX, crabY, crabZ);
  crabBody.userData.stopId = 'j4-10';
  crabBody.add(inkEdges(crabBodyGeo, 25, PALETTE.ink, 0.8));
  group.add(crabBody);

  function makeCrabSide(sign) {
    const pivot = new THREE.Group();
    pivot.position.set(crabX + sign * 0.34, crabY, crabZ + 0.04);
    const { mesh } = makeMerged([
      boxGeo(0.34, 0.105, 0.095, sign * 0.17, 0.17, 0, 0, 0, sign * 0.42),
      boxGeo(0.22, 0.11, 0.1, sign * 0.36, 0.34, 0.02, 0, 0, sign * 1.15),
      boxGeo(0.17, 0.075, 0.085, sign * 0.45, 0.43, 0.02, 0, 0, sign * 0.45),
      boxGeo(0.32, 0.056, 0.056, sign * 0.19, -0.04, 0, 0, 0, -sign * 0.25),
      boxGeo(0.32, 0.056, 0.056, sign * 0.17, -0.17, 0, 0, 0, -sign * 0.48),
      boxGeo(0.28, 0.056, 0.056, sign * 0.13, -0.28, 0, 0, 0, -sign * 0.7),
    ], coralMat, { threshold: 25, stopId: 'j4-10' });
    pivot.add(mesh);
    group.add(pivot);
    return pivot;
  }
  const crabLeft = makeCrabSide(-1);
  const crabRight = makeCrabSide(1);

  // ── 7. Tsūtenkaku Holo Tower (-1.95, 0, -1.65) ──────────────────────────
  const tsx = -1.95, tsz = -1.65;
  const { mesh: tsMesh } = makeMerged([
    cylGeo(0.055, 0.095, 1.05, 6, tsx - 0.24, 0.52, tsz - 0.24, 0.16, 0, -0.16),
    cylGeo(0.055, 0.095, 1.05, 6, tsx + 0.24, 0.52, tsz - 0.24, 0.16, 0, 0.16),
    cylGeo(0.055, 0.095, 1.05, 6, tsx - 0.24, 0.52, tsz + 0.24, -0.16, 0, -0.16),
    cylGeo(0.055, 0.095, 1.05, 6, tsx + 0.24, 0.52, tsz + 0.24, -0.16, 0, 0.16),
    cylGeo(0.22, 0.26, 1.02, 8, tsx, 1.48, tsz),
    cylGeo(0.31, 0.31, 0.35, 8, tsx, 2.15, tsz),
    cylGeo(0.16, 0.26, 0.25, 8, tsx, 2.44, tsz),
    cylGeo(0.018, 0.055, 0.62, 6, tsx, 2.86, tsz),
  ], towerMat, { threshold: 22, stopId: 'j5-07' });
  group.add(tsMesh);

  // ── 8. 16 Instanced Dōtonbori Neon Signs & Canal Lanterns ───────────────
  const signInst = new THREE.InstancedMesh(boxGeo(0.16, 0.4, 0.085, 0, 0, 0), neonMat, 16);
  signInst.userData.stopId = 'j4-10';
  const signSpots = [
    [-1.32, 0.82, 0.38, 1.05], [-1.02, 1.24, 0.4, 0.88], [0.52, 0.88, 0.42, 1.0], [0.78, 1.34, 0.4, 0.82],
    [2.15, 0.94, 0.52, 0.95], [2.48, 1.28, 0.54, 0.88], [2.75, 0.8, 0.58, 0.8], [-1.64, 1.04, 0.48, 0.92],
    [-2.1, 0.35, 0.82, 0.42], [-1.2, 0.35, 0.82, 0.42], [0.45, 0.35, 0.82, 0.42], [1.35, 0.35, 0.82, 0.42],
    [2.25, 0.35, 0.82, 0.42], [-1.4, 0.35, 2.16, 0.42], [0.65, 0.35, 2.16, 0.42], [1.65, 0.35, 2.16, 0.42],
  ];
  group.add(signInst);

  // ── 9. Tombori River Cruise Boat ────────────────────────────────────────
  const { mesh: boatMesh } = makeMerged([
    boxGeo(0.7, 0.12, 0.26, 0, 0.06, 0),
    boxGeo(0.42, 0.1, 0.22, 0, 0.16, 0),
  ], matteMat, { threshold: 25, stopId: 'j4-10' });
  boatMesh.position.set(1.1, 0.06, 1.5);
  group.add(boatMesh);

  const dummy = new THREE.Object3D();

  function updateSigns(t) {
    for (let i = 0; i < signSpots.length; i++) {
      const [x, y, z, sc] = signSpots[i];
      const sway = i >= 8 ? Math.sin(t * 2.2 + i) * 0.08 : 0;
      const pulse = 0.92 + Math.sin(t * 2.6 + i * 0.8) * 0.08;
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
    default: { pos: [0.55, 2.1, 6.2], target: [0.35, 1.2, 0.3], mood: { night: true, sky: 0x141b34, darkSky: 0x0e1428, lightDir: [-0.3, 0.72, 0.65] } },
    j4: { pos: [0.55, 2.1, 6.2], target: [0.35, 1.2, 0.3], mood: { night: true, sky: 0x141b34, darkSky: 0x0e1428, lightDir: [-0.3, 0.72, 0.65] } },
    j5: { pos: [-4.4, 5.4, 10.6], target: [0.1, 1.5, -0.75], mood: { sky: 0xf3f7fd, lightDir: [0.65, 0.85, 0.5] } },
  };

  const trailAnchors = {
    default: [[-1.9, 0.06, 2.7], [-0.6, 0.06, 2.55], [0.65, 0.06, 2.55], [1.85, 0.06, 2.5]],
    j4: [[-1.85, 0.06, 2.75], [-0.55, 0.06, 2.55], [0.5, 0.06, 2.55], [1.65, 0.06, 2.45]],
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
        canalPos.setY(i, canalBaseY[i] + Math.sin(x * 1.5 - t * 2.3) * 0.03 + Math.cos(z * 3.1 + t * 1.6) * 0.014);
      }
      canalPos.needsUpdate = true;
      crabLeft.rotation.z = Math.sin(t * 2.4) * 0.24;
      crabRight.rotation.z = -Math.sin(t * 2.4 + 0.55) * 0.24;
      crabBody.position.y = crabY + Math.sin(t * 2.4) * 0.025;
      boatMesh.position.set(Math.sin(t * 0.36) * 2.1, 0.072 + Math.sin(t * 2.5) * 0.015, 1.5 + Math.cos(t * 0.72) * 0.14);
      boatMesh.rotation.z = Math.sin(t * 2.1) * 0.035;
      runnerMesh.position.y = Math.sin(t * 2.2) * 0.024;
      updateSigns(t);
    },
    dispose() {
      kit.disposeObject(group);
    },
  };
}
