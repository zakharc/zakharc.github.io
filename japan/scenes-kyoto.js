// japan/scenes-kyoto.js — Kyoto holographic ukiyo-e 3D diorama
// Covers j8 (Gion/Pontochō lanterns + Kamo River), j9 (Kiyomizu stage dawn + Yasaka Pagoda),
// j10 (Arashiyama bamboo + Kinkaku-ji gold reflection), j11 (Fushimi Inari ~60 instanced torii tunnel).

export function build(THREE, kit) {
  const {
    PALETTE, HoloMaterial, InkMaterial, GlowMaterial,
    makeMerged, makeBaseDisc, boxGeo, cylGeo, coneGeo, sphereGeo, mergeGeos,
  } = kit;

  const group = new THREE.Group();
  const base = makeBaseDisc(5.5, PALETTE.kyoto);
  group.add(base.group);

  // Materials
  const paperMat = HoloMaterial({ base: 0xf9f7f4, accent: PALETTE.sakura, iridescence: 0.35, inkRim: 0.58 });
  const inkMat = InkMaterial({ color: PALETTE.ink, darkColor: 0x223059 });
  const timberMat = HoloMaterial({ base: 0x8e5d4c, accent: PALETTE.peach, iridescence: 0.3, inkRim: 0.62 });
  const goldMat = HoloMaterial({ base: PALETTE.gold, accent: PALETTE.peach, iridescence: 0.72, glow: 0.28, inkRim: 0.45 });
  const goldReflMat = HoloMaterial({
    base: PALETTE.gold, accent: PALETTE.sakura, iridescence: 0.78, opacity: 0.42, glow: 0.24, inkRim: 0.1, transparent: true,
  });
  const toriiMat = HoloMaterial({ base: 0xe6493a, accent: PALETTE.sakura, iridescence: 0.46, glow: 0.14, inkRim: 0.52 });
  const bambooMat = HoloMaterial({ base: 0x62c49f, accent: PALETTE.mint, iridescence: 0.54, glow: 0.08, inkRim: 0.48 });
  const lanternMat = GlowMaterial({ color: 0xffb38a, opacity: 0.96 });
  const waterMat = HoloMaterial({
    base: 0x7ebce6, accent: PALETTE.lilac, iridescence: 0.76, opacity: 0.8, glow: 0.14, inkRim: 0.2, transparent: true,
  });
  const petalMat = GlowMaterial({ color: PALETTE.sakura, opacity: 0.92 });

  // ── 1. Kamo River & Kinkaku-ji Mirror Pond (organic circular pond + curved river)
  const pondGeo = new THREE.CircleGeometry(2.65, 36);
  pondGeo.rotateX(-Math.PI / 2);
  pondGeo.scale(1.18, 1, 1.02);
  pondGeo.translate(-1.45, 0.045, 0.15);
  const wPos = pondGeo.attributes.position;
  const wBaseY = new Float32Array(wPos.count);
  for (let i = 0; i < wPos.count; i++) wBaseY[i] = wPos.getY(i);
  const waterMesh = new THREE.Mesh(pondGeo, waterMat);
  waterMesh.userData.stopId = 'j8-08';
  group.add(waterMesh);

  // ── 2. Timber Batch: Kiyomizu-dera interlocking stilts + stage + Togetsukyō bridge
  const timberGeos = [];
  // Kiyomizu-dera hillside veranda stage (0.68, 0, -2.18)
  const kmx = 0.68, kmz = -2.18;
  timberGeos.push(boxGeo(1.76, 0.12, 1.24, kmx, 1.24, kmz)); // Main wooden stage deck
  // 4x3 grid of tall cedar stilts + horizontal cross-braces
  for (let ix = -1.5; ix <= 1.5; ix += 1) {
    for (let iz = -1; iz <= 1; iz += 1) {
      timberGeos.push(cylGeo(0.036, 0.042, 1.24, 6, kmx + ix * 0.48, 0.62, kmz + iz * 0.44));
    }
    timberGeos.push(boxGeo(0.045, 0.045, 0.96, kmx + ix * 0.48, 0.56, kmz));
    timberGeos.push(boxGeo(0.045, 0.045, 0.96, kmx + ix * 0.48, 0.92, kmz));
  }
  for (let iz = -1; iz <= 1; iz += 1) {
    timberGeos.push(boxGeo(1.52, 0.045, 0.045, kmx, 0.72, kmz + iz * 0.44));
  }
  // Stage railing + sanctuary hall columns
  timberGeos.push(
    boxGeo(1.76, 0.14, 0.05, kmx, 1.37, kmz + 0.58),
    boxGeo(0.05, 0.14, 1.24, kmx - 0.86, 1.37, kmz),
    boxGeo(0.05, 0.14, 1.24, kmx + 0.86, 1.37, kmz),
    // Yasaka Pagoda tall finial spire (-1.15, 0, -1.32) — seated cleanly on 5th roof
    cylGeo(0.018, 0.052, 0.78, 8, -1.15, 3.16, -1.32),
    // Togetsukyō wooden bridge spanning Kamo / Katsura stream
    boxGeo(1.65, 0.09, 0.42, -1.85, 0.24, 0.48, 0, -0.28),
    boxGeo(1.65, 0.12, 0.04, -1.85, 0.34, 0.28, 0, -0.28),
    boxGeo(1.65, 0.12, 0.04, -1.85, 0.34, 0.68, 0, -0.28),
  );
  // Gion / Pontochō wooden machiya facades (-2.25, 0, 1.95)
  const gx = -2.25, gz = 1.95;
  timberGeos.push(
    boxGeo(0.92, 0.76, 0.68, gx - 0.52, 0.38, gz),
    boxGeo(0.86, 0.84, 0.66, gx + 0.44, 0.42, gz + 0.12),
    boxGeo(0.78, 0.72, 0.62, gx + 1.32, 0.36, gz + 0.26),
  );
  const { mesh: timberMesh } = makeMerged(timberGeos, timberMat, { threshold: 24, stopId: 'j9-02' });
  group.add(timberMesh);

  // ── 3. Paper / Plaster Batch: Yasaka Pagoda cores, Kiyomizu hall, Kamo stones, Clouds
  const paperGeos = [];
  const px = -1.15, pz = -1.32;
  for (let i = 0; i < 5; i++) {
    const w = 0.72 - i * 0.085;
    paperGeos.push(boxGeo(w, 0.42, w, px, 0.32 + i * 0.52, pz));
  }
  // Kiyomizu sanctuary back walls
  paperGeos.push(boxGeo(1.42, 0.62, 0.72, kmx, 1.61, kmz - 0.18));
  // Kamo river turtle stepping stones
  for (let i = 0; i < 5; i++) {
    paperGeos.push(cylGeo(0.14, 0.16, 0.07, 8, -0.55 - i * 0.36, 0.06, 1.55 + Math.sin(i) * 0.14));
  }
  const { mesh: paperMesh } = makeMerged(paperGeos, paperMat, { threshold: 22, stopId: 'j9-03' });
  group.add(paperMesh);

  // ── 4. Prussian Ink Batch: Pagoda 5 eaves, Kiyomizu roof, Machiya roofs
  const inkGeos = [];
  // Yasaka 5-story curved upturned roofs
  for (let i = 0; i < 5; i++) {
    const r = 0.76 - i * 0.09;
    inkGeos.push(cylGeo(r * 0.52, r, 0.22, 4, px, 0.62 + i * 0.52, pz, 0, Math.PI / 4));
  }
  // Kiyomizu broad hipped dawn roof
  inkGeos.push(
    cylGeo(0.58, 1.38, 0.44, 4, kmx, 2.14, kmz - 0.14, 0, Math.PI / 4),
    boxGeo(1.88, 0.12, 1.02, kmx, 1.94, kmz - 0.14),
  );
  // Gion / Pontochō machiya tiled roofs
  inkGeos.push(
    boxGeo(1.06, 0.16, 0.84, gx - 0.52, 0.82, gz),
    boxGeo(0.98, 0.16, 0.82, gx + 0.44, 0.9, gz + 0.12),
    boxGeo(0.9, 0.15, 0.76, gx + 1.32, 0.78, gz + 0.26),
  );
  const { mesh: inkMesh } = makeMerged(inkGeos, inkMat, { threshold: 24, stopId: 'j9-03' });
  group.add(inkMesh);

  // Soft terraced moss-mint hillside beneath Kiyomizu-dera
  const hillGeos = [
    cylGeo(1.42, 1.92, 0.22, 18, 1.08, 0.11, -1.85),
    cylGeo(0.92, 1.38, 0.18, 16, 0.96, 0.28, -2.02),
  ];
  const { mesh: hillMesh } = makeMerged(hillGeos, bambooMat, { threshold: 28, stopId: 'j9-02' });
  group.add(hillMesh);

  // ── 5. Kinkaku-ji (Golden Pavilion) + Shimmering Gold Reflection (-2.55, 0, -2.05)
  const kkx = -2.55, kkz = -2.05;
  function buildKinkakuGeos(flipY = 1, yOff = 0) {
    const s = (y) => yOff + flipY * y;
    return [
      boxGeo(0.86, 0.34, 0.72, kkx, s(0.22), kkz),
      cylGeo(0.46, 0.78, 0.16, 4, kkx, s(0.46), kkz, flipY < 0 ? Math.PI : 0, Math.PI / 4),
      boxGeo(0.72, 0.34, 0.62, kkx, s(0.68), kkz),
      cylGeo(0.38, 0.66, 0.16, 4, kkx, s(0.92), kkz, flipY < 0 ? Math.PI : 0, Math.PI / 4),
      boxGeo(0.48, 0.32, 0.48, kkx, s(1.14), kkz),
      cylGeo(0.08, 0.54, 0.26, 4, kkx, s(1.42), kkz, flipY < 0 ? Math.PI : 0, Math.PI / 4),
      coneGeo(0.08, 0.18, 6, kkx, s(1.62), kkz, flipY < 0 ? Math.PI : 0), // Phoenix finial
    ];
  }
  const { mesh: kinkakuMesh } = makeMerged(buildKinkakuGeos(1, 0.04), goldMat, { threshold: 22, stopId: 'j10-09' });
  group.add(kinkakuMesh);

  // Inverted translucent reflection beneath mirror pond surface
  const { mesh: kinkakuRefl } = makeMerged(buildKinkakuGeos(-0.45, 0.02), goldReflMat, { edges: false });
  kinkakuRefl.position.y = -0.02;
  group.add(kinkakuRefl);

  // ── 6. Arashiyama Bamboo Grove (54 instanced swaying stalks, 1 draw call!) ─
  const BAMBOO_COUNT = 54;
  const bambooGeo = mergeGeos([
    cylGeo(0.042, 0.052, 2.35, 6, 0, 1.175, 0),
    cylGeo(0.06, 0.06, 0.04, 6, 0, 0.65, 0),
    cylGeo(0.058, 0.058, 0.04, 6, 0, 1.32, 0),
    cylGeo(0.054, 0.054, 0.04, 6, 0, 1.94, 0),
    boxGeo(0.28, 0.04, 0.09, 0.16, 2.15, 0, 0, 0, 0.32),
  ]);
  const bambooInst = new THREE.InstancedMesh(bambooGeo, bambooMat, BAMBOO_COUNT);
  bambooInst.userData.stopId = 'j10-03';
  const stalks = [];
  for (let i = 0; i < BAMBOO_COUNT; i++) {
    const a = -2.45 + (i / BAMBOO_COUNT) * 1.48;
    const r = 3.15 + ((i * 29) % 100) / 100 * 1.55;
    stalks.push({
      x: Math.cos(a) * r,
      z: Math.sin(a) * r,
      h: 0.72 + ((i * 17) % 10) * 0.065,
      rot: ((i * 43) % 100) * 0.06,
      phase: i * 0.41,
    });
  }
  group.add(bambooInst);

  // ── 7. Fushimi Inari ~60 Instanced Torii Tunnel (walkable via drag/scroll!) ─
  const TORII_COUNT = 60;
  const toriiGeo = mergeGeos([
    cylGeo(0.028, 0.034, 0.82, 6, -0.24, 0.41, 0),
    cylGeo(0.028, 0.034, 0.82, 6, 0.24, 0.41, 0),
    boxGeo(0.68, 0.06, 0.055, 0, 0.84, 0),
    boxGeo(0.56, 0.038, 0.042, 0, 0.69, 0),
  ]);
  const toriiInst = new THREE.InstancedMesh(toriiGeo, toriiMat, TORII_COUNT);
  toriiInst.userData.stopId = 'j11-02';
  group.add(toriiInst);

  // Curved path function for the Senbon Torii hillside walk
  function toriiPoint(u) {
    // Winds gracefully from front-right (0.75, 0, 3.25) along the eastern curve to (2.65, 0.52, -1.85)
    const ang = 1.35 - u * 2.18;
    const rad = 3.25 + Math.sin(u * Math.PI * 2.0) * 0.46;
    const x = 0.22 + Math.cos(ang) * rad;
    const z = 0.2 + Math.sin(ang) * rad;
    const y = Math.max(0, (u - 0.25) * 0.56);
    return { x, y, z };
  }

  // Glowing spirit orb walking through the torii tunnel (responds to drag!)
  const spiritGeo = sphereGeo(0.11, 10, 8, 0, 0, 0);
  const spiritOrb = new THREE.Mesh(spiritGeo, lanternMat);
  spiritOrb.userData.stopId = 'j11-02';
  group.add(spiritOrb);

  // ── 8. 18 Instanced Swaying Gion / Pontochō Lanterns (1 draw call!) ──────
  const LANTERN_COUNT = 18;
  const lanGeo = cylGeo(0.065, 0.065, 0.18, 8, 0, -0.09, 0);
  const lanInst = new THREE.InstancedMesh(lanGeo, lanternMat, LANTERN_COUNT);
  lanInst.userData.stopId = 'j8-08';
  const lanPos = [];
  for (let i = 0; i < LANTERN_COUNT; i++) {
    const row = i < 10 ? 0 : 1;
    const idx = row === 0 ? i : i - 10;
    const x = row === 0 ? -3.15 + idx * 0.36 : -2.65 + idx * 0.38;
    const z = row === 0 ? 1.54 + idx * 0.06 : 2.38 + idx * 0.05;
    const y = row === 0 ? 0.72 + (idx % 2) * 0.08 : 0.64;
    lanPos.push({ x, y, z, phase: i * 0.7 });
  }
  group.add(lanInst);

  // ── 9. 24 Instanced Drifting Sakura Dawn Petals (1 draw call!) ───────────
  const PETAL_COUNT = 24;
  const petalGeo = boxGeo(0.075, 0.012, 0.045, 0, 0, 0);
  const petalInst = new THREE.InstancedMesh(petalGeo, petalMat, PETAL_COUNT);
  group.add(petalInst);

  const dummy = new THREE.Object3D();
  let toriiWalk = 0; // advances on drag + slow ambient drift

  function updateTorii(t) {
    for (let i = 0; i < TORII_COUNT; i++) {
      const u = i / (TORII_COUNT - 1);
      const p0 = toriiPoint(u);
      const p1 = toriiPoint(Math.min(1, u + 0.015));
      const yaw = Math.atan2(p1.x - p0.x, p1.z - p0.z);
      const wave = 1 + Math.sin(u * 14 - t * 2.2 - toriiWalk * 12) * 0.035;
      dummy.position.set(p0.x, p0.y, p0.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(wave, wave, 1);
      dummy.updateMatrix();
      toriiInst.setMatrixAt(i, dummy.matrix);
    }
    toriiInst.instanceMatrix.needsUpdate = true;

    const su = ((t * 0.07 + toriiWalk) % 1 + 1) % 1;
    const sp = toriiPoint(su);
    spiritOrb.position.set(sp.x, sp.y + 0.44 + Math.sin(t * 3.5) * 0.06, sp.z);
  }

  function updateBamboo(t) {
    for (let i = 0; i < BAMBOO_COUNT; i++) {
      const s = stalks[i];
      dummy.position.set(s.x, 0, s.z);
      dummy.rotation.set(Math.sin(t * 0.9 + s.phase) * 0.045, s.rot, Math.cos(t * 0.75 + s.phase) * 0.04);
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
      dummy.rotation.set(Math.cos(t * 1.4 + l.phase) * 0.06, 0, Math.sin(t * 1.8 + l.phase) * 0.11);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      lanInst.setMatrixAt(i, dummy.matrix);
    }
    lanInst.instanceMatrix.needsUpdate = true;
  }

  function updatePetals(t) {
    for (let i = 0; i < PETAL_COUNT; i++) {
      const seed = i * 1.37;
      const fall = ((t * 0.14 + seed) % 1);
      const x = -2.4 + ((i * 73) % 100) / 100 * 5.2 + Math.sin(t * 1.2 + seed) * 0.35;
      const z = -2.4 + ((i * 41) % 100) / 100 * 4.8 + Math.cos(t * 0.9 + seed) * 0.3;
      const y = 3.1 - fall * 2.95;
      dummy.position.set(x, y, z);
      dummy.rotation.set(t * 1.4 + seed, t * 0.9 + seed, t * 1.1);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      petalInst.setMatrixAt(i, dummy.matrix);
    }
    petalInst.instanceMatrix.needsUpdate = true;
  }

  updateTorii(0);
  updateBamboo(0);
  updateLanterns(0);
  updatePetals(0);

  const focus = {
    default: { pos: [-0.8, 5.8, 12.0], target: [0.0, 1.35, -0.1] },
    j8: { pos: [-5.4, 4.1, 8.8], target: [-1.4, 0.95, 1.25] },      // Gion/Pontochō lanterns + Kamo River
    j9: { pos: [-0.5, 5.3, 8.8], target: [-0.25, 1.55, -1.45] },    // Kiyomizu stage dawn + Yasaka Pagoda
    j10: { pos: [-8.0, 4.9, 4.6], target: [-2.1, 1.15, -1.25] },    // Arashiyama bamboo + Kinkaku-ji gold reflection
    j11: { pos: [6.8, 4.3, 8.2], target: [1.65, 0.95, 0.65] },      // Fushimi Inari ~60 instanced torii tunnel
  };

  return {
    group,
    focus,
    onDrag(dx) {
      toriiWalk += dx * 0.85;
    },
    update(t) {
      // Gentle Kamo River & Mirror Pond ink-wave shimmer
      for (let i = 0; i < wPos.count; i++) {
        const x = wPos.getX(i);
        const z = wPos.getZ(i);
        wPos.setY(i, wBaseY[i] + Math.sin(x * 1.6 + t * 1.8) * 0.018 + Math.cos(z * 1.8 - t * 1.3) * 0.012);
      }
      wPos.needsUpdate = true;

      kinkakuRefl.scale.x = 1 + Math.sin(t * 2.2) * 0.02;
      updateTorii(t);
      updateBamboo(t);
      updateLanterns(t);
      updatePetals(t);
    },
    dispose() {
      kit.disposeObject(group);
    },
  };
}
