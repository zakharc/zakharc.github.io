// japan/scenes-journey.js — Day trips & journey 3D scenes:
// himeji-kobe (j6), nara (j7), flight-out (j0), flight-home (j14), shinkansen.

const GLOBE_VERT = /* glsl */ `
varying vec3 vNormalW;
varying vec3 vLocalDir;
varying vec3 vViewDir;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vLocalDir = normalize(position);
  vViewDir = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const GLOBE_FRAG = /* glsl */ `
uniform vec3 uSunDir;
uniform float uTheme;
varying vec3 vNormalW;
varying vec3 vLocalDir;
varying vec3 vViewDir;
void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(vViewDir);
  float ndl = dot(N, normalize(uSunDir));
  float dayMask = smoothstep(-0.14, 0.18, ndl);
  float twilight = exp(-pow(ndl * 5.2, 2.0));
  float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.3);

  // Subtle latitude/longitude graticule lines for unmistakable map-globe reading
  float lat = asin(clamp(vLocalDir.y, -1.0, 1.0));
  float lon = atan(vLocalDir.x, vLocalDir.z);
  float gLat = smoothstep(0.955, 0.992, abs(cos(lat * 6.0)));
  float gLon = smoothstep(0.965, 0.994, abs(cos(lon * 6.0)));
  float grid = max(gLat, gLon) * 0.16;

  vec3 dayOcean = mix(vec3(0.76, 0.85, 0.97), vec3(0.62, 0.94, 0.88), fresnel * 0.45);
  vec3 nightOcean = vec3(0.11, 0.16, 0.30);
  vec3 col = mix(nightOcean, dayOcean, dayMask * mix(1.0, 0.58, uTheme));
  // Subtle graticule & crisp terminator twilight band
  col = mix(col, vec3(0.114, 0.165, 0.302), grid * mix(0.65, 0.25, uTheme));
  col += vec3(1.0, 0.56, 0.69) * twilight * 0.52;
  col += vec3(0.72, 0.65, 1.0) * fresnel * (0.34 + uTheme * 0.26);
  // Subtle Prussian-ink horizon rim
  float rim = smoothstep(0.74, 0.94, 1.0 - clamp(dot(N, V), 0.0, 1.0));
  col = mix(col, mix(vec3(0.114, 0.165, 0.302), vec3(0.78, 0.85, 1.0), uTheme), rim * 0.52);
  col = clamp(col, 0.0, 1.0);
  gl_FragColor = vec4(col, 1.0);
}
`;

// Refined [lat, lng] landmass polygons: distinct Europe, Scandinavia, Mediterranean, Russia, China, India, SE Asia, Africa, Japan
const LAND_POLYS = [
  // Iberia, France, Central & Eastern Europe
  [[36,-9],[43,-9],[44,-2],[49,-5],[51,2],[54,8],[55,14],[59,24],[60,32],[52,40],[45,38],[46,30],[41,29],[40,20],[45,14],[41,16],[44,9],[42,3],[37,-1],[36,-6]],
  // UK & Ireland
  [[50,-6],[55,-6],[58,-5],[58,0],[53,1],[51,1]],
  // Scandinavia
  [[56,8],[59,5],[64,10],[70,20],[70,30],[65,28],[60,22],[56,16]],
  // Russia, Siberia & Central Asia
  [[44,38],[60,32],[68,42],[72,82],[73,112],[69,150],[62,166],[54,142],[44,132],[42,126],[45,112],[42,88],[38,72],[40,54],[46,48]],
  // China, Korea & Mongolia
  [[44,132],[40,129],[35,129],[35,126],[39,124],[37,122],[31,122],[23,116],[21,108],[23,100],[28,96],[35,78],[43,84],[48,108],[49,124]],
  // India & Sri Lanka
  [[34,74],[30,80],[26,88],[22,88],[15,80],[8,77],[15,73],[23,68],[28,70]],
  // Arabian Peninsula & Anatolia
  [[41,28],[41,42],[37,48],[30,48],[24,58],[13,44],[16,41],[28,34],[36,35],[37,27]],
  // SE Asia & Malay Peninsula
  [[22,96],[22,106],[16,108],[10,106],[13,101],[3,103],[8,98],[16,95]],
  // North & East Africa (Mediterranean gap clearly visible!)
  [[35,-6],[37,10],[32,15],[31,32],[12,50],[0,42],[-16,35],[-20,20],[4,9],[6,-6],[15,-17],[28,-12]],
  // Japan Archipelago (Kyushu, Honshu, Hokkaido)
  [[31,130],[33.5,130],[35,132.5],[36.5,136.5],[38.5,139],[41.2,140.5],[40.5,142],[37.5,141],[35.2,140.5],[33.8,136],[33,132],[31,131.5]],
  [[41.6,140.2],[45.2,141.8],[44,145.5],[42.2,143.5]],
];

function ptInPoly(lat, lng, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const yi = poly[i][0], xi = poly[i][1];
    const yj = poly[j][0], xj = poly[j][1];
    if (((yi > lat) !== (yj > lat)) && (lng < (xj - xi) * (lat - yi) / (yj - yi) + xi)) {
      inside = !inside;
    }
  }
  return inside;
}

function isLand(lat, lng) {
  for (let i = 0; i < LAND_POLYS.length; i++) {
    if (ptInPoly(lat, lng, LAND_POLYS[i])) return true;
  }
  return false;
}

// ── 1. Himeji Castle (assembling floor-by-floor) + Black/Red/Blue Koinobori + Kobe Port Tower (j6)
function buildHimejiKobe(THREE, kit) {
  const {
    PALETTE, HoloMaterial, InkMaterial,
    makeMerged, makeBaseDisc, boxGeo, cylGeo, coneGeo, mergeGeos, inkEdges,
  } = kit;

  const group = new THREE.Group();
  group.add(makeBaseDisc(4.9, PALETTE.osaka).group);

  const matteMat = HoloMaterial({ base: 0xffffff, accent: 0xf0f4fc, iridescence: 0.14, inkRim: 0.68 });
  const roofMat = HoloMaterial({ base: 0xcfd9f3, accent: PALETTE.lilac, iridescence: 0.82, glow: 0.16, inkRim: 0.72 });
  const graniteMat = HoloMaterial({ base: 0xc8ceda, accent: 0xb4bdd0, iridescence: 0.12, inkRim: 0.56 });
  const inkMat = InkMaterial({ color: PALETTE.ink, darkColor: 0x223059 });
  const kobeMat = HoloMaterial({ base: 0xf05248, accent: PALETTE.sakura, iridescence: 0.84, glow: 0.28, inkRim: 0.56 });
  const waterMat = HoloMaterial({
    base: 0x6798dc, accent: PALETTE.mint, iridescence: 0.82, opacity: 0.86, glow: 0.18, inkRim: 0.2, transparent: true,
  });
  // Traditional Children's Day Koinobori palette: Black (Magoi), Red (Higoi), Blue (Kogoi) with holo sheen
  const carpMats = [
    HoloMaterial({ base: 0x1c2848, accent: PALETTE.lilac, iridescence: 0.68, glow: 0.16, inkRim: 0.55 }),
    HoloMaterial({ base: 0xe63f52, accent: PALETTE.sakura, iridescence: 0.74, glow: 0.22, inkRim: 0.52 }),
    HoloMaterial({ base: 0x1b78cc, accent: PALETTE.mint, iridescence: 0.74, glow: 0.2, inkRim: 0.52 }),
  ];

  // Refined lighter granite-grey sloped ishigaki stone base with Prussian ink edges (-0.95, 0, -0.5)
  const hx = -0.95, hz = -0.5;
  const { mesh: stoneBase } = makeMerged([
    cylGeo(1.18, 1.54, 0.66, 4, hx, 0.33, hz, 0, Math.PI / 4),
    cylGeo(0.62, 0.84, 0.46, 4, hx - 1.15, 0.23, hz + 0.44, 0, Math.PI / 4),
    boxGeo(0.62, 0.3, 0.36, hx - 0.68, 0.54, hz + 0.24, 0, -0.35),
  ], graniteMat, { threshold: 22, stopId: 'j6-02' });
  group.add(stoneBase);

  // 4 assembling White Heron main-keep tiers (stacked curved eaves + gables + bold ink outlines)
  const floorDefs = [
    { y: 0.66, w: 1.84, h: 0.48, r: 1.72, delay: 0.0 },
    { y: 1.26, w: 1.46, h: 0.44, r: 1.42, delay: 0.32 },
    { y: 1.8, w: 1.12, h: 0.4, r: 1.12, delay: 0.64 },
    { y: 2.3, w: 0.8, h: 0.38, r: 0.88, delay: 0.96 },
  ];
  const floors = floorDefs.map((f, idx) => {
    const fg = new THREE.Group();
    const wallGeos = [boxGeo(f.w, f.h, f.w * 0.92, hx, f.h * 0.5, hz)];
    // Triangular chidori-hafu & curved kara-hafu gables protruding cleanly on front & side
    if (idx < 3) {
      wallGeos.push(coneGeo(f.w * 0.34, 0.32, 4, hx, f.h + 0.08, hz + f.w * 0.45, 0, Math.PI / 4));
      wallGeos.push(coneGeo(f.w * 0.26, 0.26, 4, hx + f.w * 0.44, f.h + 0.05, hz, 0, Math.PI / 4));
    }
    const { mesh: wMesh } = makeMerged(wallGeos, matteMat, { edges: idx < 2, threshold: 20, stopId: 'j6-02' });

    // Sweeping two-stage flared heron-wing roof + upturned corner eaves
    const rGeos = [
      cylGeo(f.r * 0.72, f.r * 1.06, 0.12, 4, hx, f.h + 0.04, hz, 0, Math.PI / 4),
      cylGeo(f.r * 0.48, f.r * 0.78, 0.22, 4, hx, f.h + 0.19, hz, 0, Math.PI / 4),
    ];
    if (idx === 3) {
      rGeos.push(
        boxGeo(0.56, 0.09, 0.12, hx, f.h + 0.34, hz),
        coneGeo(0.09, 0.28, 6, hx - 0.25, f.h + 0.44, hz, 0, 0, 0.18),
        coneGeo(0.09, 0.28, 6, hx + 0.25, f.h + 0.44, hz, 0, 0, -0.18),
      );
    }
    const { mesh: rMesh } = makeMerged(rGeos, roofMat, { edges: idx < 3, threshold: 20, stopId: 'j6-02' });
    fg.add(wMesh, rMesh);
    fg.position.y = f.y;
    group.add(fg);
    return { g: fg, targetY: f.y, delay: f.delay };
  });

  // Unmistakable Children's Day Koinobori: tall pole + spinning golden pinwheel + 3 sculpted carp (black/red/blue)
  const px = -3.35, pz = 1.05;
  const { mesh: poleMesh } = makeMerged([
    cylGeo(0.036, 0.052, 3.45, 8, px, 1.72, pz),
    // Golden yaguruma finial orb & spoked wheel at top
    cylGeo(0.16, 0.16, 0.04, 10, px, 3.48, pz, Math.PI / 2),
  ], inkMat, { edges: false });
  group.add(poleMesh);

  const carps = [];
  const carpSpecs = [
    { y: 3.05, len: 1.48, r: 0.165 }, // Black Magoi (father carp)
    { y: 2.54, len: 1.22, r: 0.14 },  // Red Higoi (mother carp)
    { y: 2.08, len: 0.98, r: 0.118 }, // Blue Kogoi (child carp)
  ];
  carpSpecs.forEach((sp, ci) => {
    // Sculpted carp: tapered hollow body + dorsal fin + forked tail fin
    const body = new THREE.CylinderGeometry(sp.r * 0.32, sp.r, sp.len * 0.82, 8, 10);
    body.rotateZ(-Math.PI / 2);
    body.scale(1, 1.15, 0.72);
    body.translate(sp.len * 0.41 + 0.1, 0, 0);
    const tailTop = boxGeo(sp.len * 0.24, sp.r * 0.95, sp.r * 0.22, sp.len * 0.9 + 0.06, sp.r * 0.36, 0, 0, 0, 0.42);
    const tailBot = boxGeo(sp.len * 0.24, sp.r * 0.95, sp.r * 0.22, sp.len * 0.9 + 0.06, -sp.r * 0.36, 0, 0, 0, -0.42);
    const dorsal = boxGeo(sp.len * 0.32, sp.r * 0.52, sp.r * 0.18, sp.len * 0.44 + 0.1, sp.r * 1.1, 0, 0, 0, -0.18);
    const geo = mergeGeos([body, tailTop, tailBot, dorsal]);
    const pos = geo.attributes.position;
    const baseZ = new Float32Array(pos.count);
    const baseY = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      baseZ[i] = pos.getZ(i);
      baseY[i] = pos.getY(i);
    }
    const mesh = new THREE.Mesh(geo, carpMats[ci]);
    mesh.position.set(px, sp.y, pz);
    mesh.rotation.y = -0.22; // angled gracefully toward the viewer
    mesh.userData.stopId = 'j6-02';
    group.add(mesh);
    carps.push({ pos, baseZ, baseY, phase: ci * 1.15 });
  });

  // Kobe Harbor Meriken water + Kobe Port Tower hyperboloid lattice (2.4, 0, 0.65)
  const kx = 2.4, kz = 0.65;
  const bayGeo = new THREE.CylinderGeometry(2.0, 2.0, 0.05, 24, 1, false, -0.7, 2.35);
  bayGeo.translate(2.05, 0.025, 0.85);
  group.add(new THREE.Mesh(bayGeo, waterMat));

  const ktGeos = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const dir = i % 2 === 0 ? 1 : -1;
    const x0 = kx + Math.cos(a) * 0.44, z0 = kz + Math.sin(a) * 0.44;
    const x1 = kx + Math.cos(a + dir * 1.15) * 0.34, z1 = kz + Math.sin(a + dir * 1.15) * 0.34;
    const dx = x1 - x0, dy = 2.35, dz = z1 - z0;
    const g = new THREE.CylinderGeometry(0.022, 0.024, Math.hypot(dx, dy, dz), 5);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize()));
    g.translate((x0 + x1) * 0.5, 1.18, (z0 + z1) * 0.5);
    ktGeos.push(g);
  }
  ktGeos.push(
    cylGeo(0.42, 0.34, 0.34, 12, kx, 2.48, kz),
    cylGeo(0.28, 0.4, 0.16, 12, kx, 2.72, kz),
    cylGeo(0.018, 0.045, 0.62, 8, kx, 3.08, kz),
  );
  const { mesh: kobeMesh } = makeMerged(ktGeos, kobeMat, { threshold: 25, stopId: 'j6-08' });
  group.add(kobeMesh);

  // Static white architectural batch: Himeji minor keep (ko-tenshu) + Kobe maritime museum
  const { mesh: museumMesh } = makeMerged([
    boxGeo(0.76, 0.38, 0.7, hx - 1.15, 0.65, hz + 0.44),
    cylGeo(0.34, 0.76, 0.22, 4, hx - 1.15, 0.92, hz + 0.44, 0, Math.PI / 4),
    boxGeo(0.95, 0.32, 0.65, kx - 0.95, 0.16, kz + 0.95, 0, 0.3),
    coneGeo(0.56, 0.52, 4, kx - 0.95, 0.52, kz + 0.95, 0, 0.7),
  ], matteMat, { threshold: 22, stopId: 'j6-08' });
  group.add(museumMesh);

  const focus = {
    default: { pos: [-3.2, 3.5, 10.2], target: [-1.1, 1.8, -0.15], mood: { sky: 0xf1f6fd, lightDir: [0.65, 0.82, 0.55] } },
    j6: { pos: [-3.4, 3.4, 9.6], target: [-1.35, 1.85, -0.1], mood: { sky: 0xf1f6fd, lightDir: [0.65, 0.82, 0.55] } },
    kobe: { pos: [6.8, 2.75, 5.9], target: [2.15, 1.55, 0.65], mood: { night: true, sky: 0x1d1a3a, darkSky: 0x11152c, lightDir: [-0.5, 0.5, 0.7] } },
    'j6-kobe': { pos: [6.8, 2.75, 5.9], target: [2.15, 1.55, 0.65], mood: { night: true, sky: 0x1d1a3a, darkSky: 0x11152c, lightDir: [-0.5, 0.5, 0.7] } },
  };

  const trailAnchors = {
    default: [[-2.7, 0.06, 2.25], [-1.3, 0.06, 1.6], [0.35, 0.06, 1.3], [1.65, 0.06, 1.75]],
    j6: [[-2.7, 0.06, 2.25], [-1.3, 0.06, 1.6], [0.35, 0.06, 1.3], [1.65, 0.06, 1.75]],
  };

  return {
    group,
    focus,
    trailAnchors,
    update(t) {
      for (const f of floors) {
        const u = Math.max(0, Math.min(1, (t - f.delay) / 0.85));
        const ease = 1 - Math.pow(1 - u, 3);
        f.g.position.y = f.targetY + (1 - ease) * 1.15;
        const sc = 0.88 + ease * 0.12;
        f.g.scale.set(sc, sc, sc);
      }
      for (const c of carps) {
        for (let i = 0; i < c.pos.count; i++) {
          const x = c.pos.getX(i);
          const amp = Math.max(0, (x - 0.1) * 0.17);
          c.pos.setZ(i, c.baseZ[i] + Math.sin(x * 4.6 - t * 4.8 + c.phase) * amp);
          c.pos.setY(i, c.baseY[i] + Math.cos(x * 3.2 - t * 3.4 + c.phase) * amp * 0.38);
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
    PALETTE, HoloMaterial, GlowMaterial,
    makeMerged, makeBaseDisc, boxGeo, cylGeo, coneGeo, mergeGeos,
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

  group.add(new THREE.Mesh(cylGeo(4.1, 4.35, 0.12, 32, 0, 0.06, 0.15), parkMat));

  const tx = 0, tz = -1.95;
  group.add(makeMerged([
    boxGeo(3.35, 0.92, 1.38, tx, 0.52, tz),
    boxGeo(2.5, 0.56, 1.06, tx, 1.48, tz),
    ...[-1.35, -0.82, -0.28, 0.28, 0.82, 1.35].map((x) => cylGeo(0.055, 0.062, 0.92, 6, x, 0.52, tz + 0.72)),
  ], matteMat, { threshold: 22, stopId: 'j7-04' }).mesh);

  group.add(makeMerged([
    boxGeo(3.85, 0.18, 1.72, tx, 1.05, tz),
    cylGeo(1.15, 2.32, 0.46, 4, tx, 1.24, tz, 0, Math.PI / 4),
    boxGeo(3.05, 0.16, 1.32, tx, 1.82, tz),
    cylGeo(0.75, 1.85, 0.54, 4, tx, 2.12, tz, 0, Math.PI / 4),
    boxGeo(0.95, 0.24, 0.32, tx, 1.52, tz + 0.68),
  ], roofMat, { threshold: 22, stopId: 'j7-04' }).mesh);

  group.add(makeMerged([
    coneGeo(0.11, 0.34, 6, tx - 0.92, 2.48, tz, 0, 0, 0.25),
    coneGeo(0.11, 0.34, 6, tx + 0.92, 2.48, tz, 0, 0, -0.25),
  ], goldMat, { threshold: 24, stopId: 'j7-04' }).mesh);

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

  const deerSpecs = [[-0.95, 1.35, 0.42], [0.55, 1.55, -0.52], [-1.75, 0.45, 1.05], [1.65, 0.72, -1.15], [0.05, 0.45, 0.08]];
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
        x: cx + Math.cos(a) * 0.18, y: 0.95 + (i % 3) * 0.12, z: cz + Math.sin(a) * 0.18,
        vx: Math.cos(a) * (0.28 + (i % 4) * 0.08), vy: 0.75 + (i % 3) * 0.22, vz: Math.sin(a) * (0.28 + (i % 4) * 0.08),
        age: 0,
      };
    }
  }

  const focus = {
    default: { pos: [-1.4, 3.3, 8.6], target: [0.0, 1.05, 0.25], mood: { sky: 0xf4faf3, darkSky: 0x121d24, lightDir: [0.6, 0.85, 0.55] } },
    j7: { pos: [-1.4, 3.3, 8.6], target: [0.0, 1.05, 0.25], mood: { sky: 0xf4faf3, darkSky: 0x121d24, lightDir: [0.6, 0.85, 0.55] } },
  };

  const trailAnchors = {
    default: [[-2.05, 0.14, 2.35], [-0.7, 0.14, 1.9], [0.4, 0.14, 1.05], [1.45, 0.14, 0.15]],
    j7: [[-2.05, 0.14, 2.35], [-0.7, 0.14, 1.9], [0.4, 0.14, 1.05], [1.45, 0.14, 0.15]],
  };

  return {
    group,
    focus,
    trailAnchors,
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

      for (let i = 0; i < deers.length; i++) {
        const d = deers[i];
        const age = t - d.bowStart;
        const bow = (age >= 0 && age < 1.65)
          ? Math.sin((age / 1.65) * Math.PI) * 0.96
          : (((t + i * 2.1) % 7.5) < 1.2 ? Math.sin((((t + i * 2.1) % 7.5) / 1.2) * Math.PI) * 0.34 : Math.sin(t * 1.6 + i) * 0.05);
        dummy.position.set(d.x + Math.sin(d.yaw) * 0.24, 0.6, d.z + Math.cos(d.yaw) * 0.24);
        dummy.rotation.set(bow, d.yaw, 0, 'YXZ');
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        deerHeadInst.setMatrixAt(i, dummy.matrix);
      }
      deerHeadInst.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < HEART_COUNT; i++) {
        const h = hearts[i];
        if (h.age < 1.6) {
          h.age += dt;
          h.x += h.vx * dt; h.y += h.vy * dt; h.z += h.vz * dt;
          dummy.position.set(h.x, h.y, h.z);
          dummy.rotation.set(0, t * 2.6 + i, 0);
          dummy.scale.setScalar(Math.max(0.001, Math.sin((h.age / 1.6) * Math.PI) * 1.15));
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

// ── 3. Flights (j0 MUC->HND, j14 HND->MUC): Full Eurasia/Japan Dot-Matrix Globe + Progress Holo Trail
function buildFlight(THREE, kit, reverse = false) {
  const { PALETTE, HoloMaterial, GlowMaterial, makeMerged, boxGeo, cylGeo, sphereGeo } = kit;
  const group = new THREE.Group();
  const globeGroup = new THREE.Group();
  group.add(globeGroup);

  const R = 2.15;
  const CY = 0.0;
  const center = new THREE.Vector3(0, CY, 0);

  const globeUniforms = {
    uSunDir: { value: new THREE.Vector3(reverse ? -0.68 : 0.68, 0.42, 0.58).normalize() },
    uTheme: { value: 0 },
  };
  const globeMat = new THREE.ShaderMaterial({
    vertexShader: GLOBE_VERT,
    fragmentShader: GLOBE_FRAG,
    uniforms: globeUniforms,
  });
  const globe = new THREE.Mesh(new THREE.SphereGeometry(R, 36, 26), globeMat);
  globe.position.y = CY;
  globeGroup.add(globe);

  // Lat/lng (deg) -> 3D point on globe oriented so Munich (11.6°E) is LEFT and Tokyo (139.8°E) is RIGHT
  function ll(lat, lng, alt = 0) {
    const phi = (90 - lat) * Math.PI / 180;
    const th = (lng - 76) * Math.PI / 180;
    const r = R + alt;
    return new THREE.Vector3(r * Math.sin(phi) * Math.sin(th), CY + r * Math.cos(phi), r * Math.sin(phi) * Math.cos(th));
  }

  // Finer, denser dot-matrix landmasses (~650-800 flat hex dots, 1 draw call!) so continents & Japan read crisply
  const landPts = [];
  for (let lat = -22; lat <= 74; lat += 3.0) {
    const stepLng = Math.max(3.0, 3.0 / Math.max(0.24, Math.cos(lat * Math.PI / 180)));
    for (let lng = -16; lng <= 168; lng += stepLng) {
      if (isLand(lat, lng)) landPts.push([lat, lng, 1.0]);
    }
  }
  // Crisp highlight dots tracing Kyushu, Honshu & Hokkaido
  const jpDots = [
    [31.5,130.5],[33.2,130.6],[34.0,132.5],[34.7,135.5],[35.0,136.9],[35.6,139.7],
    [36.5,137.2],[37.9,139.0],[38.3,140.9],[40.6,140.7],[42.8,141.4],[43.8,144.0],
  ];
  for (const [la, ln] of jpDots) landPts.push([la, ln, 1.25]);

  const dotGeo = new THREE.CircleGeometry(0.032, 6);
  const dotMat = HoloMaterial({ base: PALETTE.ink, accent: PALETTE.mint, iridescence: 0.42, glow: 0.14, inkRim: 0.1 });
  const dotInst = new THREE.InstancedMesh(dotGeo, dotMat, landPts.length);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < landPts.length; i++) {
    const [la, ln, sc] = landPts[i];
    const p = ll(la, ln, 0.018);
    dummy.position.copy(p);
    dummy.lookAt(p.clone().add(p.clone().sub(center)));
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    dotInst.setMatrixAt(i, dummy.matrix);
  }
  dotInst.instanceMatrix.needsUpdate = true;
  globeGroup.add(dotInst);

  // Great-circle arc MUC (left) <-> HND (right) lifted gracefully inside frame
  const pMuc = ll(48.14, 11.58, 0.03);
  const pHnd = ll(35.55, 139.78, 0.03);
  const pFrom = reverse ? pHnd : pMuc;
  const pTo = reverse ? pMuc : pHnd;

  const arcPts = [];
  const v0 = pFrom.clone().sub(center).normalize();
  const v1 = pTo.clone().sub(center).normalize();
  for (let i = 0; i <= 48; i++) {
    const u = i / 48;
    const dir = v0.clone().lerp(v1, u).normalize();
    const lift = Math.sin(u * Math.PI) * 0.52;
    arcPts.push(center.clone().addScaledVector(dir, R + 0.035 + lift));
  }
  const curve = new THREE.CatmullRomCurve3(arcPts);

  const baseArcGeo = new THREE.TubeGeometry(curve, 48, 0.018, 6, false);
  const baseArcMat = HoloMaterial({
    base: PALETTE.ink, accent: PALETTE.lilac, iridescence: 0.35, opacity: 0.36, transparent: true, inkRim: 0.1,
  });
  globeGroup.add(new THREE.Mesh(baseArcGeo, baseArcMat));

  const TRAIL_SEGS = 48;
  const trailGeo = new THREE.TubeGeometry(curve, TRAIL_SEGS, 0.038, 6, false);
  const trailTotalIdx = trailGeo.index ? trailGeo.index.count : trailGeo.attributes.position.count;
  const trailMat = GlowMaterial({ color: reverse ? PALETTE.peach : PALETTE.sakura, opacity: 0.98 });
  globeGroup.add(new THREE.Mesh(trailGeo, trailMat));

  function addPin(pt, color, stopId) {
    const n = pt.clone().sub(center).normalize();
    const head = pt.clone().addScaledVector(n, 0.12);
    const pin = new THREE.Mesh(sphereGeo(0.082, 10, 8, head.x, head.y, head.z), GlowMaterial({ color }));
    pin.userData.stopId = stopId;
    const ringGeo = new THREE.RingGeometry(0.1, 0.145, 18);
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }));
    ring.position.copy(pt).addScaledVector(n, 0.02);
    ring.lookAt(head);
    globeGroup.add(pin, ring);
  }
  const flStop = reverse ? 'j14-04' : 'j0-02';
  addPin(pMuc, PALETTE.me, flStop);
  addPin(pHnd, PALETTE.her, flStop);

  // Ink-outlined 3D Boeing 787 / A350 airplane aligned to great-circle tangent & globe up-normal
  const planeGroup = new THREE.Group();
  const planeMat = HoloMaterial({ base: 0xffffff, accent: PALETTE.lilac, iridescence: 0.78, glow: 0.25, inkRim: 0.65 });
  const { mesh: planeMesh } = makeMerged([
    cylGeo(0.028, 0.044, 0.42, 8, 0, 0, 0, Math.PI / 2),
    boxGeo(0.48, 0.02, 0.11, 0, 0, 0.025),
    boxGeo(0.19, 0.018, 0.065, 0, 0, -0.15),
    boxGeo(0.02, 0.125, 0.085, 0, 0.064, -0.16),
  ], planeMat, { threshold: 22, stopId: flStop });
  planeGroup.add(planeMesh);
  globeGroup.add(planeGroup);

  let stampsInst = null;
  if (reverse) {
    const stGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.02, 14);
    stGeo.rotateX(Math.PI / 2);
    stampsInst = new THREE.InstancedMesh(stGeo, GlowMaterial({ color: PALETTE.sakura, opacity: 0.92 }), 7);
    globeGroup.add(stampsInst);
  }

  let explicitProgress = null;
  let simT = 0;

  function placePlane(p, t) {
    const u = Math.max(0.01, Math.min(0.99, p));
    const segs = Math.max(1, Math.round(u * TRAIL_SEGS));
    trailGeo.setDrawRange(0, Math.min(trailTotalIdx, Math.floor((segs / TRAIL_SEGS) * trailTotalIdx / 3) * 3));

    const pos = curve.getPointAt(u);
    const next = curve.getPointAt(Math.min(1, u + 0.02));
    planeGroup.position.copy(pos);
    planeGroup.up.copy(pos).sub(center).normalize();
    planeGroup.lookAt(next);

    if (stampsInst) {
      for (let i = 0; i < 7; i++) {
        const su = Math.max(0.01, u - 0.06 - i * 0.058);
        const sp = curve.getPointAt(su);
        dummy.position.set(sp.x + Math.sin(t * 2 + i) * 0.1, sp.y + Math.cos(t * 1.8 + i) * 0.1, sp.z);
        dummy.rotation.set(t + i, t * 0.8 + i, 0);
        dummy.scale.setScalar(0.84 - i * 0.06);
        dummy.updateMatrix();
        stampsInst.setMatrixAt(i, dummy.matrix);
      }
      stampsInst.instanceMatrix.needsUpdate = true;
    }
  }
  placePlane(0.55, 0);

  const dayKey = reverse ? 'j14' : 'j0';
  // Whole globe + full lifted MUC->HND arc framed cleanly inside 16:10 phone slot with generous margin!
  const camFocus = {
    pos: [0.0, 2.35, 9.65],
    target: [0.0, 0.35, 0.0],
    mood: reverse
      ? { night: true, sky: 0x161c38, darkSky: 0x0e1428, lightDir: [-0.6, 0.5, 0.6] }
      : { sky: 0xedf2fc, darkSky: 0x0f162c, lightDir: [0.6, 0.6, 0.6] },
  };
  const focus = { default: camFocus, [dayKey]: camFocus };

  const trailAnchors = {
    default: [0.05, 0.35, 0.65, 0.95].map((u) => { const p = curve.getPointAt(u); return [p.x, p.y, p.z]; }),
    [dayKey]: [0.05, 0.35, 0.65, 0.95].map((u) => { const p = curve.getPointAt(u); return [p.x, p.y, p.z]; }),
  };

  return {
    group,
    focus,
    trailAnchors,
    setTheme(theme) {
      globeUniforms.uTheme.value = theme === 'dark' ? 1 : 0;
    },
    setProgress(p) {
      explicitProgress = Math.max(0, Math.min(1, p));
      placePlane(explicitProgress, simT);
    },
    update(t) {
      simT = t;
      // Gentle slow breathing drift only (keeps Munich left & Tokyo right clearly readable)
      globeGroup.rotation.y = Math.sin(t * 0.18) * 0.065;
      globeUniforms.uSunDir.value.set(
        (reverse ? -0.68 : 0.68) + Math.sin(t * 0.1) * 0.12,
        0.4,
        0.58,
      ).normalize();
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

  group.add(makeMerged([cylGeo(0.92, 2.55, 1.85, 24, 0, 0.925, -1.65)], fujiBodyMat, { threshold: 34 }).mesh);
  group.add(makeMerged([cylGeo(0.32, 0.92, 0.8, 24, 0, 2.25, -1.65)], fujiSnowMat, { threshold: 34 }).mesh);

  group.add(makeMerged([
    boxGeo(8.2, 0.24, 0.72, 0, 0.46, 1.45),
    ...[-3.2, -1.6, 0, 1.6, 3.2].map((x) => boxGeo(0.24, 0.44, 0.44, x, 0.22, 1.45)),
  ], inkMat, { threshold: 25 }).mesh);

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

  const trailAnchors = {
    default: [[-3.2, 0.62, 1.45], [-1.0, 0.62, 1.45], [1.0, 0.62, 1.45], [3.2, 0.62, 1.45]],
    shinkansen: [[-3.2, 0.62, 1.45], [-1.0, 0.62, 1.45], [1.0, 0.62, 1.45], [3.2, 0.62, 1.45]],
  };

  return {
    group,
    focus,
    trailAnchors,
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
