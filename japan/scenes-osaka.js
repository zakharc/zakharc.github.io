// japan/scenes-osaka.js — Osaka holographic ukiyo-e 3D diorama
// Covers j4 (Dōtonbori night, holo runner billboard, waving crab, ink-wave canal)
// and j5 (Osaka Castle, Tsūtenkaku Tower, Umeda Sky floating ring).

export function build(THREE, kit) {
  const {
    PALETTE, HoloMaterial, InkMaterial, GlowMaterial,
    makeMerged, makeBaseDisc, boxGeo, cylGeo, coneGeo, sphereGeo, mergeGeos, inkEdges,
  } = kit;

  const group = new THREE.Group();
  const base = makeBaseDisc(5.45, PALETTE.osaka);
  group.add(base.group);

  // Materials
  const paperMat = HoloMaterial({ base: 0xf8f8fb, accent: PALETTE.lilac, iridescence: 0.36, inkRim: 0.58 });
  const inkMat = InkMaterial({ color: PALETTE.ink, darkColor: 0x202d54 });
  const castleRoofMat = HoloMaterial({ base: 0x7be0ca, accent: PALETTE.mint, iridescence: 0.62, glow: 0.14, inkRim: 0.55 });
  const coralMat = HoloMaterial({ base: 0xf05642, accent: PALETTE.peach, iridescence: 0.52, glow: 0.16, inkRim: 0.52 });
  const runnerMat = GlowMaterial({ color: 0xff8fb1, opacity: 0.98 });
  const billboardBgMat = HoloMaterial({ base: 0x2654c4, accent: PALETTE.lilac, iridescence: 0.78, glow: 0.36, inkRim: 0.4 });
  const neonMat = GlowMaterial({ color: PALETTE.peach, opacity: 0.94 });
  const waterMat = HoloMaterial({
    base: 0x4b74c8, accent: PALETTE.mint, iridescence: 0.8, opacity: 0.88, glow: 0.18, inkRim: 0.25, transparent: true,
  });
  const towerMat = HoloMaterial({ base: 0xff8fb1, accent: PALETTE.mint, iridescence: 0.64, glow: 0.2, inkRim: 0.52 });

  // ── 1. Animated Ink-Wave Dōtonbori Canal (tucked cleanly inside disc) ────
  const canalGeo = new THREE.PlaneGeometry(7.2, 1.42, 22, 4);
  canalGeo.rotateX(-Math.PI / 2);
  canalGeo.translate(0, 0.055, 1.65);
  const canalPos = canalGeo.attributes.position;
  const canalBaseY = new Float32Array(canalPos.count);
  for (let i = 0; i < canalPos.count; i++) canalBaseY[i] = canalPos.getY(i);
  const canalMesh = new THREE.Mesh(canalGeo, waterMat);
  canalMesh.userData.stopId = 'j4-10';
  group.add(canalMesh);

  // ── 2. Paper / Plaster Architecture: Osaka Castle walls, Umeda Sky towers, Dōtonbori buildings, Ebisu bridge
  const archGeos = [];
  // Osaka Castle keep white plaster tiers (1.85, 0, -2.05)
  const cx = 1.85, cz = -2.05;
  archGeos.push(
    boxGeo(1.52, 0.52, 1.52, cx, 1.12, cz),
    boxGeo(1.22, 0.44, 1.22, cx, 1.66, cz),
    boxGeo(0.94, 0.38, 0.94, cx, 2.14, cz),
    boxGeo(0.68, 0.34, 0.68, cx, 2.58, cz),
  );
  // Umeda Sky Building twin towers (-2.75, 0, 0.52)
  const ux = -2.75, uz = 0.52;
  archGeos.push(
    boxGeo(0.54, 2.42, 0.72, ux - 0.56, 1.21, uz),
    boxGeo(0.54, 2.42, 0.72, ux + 0.56, 1.21, uz),
    // Crossing glass escalators inside atrium
    boxGeo(0.96, 0.08, 0.1, ux, 2.08, uz + 0.08, 0, 0, 0.32),
    boxGeo(0.96, 0.08, 0.1, ux, 2.08, uz - 0.08, 0, 0, -0.32),
  );
  // Dōtonbori canal-side facades backing the billboards
  archGeos.push(
    boxGeo(1.32, 1.55, 0.78, -0.35, 0.775, -0.15),
    boxGeo(1.24, 1.38, 0.76, 1.48, 0.69, -0.05),
    boxGeo(0.86, 1.18, 0.68, 2.68, 0.59, 0.25),
  );
  // Ebisu-bashi footbridge deck spanning the canal
  archGeos.push(
    boxGeo(0.76, 0.1, 1.68, -0.35, 0.32, 1.65),
    boxGeo(0.06, 0.18, 1.68, -0.7, 0.44, 1.65),
    boxGeo(0.06, 0.18, 1.68, 0.0, 0.44, 1.65),
  );
  const { mesh: archMesh } = makeMerged(archGeos, paperMat, { threshold: 22, stopId: 'j5-10' });
  group.add(archMesh);

  // ── 3. Prussian Ink Batch: Castle Ishigaki foundation, Canal quays & promenade
  const inkGeos = [];
  // Osaka Castle tapered stone fortress base
  inkGeos.push(cylGeo(1.18, 1.62, 0.88, 4, cx, 0.44, cz, 0, Math.PI / 4));
  // Canal promenade walls (North & South banks, cleanly inside circular rim)
  inkGeos.push(
    boxGeo(7.1, 0.22, 0.3, 0, 0.11, 0.84),
    boxGeo(6.4, 0.22, 0.3, 0, 0.11, 2.46),
    // Bridge arch piers
    boxGeo(0.72, 0.26, 0.18, -0.35, 0.16, 0.96),
    boxGeo(0.72, 0.26, 0.18, -0.35, 0.16, 2.34),
  );
  const { mesh: inkMesh } = makeMerged(inkGeos, inkMat, { threshold: 25, stopId: 'j5-02' });
  group.add(inkMesh);

  // ── 4. Mint-Holo Batch: Osaka Castle Verdigris Roofs + Umeda Floating Garden Ring
  const roofGeos = [];
  const tiers = [
    [1.36, 0.22, 1.42],
    [1.12, 0.2, 1.92],
    [0.88, 0.19, 2.38],
    [0.66, 0.28, 2.84],
  ];
  for (const [r, h, y] of tiers) {
    roofGeos.push(cylGeo(r * 0.62, r, h, 4, cx, y, cz, 0, Math.PI / 4));
  }
  // Golden-mint roof finials (shachihoko crests)
  roofGeos.push(
    coneGeo(0.08, 0.24, 6, cx - 0.22, 3.08, cz),
    coneGeo(0.08, 0.24, 6, cx + 0.22, 3.08, cz),
  );
  // Umeda Sky floating observatory ring bridging the twin towers
  const ringGeo = new THREE.TorusGeometry(0.72, 0.18, 8, 20);
  ringGeo.rotateX(Math.PI / 2);
  ringGeo.scale(1.18, 0.72, 0.82);
  ringGeo.translate(ux, 2.46, uz);
  roofGeos.push(ringGeo);

  const { mesh: roofMesh } = makeMerged(roofGeos, castleRoofMat, { threshold: 22, stopId: 'j5-02' });
  group.add(roofMesh);

  // ── 5. Dōtonbori Holo Runner Billboard (-0.35, 1.48, 0.34) ───────────────
  const bx = -0.35, by = 1.48, bz = 0.34;
  const bbGeos = [
    boxGeo(1.42, 1.56, 0.14, bx, by, bz),
    // Side neon pillar trim
    boxGeo(0.09, 1.62, 0.2, bx - 0.72, by, bz + 0.02),
    boxGeo(0.09, 1.62, 0.2, bx + 0.72, by, bz + 0.02),
  ];
  const { mesh: bbMesh } = makeMerged(bbGeos, billboardBgMat, { threshold: 24, stopId: 'j4-10' });
  group.add(bbMesh);

  // Glowing Glico-inspired runner silhouette & holo finish tape in relief on the billboard
  const runGeos = [
    sphereGeo(0.11, 10, 8, bx, by + 0.44, bz + 0.1),          // head
    boxGeo(0.16, 0.38, 0.07, bx, by + 0.16, bz + 0.1),        // torso
    boxGeo(0.07, 0.44, 0.07, bx - 0.22, by + 0.38, bz + 0.1, 0, 0, 0.58),  // raised left arm
    boxGeo(0.07, 0.44, 0.07, bx + 0.22, by + 0.38, bz + 0.1, 0, 0, -0.58), // raised right arm
    boxGeo(0.08, 0.46, 0.07, bx - 0.14, by - 0.22, bz + 0.1, 0, 0, -0.34), // trailing leg
    boxGeo(0.08, 0.34, 0.07, bx + 0.14, by - 0.16, bz + 0.1, 0, 0, 0.54),  // bent front thigh
    boxGeo(0.08, 0.28, 0.07, bx + 0.22, by - 0.38, bz + 0.1, 0, 0, -0.22), // front shin
    boxGeo(1.16, 0.055, 0.04, bx, by - 0.52, bz + 0.1),       // finish line ribbon
  ];
  const { mesh: runnerMesh } = makeMerged(runGeos, runnerMat, { edges: false, stopId: 'j4-10' });
  group.add(runnerMesh);

  // ── 6. Waving Dōtonbori Crab (1.48, 1.24, 0.46) ──────────────────────────
  const crabX = 1.48, crabY = 1.24, crabZ = 0.46;
  const crabBodyGeo = mergeGeos([
    sphereGeo(0.32, 12, 8, 0, 0, 0),
    boxGeo(0.14, 0.12, 0.12, -0.14, 0.22, 0.18), // eye stalks
    boxGeo(0.14, 0.12, 0.12, 0.14, 0.22, 0.18),
  ]);
  crabBodyGeo.scale(1.32, 0.85, 0.65);
  const crabBody = new THREE.Mesh(crabBodyGeo, coralMat);
  crabBody.position.set(crabX, crabY, crabZ);
  crabBody.userData.stopId = 'j4-10';
  crabBody.add(inkEdges(crabBodyGeo, 25, PALETTE.ink, 0.72));
  group.add(crabBody);

  // Articulated waving left & right claws + side legs
  function makeCrabSide(sign) {
    const pivot = new THREE.Group();
    pivot.position.set(crabX + sign * 0.36, crabY, crabZ + 0.04);
    const armGeos = [
      // Upper pincer arm + open claw
      boxGeo(0.36, 0.11, 0.1, sign * 0.18, 0.18, 0, 0, 0, sign * 0.42),
      boxGeo(0.24, 0.12, 0.11, sign * 0.38, 0.36, 0.02, 0, 0, sign * 1.15),
      boxGeo(0.18, 0.08, 0.09, sign * 0.48, 0.46, 0.02, 0, 0, sign * 0.45),
      // 3 lower legs
      boxGeo(0.34, 0.06, 0.06, sign * 0.2, -0.04, 0, 0, 0, -sign * 0.25),
      boxGeo(0.34, 0.06, 0.06, sign * 0.18, -0.18, 0, 0, 0, -sign * 0.48),
      boxGeo(0.3, 0.06, 0.06, sign * 0.14, -0.3, 0, 0, 0, -sign * 0.7),
    ];
    const { mesh } = makeMerged(armGeos, coralMat, { threshold: 25, stopId: 'j4-10' });
    pivot.add(mesh);
    group.add(pivot);
    return pivot;
  }
  const crabLeft = makeCrabSide(-1);
  const crabRight = makeCrabSide(1);

  // ── 7. Tsūtenkaku Tower (-2.25, 0, -1.75) ────────────────────────────────
  const tsx = -2.25, tsz = -1.75;
  const tsGeos = [
    // 4 tapered legs
    cylGeo(0.06, 0.1, 1.15, 6, tsx - 0.26, 0.56, tsz - 0.26, 0.16, 0, -0.16),
    cylGeo(0.06, 0.1, 1.15, 6, tsx + 0.26, 0.56, tsz - 0.26, 0.16, 0, 0.16),
    cylGeo(0.06, 0.1, 1.15, 6, tsx - 0.26, 0.56, tsz + 0.26, -0.16, 0, -0.16),
    cylGeo(0.06, 0.1, 1.15, 6, tsx + 0.26, 0.56, tsz + 0.26, -0.16, 0, 0.16),
    // Shaft, observation drum & glowing lantern cap
    cylGeo(0.24, 0.28, 1.12, 8, tsx, 1.62, tsz),
    cylGeo(0.34, 0.34, 0.38, 8, tsx, 2.34, tsz),
    cylGeo(0.18, 0.28, 0.28, 8, tsx, 2.66, tsz),
    cylGeo(0.02, 0.06, 0.72, 6, tsx, 3.12, tsz),
  ];
  const { mesh: tsMesh } = makeMerged(tsGeos, towerMat, { threshold: 22, stopId: 'j5-07' });
  group.add(tsMesh);

  // ── 8. 16 Instanced Dōtonbori Neon Signs & Canal Lanterns (1 draw call!) ─
  const signGeo = boxGeo(0.18, 0.44, 0.09, 0, 0, 0);
  const signInst = new THREE.InstancedMesh(signGeo, neonMat, 16);
  signInst.userData.stopId = 'j4-10';
  const signSpots = [
    [-1.45, 0.85, 0.42, 1.1], [-1.12, 1.32, 0.44, 0.9], [0.55, 0.92, 0.46, 1.05], [0.82, 1.42, 0.44, 0.85],
    [2.32, 0.98, 0.62, 1.0], [2.75, 1.38, 0.64, 0.92], [3.12, 0.84, 0.68, 0.85], [-1.85, 1.1, 0.54, 0.95],
    // Canal-edge warm promenade lanterns
    [-2.4, 0.38, 0.92, 0.45], [-1.4, 0.38, 0.92, 0.45], [0.5, 0.38, 0.92, 0.45], [1.5, 0.38, 0.92, 0.45],
    [2.5, 0.38, 0.92, 0.45], [-1.6, 0.38, 2.44, 0.45], [0.7, 0.38, 2.44, 0.45], [1.9, 0.38, 2.44, 0.45],
  ];
  group.add(signInst);

  // ── 9. Tombori River Cruise Boat gliding along the canal ─────────────────
  const boatGeos = [
    boxGeo(0.76, 0.13, 0.28, 0, 0.07, 0),
    boxGeo(0.46, 0.11, 0.24, 0, 0.18, 0),
  ];
  const { mesh: boatMesh } = makeMerged(boatGeos, paperMat, { threshold: 25, stopId: 'j4-10' });
  boatMesh.position.set(1.2, 0.06, 1.68);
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
    default: { pos: [0.3, 5.2, 11.4], target: [0.0, 1.45, 0.0] },
    j4: { pos: [0.55, 4.2, 9.8], target: [0.3, 1.35, 0.45] },       // Dōtonbori runner, crab & canal (full spire breathing room)
    j5: { pos: [-1.8, 5.8, 11.0], target: [-0.25, 1.55, -0.55] },   // Osaka Castle, Tsūtenkaku & Umeda Sky ring
  };

  return {
    group,
    focus,
    update(t) {
      // Undulating Hokusai ink-wave canal surface
      for (let i = 0; i < canalPos.count; i++) {
        const x = canalPos.getX(i);
        const z = canalPos.getZ(i);
        const wave = Math.sin(x * 1.45 - t * 2.3) * 0.032 + Math.cos(z * 3.1 + t * 1.6) * 0.015;
        canalPos.setY(i, canalBaseY[i] + wave);
      }
      canalPos.needsUpdate = true;

      // Waving Dōtonbori crab arms
      crabLeft.rotation.z = Math.sin(t * 2.4) * 0.24;
      crabRight.rotation.z = -Math.sin(t * 2.4 + 0.55) * 0.24;
      crabBody.position.y = crabY + Math.sin(t * 2.4) * 0.025;

      // Gliding canal cruise boat
      const bxBoat = Math.sin(t * 0.36) * 2.55;
      boatMesh.position.set(bxBoat, 0.075 + Math.sin(t * 2.5) * 0.016, 1.68 + Math.cos(t * 0.72) * 0.18);
      boatMesh.rotation.z = Math.sin(t * 2.1) * 0.035;

      // Runner subtle glow lift
      runnerMesh.position.y = Math.sin(t * 2.2) * 0.025;

      updateSigns(t);
    },
    dispose() {
      kit.disposeObject(group);
    },
  };
}
