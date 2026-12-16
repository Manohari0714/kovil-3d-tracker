// Plain JavaScript scene engine shared by both Native WebView and Web Canvas.
// Executed with (THREE, container, callbacks) arguments.

export const KOVIL_SCENE_ENGINE_BODY = `
  const state = {
    visitors: new Map(), // passCode -> { data, mesh, phase, speed, walkState, target, exitStartedAt }
    inGateAngle: 0,
    outGateAngle: 0,
    inGateTimer: 0,
    outGateTimer: 0,
    selectedPassCode: null,
    lamps: [],
    palmCrowns: [],
    cameraTarget: new THREE.Vector3(-0.8, 2.0, 1.5),
    spherical: { radius: 29, theta: 0.44, phi: 1.09 },
    desiredSpherical: null,
    desiredTarget: null,
  };

  // Renderer
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  container.innerHTML = '';
  container.appendChild(renderer.domElement);

  // Scene & Golden Morning Sky
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf6d8ad);
  scene.fog = new THREE.Fog(0xf6d8ad, 46, 105);

  const camera = new THREE.PerspectiveCamera(
    44,
    (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
    0.1,
    200
  );

  function syncCamera() {
    const r = state.spherical.radius;
    const phi = Math.max(0.28, Math.min(1.42, state.spherical.phi));
    const theta = state.spherical.theta;
    state.spherical.phi = phi;
    camera.position.set(
      state.cameraTarget.x + r * Math.sin(phi) * Math.sin(theta),
      state.cameraTarget.y + r * Math.cos(phi),
      state.cameraTarget.z + r * Math.sin(phi) * Math.cos(theta)
    );
    camera.lookAt(state.cameraTarget);
  }
  syncCamera();

  // Gradient Sky Dome
  function makeSkyTexture() {
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 256;
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, '#8DB6D2');
    grad.addColorStop(0.38, '#E6CFA9');
    grad.addColorStop(0.62, '#FFE4B5');
    grad.addColorStop(1.0, '#F6D8AD');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 16, 256);
    return new THREE.CanvasTexture(c);
  }
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(120, 24, 16),
    new THREE.MeshBasicMaterial({ map: makeSkyTexture(), side: THREE.BackSide, fog: false })
  );
  scene.add(skyDome);

  // Warm Morning Sunlight & Golden Bounce
  const hemiLight = new THREE.HemisphereLight(0xfff5dc, 0xb88655, 1.05);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xffe7b8, 1.55);
  sunLight.position.set(20, 32, 22);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 1024;
  sunLight.shadow.mapSize.height = 1024;
  sunLight.shadow.camera.near = 5;
  sunLight.shadow.camera.far = 95;
  const d = 26;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0005;
  scene.add(sunLight);

  const rimLight = new THREE.DirectionalLight(0xffcf87, 0.45);
  rimLight.position.set(-22, 16, -18);
  scene.add(rimLight);

  // Procedural Sandstone Paving Tile Texture
  function makeStoneTileTexture(repeats) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#C9B393';
    ctx.fillRect(0, 0, 256, 256);

    const tile = 64;
    const tones = ['#DFCBAE', '#D7C2A3', '#E4D2B7', '#D2BC9C'];
    for (let r = 0; r < 4; r += 1) {
      for (let c = 0; c < 4; c += 1) {
        ctx.fillStyle = tones[(r * 3 + c * 5) % tones.length];
        ctx.fillRect(c * tile + 2, r * tile + 2, tile - 4, tile - 4);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeats, repeats);
    return tex;
  }

  // Procedural Gopuram Niche Pattern Texture
  function makeGopuramTierTexture(baseHex, accentHex) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = accentHex;
    for (let x = 8; x < 256; x += 32) {
      ctx.fillRect(x, 12, 16, 40);
      ctx.fillStyle = '#FEF3C7';
      ctx.beginPath();
      ctx.arc(x + 8, 16, 7, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = accentHex;
    }
    ctx.fillStyle = '#FDE68A';
    ctx.fillRect(0, 0, 256, 6);
    ctx.fillRect(0, 58, 256, 6);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    return tex;
  }

  // Helper to create crisp stone or painted signs
  function makeSignTexture(text, bgColor, textColor, borderColor) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 84;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, 256, 84);
    ctx.strokeStyle = borderColor || '#FCD34D';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 248, 76);
    ctx.fillStyle = textColor;
    ctx.font = 'bold 42px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 43);
    return new THREE.CanvasTexture(canvas);
  }

  function addBox(parent, w, h, d, colorOrMat, x, y, z, cast = true, receive = true) {
    const mat =
      typeof colorOrMat === 'number'
        ? new THREE.MeshStandardMaterial({ color: colorOrMat, roughness: 0.72, metalness: 0.08 })
        : colorOrMat;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    parent.add(mesh);
    return mesh;
  }

  // Shared Materials
  const sandstoneMat = new THREE.MeshStandardMaterial({ color: 0xd9c3a3, roughness: 0.82 });
  const carvedStoneMat = new THREE.MeshStandardMaterial({ color: 0xc4ab89, roughness: 0.78 });
  const darkStoneMat = new THREE.MeshStandardMaterial({ color: 0x9c8262, roughness: 0.85 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf6b93b,
    roughness: 0.24,
    metalness: 0.82,
    emissive: 0x3b2200,
    emissiveIntensity: 0.2,
  });
  const roofTileMat = new THREE.MeshStandardMaterial({ color: 0xb8502c, roughness: 0.75 });

  // Outer Lush Lawn & Tiled Sandstone Temple Courtyard
  const lawn = new THREE.Mesh(
    new THREE.CircleGeometry(65, 48),
    new THREE.MeshStandardMaterial({ color: 0x6ba057, roughness: 0.95 })
  );
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.y = -0.08;
  lawn.receiveShadow = true;
  scene.add(lawn);

  const floorTex = makeStoneTileTexture(9);
  const courtyard = new THREE.Mesh(
    new THREE.BoxGeometry(30, 0.28, 30),
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.85 })
  );
  courtyard.position.y = 0;
  courtyard.receiveShadow = true;
  scene.add(courtyard);

  // Entry & Exit Tiled Approaches
  const roadTex = makeStoneTileTexture(3);
  const roadMat = new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.85 });
  addBox(scene, 5.4, 0.14, 11, roadMat, 0, 0.02, 19.5, false, true);
  addBox(scene, 10, 0.14, 5.0, roadMat, 19, 0.02, 0, false, true);

  // Subtle darker Prakaram walkway border inside courtyard
  const prakaramMat = new THREE.MeshStandardMaterial({ color: 0xcab08c, roughness: 0.82 });
  addBox(scene, 19.5, 0.03, 2.8, prakaramMat, 0, 0.15, 8.2, false, true);
  addBox(scene, 19.5, 0.03, 2.8, prakaramMat, 0, 0.15, -9.2, false, true);
  addBox(scene, 2.8, 0.03, 20.2, prakaramMat, -8.3, 0.15, -0.5, false, true);
  addBox(scene, 2.8, 0.03, 20.2, prakaramMat, 8.3, 0.15, -0.5, false, true);

  // Outer Compound Walls (Madil) with traditional temple moldings
  const wallGroup = new THREE.Group();
  scene.add(wallGroup);
  function buildTempleWall(w, h, d, x, z) {
    addBox(wallGroup, w, h, d, 0xeadbc5, x, h / 2 + 0.12, z);
    addBox(wallGroup, w + 0.14, 0.28, d + 0.14, carvedStoneMat, x, h + 0.14, z);
    addBox(wallGroup, w + 0.12, 0.35, d + 0.12, 0xb93829, x, 0.36, z);
  }
  buildTempleWall(30, 2.5, 0.75, 0, -14.6);
  buildTempleWall(0.75, 2.5, 30, -14.6, 0);
  buildTempleWall(11.6, 2.5, 0.75, -9.2, 14.6);
  buildTempleWall(11.6, 2.5, 0.75, 9.2, 14.6);
  buildTempleWall(0.75, 2.5, 12.0, 14.6, -8.6);
  buildTempleWall(0.75, 2.5, 12.0, 14.6, 8.6);

  // Back & Left Pillared Cloister Mandapam (like the colonnade in feature graphic)
  function buildCloister(startX, startZ, count, stepX, stepZ, roofW, roofD) {
    const g = new THREE.Group();
    scene.add(g);
    addBox(g, roofW, 0.35, roofD, carvedStoneMat, startX + (count - 1) * stepX * 0.5, 3.25, startZ + (count - 1) * stepZ * 0.5);
    addBox(g, roofW + 0.3, 0.22, roofD + 0.3, roofTileMat, startX + (count - 1) * stepX * 0.5, 3.52, startZ + (count - 1) * stepZ * 0.5);
    for (let i = 0; i < count; i += 1) {
      const px = startX + i * stepX;
      const pz = startZ + i * stepZ;
      addBox(g, 0.42, 2.9, 0.42, sandstoneMat, px, 1.6, pz);
      addBox(g, 0.58, 0.26, 0.58, carvedStoneMat, px, 0.26, pz);
      addBox(g, 0.56, 0.22, 0.56, carvedStoneMat, px, 2.96, pz);
    }
  }
  buildCloister(-10.5, -11.8, 7, 3.5, 0, 23.5, 3.4);
  buildCloister(-11.8, -8.5, 5, 0, 3.6, 3.4, 17.5);

  // IN GATE: Ornate Multi-Tiered Rajagopuram at z = +14.6
  const gopuram = new THREE.Group();
  gopuram.position.set(0, 0.14, 14.6);
  scene.add(gopuram);

  // Carved Stone Base Towers & Pilasters
  addBox(gopuram, 2.5, 4.0, 3.0, sandstoneMat, -2.75, 2.0, 0);
  addBox(gopuram, 2.5, 4.0, 3.0, sandstoneMat, 2.75, 2.0, 0);
  addBox(gopuram, 2.7, 0.55, 3.2, darkStoneMat, -2.75, 0.28, 0);
  addBox(gopuram, 2.7, 0.55, 3.2, darkStoneMat, 2.75, 0.28, 0);
  // Decorative side pilasters
  addBox(gopuram, 0.4, 3.4, 3.16, carvedStoneMat, -3.7, 2.0, 0);
  addBox(gopuram, 0.4, 3.4, 3.16, carvedStoneMat, -1.75, 2.0, 0);
  addBox(gopuram, 0.4, 3.4, 3.16, carvedStoneMat, 1.75, 2.0, 0);
  addBox(gopuram, 0.4, 3.4, 3.16, carvedStoneMat, 3.7, 2.0, 0);

  // Lintel & Cornice above IN Gate doorway
  addBox(gopuram, 8.4, 1.05, 3.25, carvedStoneMat, 0, 4.4, 0);
  addBox(gopuram, 8.8, 0.25, 3.5, darkStoneMat, 0, 5.02, 0);

  // 6 Sculptural Gopuram Tiers
  const tierColors = [
    ['#D96B43', '#2B7A78'],
    ['#E07A48', '#2563EB'],
    ['#2A9D8F', '#E76F51'],
    ['#E76F51', '#3B82F6'],
    ['#F4A261', '#2A9D8F'],
    ['#D97706', '#DC2626'],
  ];
  for (let t = 0; t < 6; t += 1) {
    const w = 7.4 - t * 0.92;
    const dTier = 2.9 - t * 0.26;
    const y = 5.6 + t * 0.96;
    const tierMat = new THREE.MeshStandardMaterial({
      map: makeGopuramTierTexture(tierColors[t][0], tierColors[t][1]),
      roughness: 0.68,
    });
    addBox(gopuram, w, 0.88, dTier, tierMat, 0, y, 0);
    // Corner finials
    addBox(gopuram, 0.34, 0.38, 0.34, 0xfef3c7, -w / 2 + 0.18, y + 0.5, dTier / 2 - 0.15);
    addBox(gopuram, 0.34, 0.38, 0.34, 0xfef3c7, w / 2 - 0.18, y + 0.5, dTier / 2 - 0.15);
  }

  // Barrel Sala Shikhara Roof + 7 Gleaming Gold Kalasams
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.82, 0.82, 3.1, 14),
    new THREE.MeshStandardMaterial({ color: 0xc25435, roughness: 0.48, metalness: 0.25 })
  );
  barrel.rotation.z = Math.PI / 2;
  barrel.position.set(0, 11.45, 0);
  gopuram.add(barrel);

  // Ornate arch crest on each gable end
  const gableL = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.14, 8, 16), goldMat);
  gableL.rotation.y = Math.PI / 2;
  gableL.position.set(-1.55, 11.45, 0);
  const gableR = gableL.clone();
  gableR.position.x = 1.55;
  gopuram.add(gableL, gableR);

  for (let k = -3; k <= 3; k += 1) {
    const kalasam = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.62, 10), goldMat);
    kalasam.position.set(k * 0.44, 12.5, 0);
    gopuram.add(kalasam);
  }

  // Carved Stone IN GATE Plaque (matches feature graphic)
  const inSign = new THREE.Mesh(
    new THREE.PlaneGeometry(2.8, 0.86),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('IN GATE', '#4A3828', '#FEF3C7', '#D97706') })
  );
  inSign.position.set(0, 4.35, 1.65);
  gopuram.add(inSign);
  const inSignBack = inSign.clone();
  inSignBack.rotation.y = Math.PI;
  inSignBack.position.z = -1.65;
  gopuram.add(inSignBack);

  // Festival Bunting Flags draped from Gopuram to Walls
  const flagPalette = [0xef4444, 0xf59e0b, 0x10b981, 0x3b82f6, 0xec4899];
  function addBunting(p1, p2, count) {
    for (let i = 1; i < count; i += 1) {
      const t = i / count;
      const x = p1.x + (p2.x - p1.x) * t;
      const z = p1.z + (p2.z - p1.z) * t;
      const sag = Math.sin(t * Math.PI) * 1.1;
      const y = p1.y + (p2.y - p1.y) * t - sag;
      const flag = new THREE.Mesh(
        new THREE.ConeGeometry(0.16, 0.34, 3),
        new THREE.MeshBasicMaterial({ color: flagPalette[i % flagPalette.length] })
      );
      flag.rotation.x = Math.PI;
      flag.position.set(x, y, z);
      scene.add(flag);
    }
  }
  addBunting(new THREE.Vector3(-3.4, 8.2, 14.6), new THREE.Vector3(-14.2, 3.2, 14.6), 12);
  addBunting(new THREE.Vector3(3.4, 8.2, 14.6), new THREE.Vector3(14.2, 3.2, 14.6), 12);

  // Animated IN Gate Barrier Arm
  const inBarrierPivot = new THREE.Group();
  inBarrierPivot.position.set(-1.45, 1.18, 1.45);
  gopuram.add(inBarrierPivot);
  const inBar = new THREE.Mesh(
    new THREE.BoxGeometry(2.9, 0.13, 0.13),
    new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x047857 })
  );
  inBar.position.set(1.45, 0, 0);
  inBarrierPivot.add(inBar);

  // OUT GATE: Pillared Exit Mandapam & Counter at x = +14.6, z = 0
  const outGate = new THREE.Group();
  outGate.position.set(14.6, 0.14, 0);
  scene.add(outGate);
  addBox(outGate, 2.3, 3.5, 1.4, sandstoneMat, 0, 1.75, -2.4);
  addBox(outGate, 2.3, 3.5, 1.4, sandstoneMat, 0, 1.75, 2.4);
  addBox(outGate, 2.9, 0.9, 6.6, carvedStoneMat, 0, 3.9, 0);
  addBox(outGate, 2.3, 0.65, 5.0, roofTileMat, 0, 4.6, 0);

  const outSign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.1, 0.95),
    new THREE.MeshBasicMaterial({
      map: makeSignTexture('OUT GATE', '#7F1D1D', '#FEF3C7', '#F59E0B'),
    })
  );
  outSign.rotation.y = Math.PI / 2;
  outSign.position.set(1.48, 3.9, 0);
  outGate.add(outSign);
  const outSignInner = outSign.clone();
  outSignInner.rotation.y = -Math.PI / 2;
  outSignInner.position.set(-1.48, 3.9, 0);
  outGate.add(outSignInner);

  const outBarrierPivot = new THREE.Group();
  outBarrierPivot.position.set(0.95, 1.18, -1.6);
  outGate.add(outBarrierPivot);
  const outBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.13, 0.13, 3.2),
    new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b })
  );
  outBar.position.set(0, 0, 1.6);
  outBarrierPivot.add(outBar);

  // Exit Penalty Booth
  addBox(scene, 2.2, 2.2, 2.4, 0xfef3c7, 16.5, 1.2, 4.0);
  addBox(scene, 2.6, 0.38, 2.8, roofTileMat, 16.5, 2.45, 4.0);

  // CENTRAL GOLDEN SANCTUM (Garbhagriha + Ornate Golden Vimana + Pillared Porch)
  const sanctum = new THREE.Group();
  sanctum.position.set(0, 0.14, -2.5);
  scene.add(sanctum);

  // Stepped Carved Base (Adhishthana)
  addBox(sanctum, 8.8, 0.5, 10.6, darkStoneMat, 0, 0.25, 0.9);
  addBox(sanctum, 8.2, 0.45, 10.0, carvedStoneMat, 0, 0.72, 0.9);

  // Sanctum Stone Walls with carved corner pilasters
  addBox(sanctum, 6.4, 3.4, 6.2, sandstoneMat, 0, 2.65, -1.1);
  addBox(sanctum, 6.7, 0.32, 6.5, carvedStoneMat, 0, 4.45, -1.1);
  // Pilaster columns on sanctum corners
  for (const [cx, cz] of [[-3.1, 1.9], [3.1, 1.9], [-3.1, -4.1], [3.1, -4.1]]) {
    addBox(sanctum, 0.48, 3.5, 0.48, carvedStoneMat, cx, 2.65, cz);
  }

  // Warm Glowing Inner Shrine Doorway
  addBox(sanctum, 2.4, 2.8, 0.35, darkStoneMat, 0, 2.25, 2.02);
  const glowDoor = new THREE.Mesh(
    new THREE.BoxGeometry(1.6, 2.35, 0.16),
    new THREE.MeshBasicMaterial({ color: 0xfde68a })
  );
  glowDoor.position.set(0, 2.1, 2.08);
  sanctum.add(glowDoor);

  // Ornate Golden Vimana Dome above Sanctum (matches feature graphic!)
  addBox(sanctum, 5.5, 0.95, 5.3, goldMat, 0, 5.05, -1.1);
  addBox(sanctum, 4.2, 0.85, 4.0, goldMat, 0, 5.9, -1.1);
  addBox(sanctum, 2.9, 0.75, 2.8, goldMat, 0, 6.65, -1.1);

  // Miniature corner gold stupikas on Vimana tiers
  for (const [sx, sz] of [[-2.4, 1.2], [2.4, 1.2], [-2.4, -3.4], [2.4, -3.4]]) {
    const stupika = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.65, 8), goldMat);
    stupika.position.set(sx, 5.75, sz);
    sanctum.add(stupika);
  }

  const vimanaDome = new THREE.Mesh(new THREE.SphereGeometry(1.55, 20, 14), goldMat);
  vimanaDome.scale.set(1, 0.82, 1);
  vimanaDome.position.set(0, 7.5, -1.1);
  sanctum.add(vimanaDome);

  const domeCollar = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.65, 0.25, 16), goldMat);
  domeCollar.position.set(0, 7.05, -1.1);
  sanctum.add(domeCollar);

  const vimanaKalasam = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.15, 12), goldMat);
  vimanaKalasam.position.set(0, 9.05, -1.1);
  sanctum.add(vimanaKalasam);

  // Front Pillared Porch (Ardha Mandapam)
  addBox(sanctum, 5.6, 0.42, 3.8, carvedStoneMat, 0, 4.15, 3.7);
  for (const [px, pz] of [[-2.3, 2.3], [2.3, 2.3], [-2.3, 5.1], [2.3, 5.1]]) {
    addBox(sanctum, 0.46, 3.1, 0.46, sandstoneMat, px, 2.45, pz);
  }

  // GOLDEN DWAJASTHAMBAM (Flagstaff) with 3 horizontal crossbars (right in front like feature graphic!)
  const kodimaram = new THREE.Group();
  kodimaram.position.set(0, 0.14, 4.9);
  scene.add(kodimaram);
  addBox(kodimaram, 1.5, 0.55, 1.5, darkStoneMat, 0, 0.28, 0);
  addBox(kodimaram, 1.15, 0.5, 1.15, carvedStoneMat, 0, 0.78, 0);

  const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 7.4, 14), goldMat);
  staff.position.set(0, 4.6, 0);
  staff.castShadow = true;
  kodimaram.add(staff);

  // Ornamental gold rings along shaft
  for (const ry of [1.8, 3.6, 5.4, 6.8]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.05, 8, 16), goldMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, ry, 0);
    kodimaram.add(ring);
  }

  // Iconic 3 cross-bars at top of Kodimaram
  for (let b = 0; b < 3; b += 1) {
    const barY = 7.4 + b * 0.42;
    const barW = 1.6 - b * 0.22;
    addBox(kodimaram, barW, 0.11, 0.11, goldMat, 0.35, barY, 0);
  }
  const staffTip = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.55, 10), goldMat);
  staffTip.position.set(0, 8.65, 0);
  kodimaram.add(staffTip);

  // Oil Lamps (Vilakku) around courtyard
  for (const [lx, lz] of [[-5.0, 6.6], [5.0, 6.6], [-5.0, -6.5], [5.0, -6.5]]) {
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.26, 1.5, 8), goldMat);
    stand.position.set(lx, 0.85, lz);
    scene.add(stand);
    const flame = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffb703 })
    );
    flame.position.set(lx, 1.7, lz);
    scene.add(flame);
    state.lamps.push(flame);
  }

  // Curved 3D Coconut / Palm Trees around temple (matching feature graphic)
  function createPalmTree(tx, tz, height, leanAngle) {
    const tree = new THREE.Group();
    tree.position.set(tx, 0, tz);
    tree.rotation.y = leanAngle;
    scene.add(tree);

    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({
      color: 0x3b8c3e,
      roughness: 0.78,
      side: THREE.DoubleSide,
    });

    const segs = 6;
    let curX = 0;
    let curY = 0;
    for (let s = 0; s < segs; s += 1) {
      const segH = height / segs;
      const seg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24 - s * 0.02, 0.28 - s * 0.02, segH + 0.08, 7),
        trunkMat
      );
      curX += s * 0.08;
      curY += segH * 0.5;
      seg.position.set(curX, curY, 0);
      seg.rotation.z = -s * 0.04;
      seg.castShadow = true;
      tree.add(seg);
      curY += segH * 0.5;
    }

    const crown = new THREE.Group();
    crown.position.set(curX, curY, 0);
    tree.add(crown);
    for (let f = 0; f < 9; f += 1) {
      const frondPivot = new THREE.Group();
      frondPivot.rotation.y = (f / 9) * Math.PI * 2;
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.55, 3.2, 4), leafMat);
      blade.scale.set(0.5, 1, 0.18);
      blade.rotation.z = -Math.PI * 0.36;
      blade.position.set(1.3, -0.25, 0);
      blade.castShadow = true;
      frondPivot.add(blade);
      crown.add(frondPivot);
    }
    state.palmCrowns.push(crown);
  }

  createPalmTree(-17.8, 12.5, 9.0, 0.4);
  createPalmTree(-18.2, -3.5, 10.2, 1.3);
  createPalmTree(-14.5, -18.0, 9.5, 2.2);
  createPalmTree(6.5, -18.2, 10.5, -1.1);
  createPalmTree(17.5, -12.5, 9.2, -2.4);
  createPalmTree(17.8, 13.0, 8.8, -0.7);

  // Prakaram clockwise waypoints around the Sanctum & Kodimaram
  const PRAKARAM_WAYPOINTS = [
    new THREE.Vector3(-8.2, 0.16, 8.2),
    new THREE.Vector3(-8.2, 0.16, -9.0),
    new THREE.Vector3(8.2, 0.16, -9.0),
    new THREE.Vector3(8.2, 0.16, 8.2),
  ];

  // Build 3D Cartoon Devotee Character with Glowing Neon Ring (matching feature graphic)
  function createCartoonDevotee(visitor) {
    const group = new THREE.Group();
    group.userData = { passCode: visitor.passCode };

    const outfitColor = new THREE.Color(visitor.avatarColor || '#FF7A00');
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6a57e, roughness: 0.62 });
    const outfitMat = new THREE.MeshStandardMaterial({ color: outfitColor, roughness: 0.58 });
    const dhotiMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.68 });
    const zariMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.35, metalness: 0.6 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.78 });

    // Glowing Inner Ring + Outer Soft Halo on Ground
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.62, 28), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    group.add(ring);

    const haloMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.25,
    });
    const halo = new THREE.Mesh(new THREE.CircleGeometry(0.75, 24), haloMat);
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.03;
    group.add(halo);

    // Body container (bounces while walking)
    const body = new THREE.Group();
    group.add(body);

    // Legs
    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.15, 0.56, 0);
    const lLegMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.34, 4, 8), dhotiMat);
    lLegMesh.position.y = -0.22;
    lLegMesh.castShadow = true;
    leftLeg.add(lLegMesh);
    body.add(leftLeg);

    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.15, 0.56, 0);
    const rLegMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.34, 4, 8), dhotiMat);
    rLegMesh.position.y = -0.22;
    rLegMesh.castShadow = true;
    rightLeg.add(rLegMesh);
    body.add(rightLeg);

    // Torso (kurta/saree) + Gold Zari Trim
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.7, 14), outfitMat);
    torso.position.y = 0.9;
    torso.castShadow = true;
    body.add(torso);

    const zariBelt = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.35, 0.08, 14), zariMat);
    zariBelt.position.y = 0.62;
    body.add(zariBelt);

    // Arms
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.35, 1.15, 0);
    const lArmMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.32, 4, 8), skinMat);
    lArmMesh.position.y = -0.18;
    leftArm.add(lArmMesh);
    body.add(leftArm);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.35, 1.15, 0);
    const rArmMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.32, 4, 8), skinMat);
    rArmMesh.position.y = -0.18;
    rightArm.add(rArmMesh);
    body.add(rightArm);

    // Expressive Cartoon Head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.33, 16, 16), skinMat);
    head.position.y = 1.56;
    head.castShadow = true;
    body.add(head);

    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.345, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      hairMat
    );
    hair.position.y = 1.6;
    hair.rotation.x = -0.2;
    body.add(hair);

    // Cute Eyes, Vibhuti & Red Tilak
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111827 });
    const lEye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), eyeMat);
    lEye.position.set(-0.11, 1.55, 0.3);
    const rEye = lEye.clone();
    rEye.position.x = 0.11;
    body.add(lEye, rEye);

    const vibhuti = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.035, 0.02),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    vibhuti.position.set(0, 1.66, 0.31);
    body.add(vibhuti);

    const tilak = new THREE.Mesh(
      new THREE.SphereGeometry(0.034, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xdc2626 })
    );
    tilak.position.set(0, 1.66, 0.325);
    body.add(tilak);

    // Floating status crystal above head
    const badgeMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
    const badge = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), badgeMat);
    badge.position.y = 2.3;
    group.add(badge);

    // Group companion child if groupSize > 1
    if ((visitor.groupSize || 1) > 1) {
      const mini = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.45, 10), outfitMat);
      mini.position.set(0.55, 0.42, -0.22);
      mini.castShadow = true;
      group.add(mini);
      const miniHead = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), skinMat);
      miniHead.position.set(0.55, 0.82, -0.22);
      miniHead.castShadow = true;
      group.add(miniHead);
    }

    group.userData.parts = {
      body,
      leftLeg,
      rightLeg,
      leftArm,
      rightArm,
      ringMat,
      haloMat,
      badge,
      badgeMat,
    };

    return group;
  }

  function getStatusColor(visitor) {
    if (visitor.status === 'REGISTERED') return 0x3b82f6;
    if (visitor.timerState === 'OVERTIME') return 0xef4444;
    if (visitor.timerState === 'WARNING') return 0xf59e0b;
    return 0x10b981;
  }

  function syncSnapshot(snapshot) {
    if (!snapshot) return;
    const activeCodes = new Set();

    const inside = snapshot.insideVisitors || [];
    const waiting = snapshot.registeredVisitors || [];

    // Position waiting queue outside IN Gate
    waiting.forEach((v, idx) => {
      activeCodes.add(v.passCode);
      const col = idx % 2 === 0 ? -1.1 : 1.1;
      const row = Math.floor(idx / 2);
      const queuePos = new THREE.Vector3(col, 0.14, 18.2 + row * 1.5);

      let entry = state.visitors.get(v.passCode);
      if (!entry) {
        const mesh = createCartoonDevotee(v);
        mesh.position.copy(queuePos);
        scene.add(mesh);
        entry = {
          data: v,
          mesh,
          walkState: 'QUEUE',
          waypointIndex: 0,
          phase: Math.random() * Math.PI * 2,
          speed: 2.3 + Math.random() * 0.7,
          target: queuePos,
        };
        state.visitors.set(v.passCode, entry);
      } else {
        entry.data = v;
        entry.walkState = 'QUEUE';
        entry.target = queuePos;
      }
    });

    // Position or animate INSIDE devotees
    inside.forEach((v, idx) => {
      activeCodes.add(v.passCode);
      let entry = state.visitors.get(v.passCode);
      if (!entry) {
        const mesh = createCartoonDevotee(v);
        const wpIdx = idx % PRAKARAM_WAYPOINTS.length;
        const startWp = PRAKARAM_WAYPOINTS[wpIdx];
        const nextWp = PRAKARAM_WAYPOINTS[(wpIdx + 1) % PRAKARAM_WAYPOINTS.length];
        const t = ((idx * 0.37) % 1);
        mesh.position.lerpVectors(startWp, nextWp, t);
        mesh.position.x += ((idx % 3) - 1) * 0.65;
        scene.add(mesh);
        entry = {
          data: v,
          mesh,
          walkState: 'PRAKARAM',
          waypointIndex: (wpIdx + 1) % PRAKARAM_WAYPOINTS.length,
          phase: Math.random() * Math.PI * 2,
          speed: 2.2 + Math.random() * 0.9,
          laneOffset: ((idx % 3) - 1) * 0.7,
          target: null,
        };
        state.visitors.set(v.passCode, entry);
      } else {
        if (entry.walkState === 'QUEUE') {
          entry.walkState = 'ENTERING';
          entry.target = new THREE.Vector3(0, 0.16, 8.2);
          state.inGateTimer = 2.2;
        }
        entry.data = v;
      }
    });

    // Any visitor no longer in waiting or inside -> walk out OUT Gate!
    for (const [code, entry] of state.visitors.entries()) {
      if (!activeCodes.has(code) && entry.walkState !== 'EXITING') {
        entry.walkState = 'EXITING';
        entry.target = new THREE.Vector3(20.5, 0.14, 0);
        entry.exitStartedAt = performance.now();
        state.outGateTimer = 2.2;
      }
    }
  }

  function triggerEvent(event) {
    if (!event) return;
    if (event.type === 'VISITOR_IN') {
      state.inGateTimer = 2.4;
    } else if (event.type === 'VISITOR_OUT') {
      state.outGateTimer = 2.4;
    }
  }

  function setCameraPreset(preset) {
    if (preset === 'OVERVIEW') {
      state.desiredTarget = new THREE.Vector3(-0.8, 2.0, 1.5);
      state.desiredSpherical = { radius: 29, theta: 0.44, phi: 1.09 };
    } else if (preset === 'IN_GATE') {
      state.desiredTarget = new THREE.Vector3(0, 2.8, 14.6);
      state.desiredSpherical = { radius: 19, theta: 0.35, phi: 1.12 };
    } else if (preset === 'OUT_GATE') {
      state.desiredTarget = new THREE.Vector3(14.5, 2.0, 0.5);
      state.desiredSpherical = { radius: 17, theta: 1.25, phi: 1.08 };
    } else if (preset === 'SANCTUM') {
      state.desiredTarget = new THREE.Vector3(0, 3.0, -1.2);
      state.desiredSpherical = { radius: 17, theta: 0.42, phi: 1.06 };
    }
  }

  function focusVisitor(passCode) {
    state.selectedPassCode = passCode;
    const entry = state.visitors.get(passCode);
    if (entry) {
      state.desiredTarget = entry.mesh.position.clone().add(new THREE.Vector3(0, 1.2, 0));
      state.desiredSpherical = { radius: 11, theta: state.spherical.theta, phi: 1.05 };
    }
  }

  // Pointer & Touch Orbit Controls + Character Tap Picking
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let isDragging = false;
  let pointerDownPos = { x: 0, y: 0 };
  let lastPointerPos = { x: 0, y: 0 };
  let pinchDist = 0;

  function pickCharacter(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const meshes = Array.from(state.visitors.values()).map((v) => v.mesh);
    const hits = raycaster.intersectObjects(meshes, true);
    if (hits.length > 0) {
      let obj = hits[0].object;
      while (obj && !obj.userData?.passCode) {
        obj = obj.parent;
      }
      if (obj?.userData?.passCode) {
        focusVisitor(obj.userData.passCode);
        if (callbacks && callbacks.onSelectVisitor) {
          callbacks.onSelectVisitor(obj.userData.passCode);
        }
      }
    }
  }

  const dom = renderer.domElement;
  dom.addEventListener('pointerdown', (e) => {
    isDragging = true;
    state.desiredSpherical = null;
    state.desiredTarget = null;
    pointerDownPos = { x: e.clientX, y: e.clientY };
    lastPointerPos = { x: e.clientX, y: e.clientY };
  });

  window.addEventListener('pointermove', (e) => {
    if (!isDragging) return;
    const dx = e.clientX - lastPointerPos.x;
    const dy = e.clientY - lastPointerPos.y;
    state.spherical.theta -= dx * 0.008;
    state.spherical.phi -= dy * 0.008;
    lastPointerPos = { x: e.clientX, y: e.clientY };
    syncCamera();
  });

  window.addEventListener('pointerup', (e) => {
    if (!isDragging) return;
    isDragging = false;
    const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
    if (dist < 8) {
      pickCharacter(e.clientX, e.clientY);
    }
  });

  dom.addEventListener('wheel', (e) => {
    e.preventDefault();
    state.desiredSpherical = null;
    state.spherical.radius = Math.max(10, Math.min(55, state.spherical.radius + e.deltaY * 0.02));
    syncCamera();
  }, { passive: false });

  dom.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) {
      isDragging = false;
      pinchDist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
    }
  }, { passive: true });

  dom.addEventListener('touchmove', (e) => {
    if (e.touches.length === 2) {
      const nextDist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const delta = pinchDist - nextDist;
      pinchDist = nextDist;
      state.spherical.radius = Math.max(10, Math.min(55, state.spherical.radius + delta * 0.06));
      syncCamera();
    }
  }, { passive: true });

  function handleResize() {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }
  window.addEventListener('resize', handleResize);

  // Animation loop
  let prevTime = performance.now();
  let animFrameId = 0;

  function animate(now) {
    animFrameId = requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - prevTime) / 1000);
    prevTime = now;

    if (state.desiredSpherical) {
      state.spherical.radius += (state.desiredSpherical.radius - state.spherical.radius) * 0.08;
      state.spherical.theta += (state.desiredSpherical.theta - state.spherical.theta) * 0.08;
      state.spherical.phi += (state.desiredSpherical.phi - state.spherical.phi) * 0.08;
      if (state.desiredTarget) {
        state.cameraTarget.lerp(state.desiredTarget, 0.08);
      }
      syncCamera();
    }

    if (state.inGateTimer > 0) {
      state.inGateTimer -= dt;
      state.inGateAngle += (1.15 - state.inGateAngle) * 0.18;
    } else {
      state.inGateAngle += (0 - state.inGateAngle) * 0.12;
    }
    inBarrierPivot.rotation.z = state.inGateAngle;

    if (state.outGateTimer > 0) {
      state.outGateTimer -= dt;
      state.outGateAngle += (1.15 - state.outGateAngle) * 0.18;
    } else {
      state.outGateAngle += (0 - state.outGateAngle) * 0.12;
    }
    outBarrierPivot.rotation.x = -state.outGateAngle;

    state.lamps.forEach((flame, idx) => {
      const s = 0.9 + Math.sin(now * 0.008 + idx) * 0.15;
      flame.scale.setScalar(s);
    });

    state.palmCrowns.forEach((crown, idx) => {
      crown.rotation.z = Math.sin(now * 0.0014 + idx) * 0.03;
    });

    // Update every cartoon devotee
    for (const [code, entry] of state.visitors.entries()) {
      const { mesh, data, parts } = { mesh: entry.mesh, data: entry.data, parts: entry.mesh.userData.parts };
      const statusColor = getStatusColor(data);
      parts.ringMat.color.setHex(statusColor);
      parts.haloMat.color.setHex(statusColor);
      parts.badgeMat.color.setHex(statusColor);

      let moving = false;
      let targetPos = null;

      if (entry.walkState === 'QUEUE' && entry.target) {
        const dist = mesh.position.distanceTo(entry.target);
        if (dist > 0.15) {
          targetPos = entry.target;
          moving = true;
        } else {
          mesh.rotation.y += (Math.PI - mesh.rotation.y) * 0.1;
        }
      } else if (entry.walkState === 'ENTERING' && entry.target) {
        targetPos = entry.target;
        moving = true;
        if (mesh.position.distanceTo(entry.target) < 0.5) {
          entry.walkState = 'PRAKARAM';
          entry.waypointIndex = 0;
        }
      } else if (entry.walkState === 'PRAKARAM') {
        const wp = PRAKARAM_WAYPOINTS[entry.waypointIndex];
        const offsetVec = new THREE.Vector3(
          wp.x + (entry.laneOffset || 0) * 0.5,
          wp.y,
          wp.z + (entry.laneOffset || 0) * 0.5
        );
        targetPos = offsetVec;
        moving = true;
        if (mesh.position.distanceTo(offsetVec) < 0.7) {
          entry.waypointIndex = (entry.waypointIndex + 1) % PRAKARAM_WAYPOINTS.length;
        }
      } else if (entry.walkState === 'EXITING' && entry.target) {
        targetPos = entry.target;
        moving = true;
        if (mesh.position.distanceTo(entry.target) < 0.6 || now - entry.exitStartedAt > 7000) {
          scene.remove(mesh);
          state.visitors.delete(code);
          continue;
        }
      }

      if (moving && targetPos) {
        const dir = new THREE.Vector3().subVectors(targetPos, mesh.position);
        dir.y = 0;
        if (dir.lengthSq() > 0.0001) {
          dir.normalize();
          const spd = entry.walkState === 'EXITING' ? 4.2 : entry.speed;
          mesh.position.addScaledVector(dir, spd * dt);
          const targetYaw = Math.atan2(dir.x, dir.z);
          let diff = targetYaw - mesh.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          mesh.rotation.y += diff * 0.15;
        }

        entry.phase += dt * 10;
        const swing = Math.sin(entry.phase) * 0.65;
        parts.leftLeg.rotation.x = swing;
        parts.rightLeg.rotation.x = -swing;
        parts.leftArm.rotation.x = -swing * 0.8;
        parts.rightArm.rotation.x = swing * 0.8;
        parts.body.position.y = Math.abs(Math.sin(entry.phase)) * 0.09;
      } else {
        parts.leftLeg.rotation.x *= 0.85;
        parts.rightLeg.rotation.x *= 0.85;
        parts.leftArm.rotation.x *= 0.85;
        parts.rightArm.rotation.x *= 0.85;
        parts.body.position.y = Math.sin(now * 0.003 + entry.phase) * 0.03;
      }

      parts.badge.rotation.y += dt * 2.2;
      if (data.timerState === 'OVERTIME') {
        const pulse = 1.25 + Math.sin(now * 0.012) * 0.45;
        parts.badge.scale.setScalar(pulse);
        parts.badge.position.y = 2.4 + Math.sin(now * 0.01) * 0.14;
      } else if (data.timerState === 'WARNING') {
        const warnPulse = 1.15 + Math.sin(now * 0.008) * 0.25;
        parts.badge.scale.setScalar(warnPulse);
        parts.badge.position.y = 2.34 + Math.sin(now * 0.007) * 0.08;
      } else if (state.selectedPassCode === code) {
        parts.badge.scale.setScalar(1.45);
      } else {
        parts.badge.scale.setScalar(1.0);
        parts.badge.position.y = 2.28;
      }
    }

    renderer.render(scene, camera);
  }
  animFrameId = requestAnimationFrame(animate);

  return {
    syncSnapshot,
    triggerEvent,
    setCameraPreset,
    focusVisitor,
    dispose() {
      cancelAnimationFrame(animFrameId);
      window.removeEventListener('resize', handleResize);
      renderer.dispose();
    },
  };
`;
