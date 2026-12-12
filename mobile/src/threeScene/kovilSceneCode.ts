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
    cameraTarget: new THREE.Vector3(0, 1.5, 0),
    spherical: { radius: 34, theta: 0.55, phi: 1.02 },
    desiredSpherical: null,
    desiredTarget: null,
  };

  // Renderer
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.innerHTML = '';
  container.appendChild(renderer.domElement);

  // Scene & Sky
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xfff4e0);
  scene.fog = new THREE.Fog(0xfff4e0, 48, 95);

  const camera = new THREE.PerspectiveCamera(
    45,
    (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
    0.1,
    180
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

  // Lights
  const hemiLight = new THREE.HemisphereLight(0xfff8e7, 0xd4a373, 0.95);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff1d0, 1.35);
  sunLight.position.set(22, 34, 24);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 1024;
  sunLight.shadow.mapSize.height = 1024;
  sunLight.shadow.camera.near = 5;
  sunLight.shadow.camera.far = 90;
  const d = 24;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  scene.add(sunLight);

  // Helper to create canvas sign textures
  function makeSignTexture(text, bgColor, textColor, subText) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, 256, 96);
    ctx.strokeStyle = '#FCD34D';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 248, 88);
    ctx.fillStyle = textColor;
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, subText ? 36 : 48);
    if (subText) {
      ctx.font = 'bold 18px sans-serif';
      ctx.fillStyle = '#FEF3C7';
      ctx.fillText(subText, 128, 70);
    }
    const tex = new THREE.CanvasTexture(canvas);
    return tex;
  }

  function addBox(parent, w, h, d, color, x, y, z, cast = true, receive = true) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.08 })
    );
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    parent.add(mesh);
    return mesh;
  }

  // Outer lush lawn & temple stone floor
  const lawn = new THREE.Mesh(
    new THREE.CircleGeometry(55, 48),
    new THREE.MeshStandardMaterial({ color: 0x76b064, roughness: 0.95 })
  );
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.y = -0.05;
  lawn.receiveShadow = true;
  scene.add(lawn);

  const courtyard = new THREE.Mesh(
    new THREE.BoxGeometry(28, 0.25, 28),
    new THREE.MeshStandardMaterial({ color: 0xe9d8be, roughness: 0.85 })
  );
  courtyard.position.y = 0;
  courtyard.receiveShadow = true;
  scene.add(courtyard);

  // Entry & Exit stone roads
  addBox(scene, 5.2, 0.12, 10, 0xd6c09d, 0, 0.02, 19, false, true);
  addBox(scene, 9, 0.12, 4.6, 0xd6c09d, 18, 0.02, 0, false, true);

  // Prakaram walking path ring inside temple
  const pathMat = new THREE.MeshStandardMaterial({ color: 0xd4b483, roughness: 0.8 });
  addBox(scene, 18, 0.04, 2.8, 0xd4b483, 0, 0.14, 8.2, false, true);
  addBox(scene, 18, 0.04, 2.8, 0xd4b483, 0, 0.14, -9.2, false, true);
  addBox(scene, 2.8, 0.04, 19.5, 0xd4b483, -7.8, 0.14, -0.5, false, true);
  addBox(scene, 2.8, 0.04, 19.5, 0xd4b483, 7.8, 0.14, -0.5, false, true);

  // Compound Walls (Madil) with traditional red/white stripes
  const wallGroup = new THREE.Group();
  scene.add(wallGroup);
  function buildStripedWall(w, h, d, x, z) {
    addBox(wallGroup, w, h, d, 0xf5efe6, x, h / 2 + 0.1, z);
    addBox(wallGroup, w + 0.06, 0.45, d + 0.06, 0xb91c1c, x, h - 0.15, z);
    addBox(wallGroup, w + 0.06, 0.4, d + 0.06, 0xb91c1c, x, 0.45, z);
  }
  // North wall (back)
  buildStripedWall(28, 2.3, 0.7, 0, -13.7);
  // West wall (left)
  buildStripedWall(0.7, 2.3, 28, -13.7, 0);
  // South wall (front, split for IN Gate)
  buildStripedWall(11, 2.3, 0.7, -8.5, 13.7);
  buildStripedWall(11, 2.3, 0.7, 8.5, 13.7);
  // East wall (right, split for OUT Gate)
  buildStripedWall(0.7, 2.3, 11.2, 13.7, -8.1);
  buildStripedWall(0.7, 2.3, 11.2, 13.7, 8.1);

  // IN GATE: Multi-tiered Colorful Rajagopuram at z = +13.7
  const gopuram = new THREE.Group();
  gopuram.position.set(0, 0.12, 13.7);
  scene.add(gopuram);
  // Left & Right base pillars forming archway
  addBox(gopuram, 2.1, 3.6, 2.6, 0xd97706, -2.55, 1.8, 0);
  addBox(gopuram, 2.1, 3.6, 2.6, 0xd97706, 2.55, 1.8, 0);
  // Lintel above archway
  addBox(gopuram, 7.6, 1.1, 2.8, 0xb45309, 0, 4.15, 0);
  // Gopuram tiers
  const tierColors = [0xea580c, 0x0d9488, 0xdc2626, 0x2563eb, 0xf59e0b];
  for (let t = 0; t < 5; t += 1) {
    const w = 6.6 - t * 0.95;
    const dTier = 2.5 - t * 0.28;
    const y = 5.1 + t * 1.05;
    addBox(gopuram, w, 0.95, dTier, tierColors[t], 0, y, 0);
    // Miniature decorative cornice
    addBox(gopuram, w + 0.35, 0.18, dTier + 0.25, 0xfef3c7, 0, y + 0.48, 0);
  }
  // Barrel roof + 5 Golden Kalasams
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.75, 0.75, 3.0, 12),
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.4, metalness: 0.5 })
  );
  barrel.rotation.z = Math.PI / 2;
  barrel.position.set(0, 10.25, 0);
  gopuram.add(barrel);

  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.22, metalness: 0.82 });
  for (let k = -2; k <= 2; k += 1) {
    const kalasam = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.6, 10), goldMat);
    kalasam.position.set(k * 0.55, 11.2, 0);
    gopuram.add(kalasam);
  }

  // IN GATE Sign Board & Animated Barrier
  const inSign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 1.2),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('IN GATE', '#065F46', '#FFFFFF', 'SCAN PASS') })
  );
  inSign.position.set(0, 4.2, 1.45);
  gopuram.add(inSign);

  const inBarrierPivot = new THREE.Group();
  inBarrierPivot.position.set(-1.5, 1.15, 1.2);
  gopuram.add(inBarrierPivot);
  const inBar = new THREE.Mesh(
    new THREE.BoxGeometry(3.0, 0.14, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x064e3b })
  );
  inBar.position.set(1.5, 0, 0);
  inBarrierPivot.add(inBar);

  // OUT GATE: Exit Mandapam & Penalty Booth at x = +13.7, z = 0
  const outGate = new THREE.Group();
  outGate.position.set(13.7, 0.12, 0);
  scene.add(outGate);
  addBox(outGate, 2.2, 3.3, 1.3, 0x9a3412, 0, 1.65, -2.35);
  addBox(outGate, 2.2, 3.3, 1.3, 0x9a3412, 0, 1.65, 2.35);
  addBox(outGate, 2.8, 0.9, 6.4, 0x7c2d12, 0, 3.75, 0);
  addBox(outGate, 2.2, 0.7, 4.8, 0xf59e0b, 0, 4.5, 0);

  const outSign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 1.15),
    new THREE.MeshBasicMaterial({
      map: makeSignTexture('OUT GATE', '#991B1B', '#FFFFFF', '30m PENALTY'),
    })
  );
  outSign.rotation.y = Math.PI / 2;
  outSign.position.set(1.45, 3.8, 0);
  outGate.add(outSign);
  const outSignInner = outSign.clone();
  outSignInner.rotation.y = -Math.PI / 2;
  outSignInner.position.set(-1.45, 3.8, 0);
  outGate.add(outSignInner);

  const outBarrierPivot = new THREE.Group();
  outBarrierPivot.position.set(0.9, 1.15, -1.6);
  outGate.add(outBarrierPivot);
  const outBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.14, 3.1),
    new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x7f1d1d })
  );
  outBar.position.set(0, 0, 1.55);
  outBarrierPivot.add(outBar);

  // Penalty Booth next to OUT Gate
  addBox(scene, 2.2, 2.2, 2.4, 0xfef3c7, 15.8, 1.2, 3.9);
  addBox(scene, 2.5, 0.35, 2.7, 0xb91c1c, 15.8, 2.45, 3.9);

  // CENTRAL SANCTUM (Garbhagriha + Golden Vimana + Ardha Mandapam)
  const sanctum = new THREE.Group();
  sanctum.position.set(0, 0.12, -2.5);
  scene.add(sanctum);

  // Stone base platform
  addBox(sanctum, 8.6, 0.7, 10.6, 0xb8a386, 0, 0.35, 1.1);
  // Sanctum walls
  addBox(sanctum, 6.2, 3.4, 6.0, 0xd6c3a5, 0, 2.4, -1.2);
  // Sanctum doorway glow
  const glowDoor = new THREE.Mesh(
    new THREE.BoxGeometry(1.7, 2.4, 0.2),
    new THREE.MeshBasicMaterial({ color: 0xfde047 })
  );
  glowDoor.position.set(0, 1.9, 1.85);
  sanctum.add(glowDoor);

  // Golden Vimana tiers above sanctum
  addBox(sanctum, 5.2, 1.0, 5.0, 0xd97706, 0, 4.6, -1.2);
  addBox(sanctum, 3.8, 0.9, 3.6, 0xf59e0b, 0, 5.55, -1.2);
  addBox(sanctum, 2.5, 0.8, 2.4, 0xfbbf24, 0, 6.4, -1.2);
  const vimanaDome = new THREE.Mesh(new THREE.SphereGeometry(1.2, 16, 12), goldMat);
  vimanaDome.position.set(0, 7.2, -1.2);
  sanctum.add(vimanaDome);
  const vimanaKalasam = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.0, 12), goldMat);
  vimanaKalasam.position.set(0, 8.6, -1.2);
  sanctum.add(vimanaKalasam);

  // Front Pillared Mandapam
  addBox(sanctum, 5.8, 0.45, 4.2, 0xc7b192, 0, 3.9, 3.8);
  const pillarOffsets = [
    [-2.4, 2.2], [2.4, 2.2],
    [-2.4, 5.3], [2.4, 5.3],
  ];
  for (const [px, pz] of pillarOffsets) {
    addBox(sanctum, 0.5, 3.1, 0.5, 0xc7b192, px, 2.15, pz);
  }

  // Dwajasthambam (Golden Flagstaff) & Nandi Mandapam
  const flagStaff = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 6.2, 12), goldMat);
  flagStaff.position.set(0, 3.2, 5.5);
  flagStaff.castShadow = true;
  scene.add(flagStaff);
  addBox(scene, 1.4, 0.8, 1.4, 0xb8a386, 0, 0.5, 5.5);
  // Nandi stylized sculpture
  addBox(scene, 1.1, 0.65, 1.5, 0x4b5563, 0, 0.95, 4.1);
  addBox(scene, 0.55, 0.55, 0.6, 0x4b5563, 0, 1.35, 3.45);

  // Oil Lamps (Vilakku) around courtyard
  const lampPositions = [
    [-4.8, 6.5], [4.8, 6.5],
    [-4.8, -6.5], [4.8, -6.5],
  ];
  for (const [lx, lz] of lampPositions) {
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.25, 1.4, 8), goldMat);
    stand.position.set(lx, 0.8, lz);
    scene.add(stand);
    const flame = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffb703 })
    );
    flame.position.set(lx, 1.6, lz);
    scene.add(flame);
    state.lamps.push(flame);
  }

  // Stylized Trees outside compound wall
  const treeCoords = [
    [-18, -14], [-18, 0], [-18, 13],
    [18, -14], [18, 13], [-10, -18], [10, -18],
  ];
  for (const [tx, tz] of treeCoords) {
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.42, 3.2, 8),
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 })
    );
    trunk.position.set(tx, 1.6, tz);
    trunk.castShadow = true;
    scene.add(trunk);
    const crown = new THREE.Mesh(
      new THREE.DodecahedronGeometry(1.85, 1),
      new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 0.85 })
    );
    crown.position.set(tx, 4.0, tz);
    crown.castShadow = true;
    scene.add(crown);
  }

  // Prakaram clockwise waypoints around the Sanctum
  const PRAKARAM_WAYPOINTS = [
    new THREE.Vector3(-7.6, 0.16, 8.2),
    new THREE.Vector3(-7.6, 0.16, -9.0),
    new THREE.Vector3(7.6, 0.16, -9.0),
    new THREE.Vector3(7.6, 0.16, 8.2),
  ];

  // Build 3D Cartoon Devotee Character
  function createCartoonDevotee(visitor) {
    const group = new THREE.Group();
    group.userData = { passCode: visitor.passCode };

    const outfitColor = new THREE.Color(visitor.avatarColor || '#FF7A00');
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6a57e, roughness: 0.65 });
    const outfitMat = new THREE.MeshStandardMaterial({ color: outfitColor, roughness: 0.6 });
    const dhotiMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.7 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.8 });

    // Ground status ring
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.8,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.58, 24), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    group.add(ring);

    // Body container (bounces while walking)
    const body = new THREE.Group();
    group.add(body);

    // Legs
    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.15, 0.55, 0);
    const lLegMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.34, 4, 8), dhotiMat);
    lLegMesh.position.y = -0.22;
    lLegMesh.castShadow = true;
    leftLeg.add(lLegMesh);
    body.add(leftLeg);

    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.15, 0.55, 0);
    const rLegMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.34, 4, 8), dhotiMat);
    rLegMesh.position.y = -0.22;
    rLegMesh.castShadow = true;
    rightLeg.add(rLegMesh);
    body.add(rightLeg);

    // Torso (kurta/saree)
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.32, 0.68, 12), outfitMat);
    torso.position.y = 0.88;
    torso.castShadow = true;
    body.add(torso);

    // Arms
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.34, 1.12, 0);
    const lArmMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.32, 4, 8), skinMat);
    lArmMesh.position.y = -0.18;
    leftArm.add(lArmMesh);
    body.add(leftArm);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.34, 1.12, 0);
    const rArmMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.32, 4, 8), skinMat);
    rArmMesh.position.y = -0.18;
    rightArm.add(rArmMesh);
    body.add(rightArm);

    // Cartoon Head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.31, 14, 14), skinMat);
    head.position.y = 1.52;
    head.castShadow = true;
    body.add(head);

    // Hair cap
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.325, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      hairMat
    );
    hair.position.y = 1.55;
    hair.rotation.x = -0.2;
    body.add(hair);

    // Cute Eyes & Red Tilak on forehead
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111827 });
    const lEye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), eyeMat);
    lEye.position.set(-0.1, 1.52, 0.28);
    const rEye = lEye.clone();
    rEye.position.x = 0.1;
    body.add(lEye, rEye);

    const tilak = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xdc2626 })
    );
    tilak.position.set(0, 1.62, 0.29);
    body.add(tilak);

    // Floating status crystal above head
    const badgeMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
    const badge = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), badgeMat);
    badge.position.y = 2.25;
    group.add(badge);

    // Group indicator (if groupSize > 1, add cute mini companion orb/child)
    if ((visitor.groupSize || 1) > 1) {
      const mini = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), outfitMat);
      mini.position.set(0.55, 0.55, -0.25);
      mini.castShadow = true;
      group.add(mini);
      const miniHead = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 10), skinMat);
      miniHead.position.set(0.55, 0.85, -0.25);
      group.add(miniHead);
    }

    group.userData.parts = {
      body,
      leftLeg,
      rightLeg,
      leftArm,
      rightArm,
      ringMat,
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
      const queuePos = new THREE.Vector3(col, 0.12, 17.5 + row * 1.5);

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
        // Transition from QUEUE -> ENTERING via IN Gate!
        if (entry.walkState === 'QUEUE') {
          entry.walkState = 'ENTERING';
          entry.target = new THREE.Vector3(0, 0.15, 8.2);
          state.inGateTimer = 2.2;
        }
        entry.data = v;
      }
    });

    // Any visitor no longer in waiting or inside -> walk out OUT Gate!
    for (const [code, entry] of state.visitors.entries()) {
      if (!activeCodes.has(code) && entry.walkState !== 'EXITING') {
        entry.walkState = 'EXITING';
        entry.target = new THREE.Vector3(19.5, 0.12, 0);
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
      state.desiredTarget = new THREE.Vector3(0, 1.5, 0);
      state.desiredSpherical = { radius: 34, theta: 0.55, phi: 1.02 };
    } else if (preset === 'IN_GATE') {
      state.desiredTarget = new THREE.Vector3(0, 2.2, 14);
      state.desiredSpherical = { radius: 18, theta: 0.35, phi: 1.1 };
    } else if (preset === 'OUT_GATE') {
      state.desiredTarget = new THREE.Vector3(13.5, 2.0, 0.5);
      state.desiredSpherical = { radius: 17, theta: 1.25, phi: 1.08 };
    } else if (preset === 'SANCTUM') {
      state.desiredTarget = new THREE.Vector3(0, 2.5, -1.5);
      state.desiredSpherical = { radius: 17, theta: 0.45, phi: 1.05 };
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

    // Smooth camera preset interpolation
    if (state.desiredSpherical) {
      state.spherical.radius += (state.desiredSpherical.radius - state.spherical.radius) * 0.08;
      state.spherical.theta += (state.desiredSpherical.theta - state.spherical.theta) * 0.08;
      state.spherical.phi += (state.desiredSpherical.phi - state.spherical.phi) * 0.08;
      if (state.desiredTarget) {
        state.cameraTarget.lerp(state.desiredTarget, 0.08);
      }
      syncCamera();
    }

    // Gate barrier arms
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

    // Flicker temple lamps subtly
    state.lamps.forEach((flame, idx) => {
      const s = 0.9 + Math.sin(now * 0.008 + idx) * 0.15;
      flame.scale.setScalar(s);
    });

    // Update every cartoon devotee
    for (const [code, entry] of state.visitors.entries()) {
      const { mesh, data, parts } = { mesh: entry.mesh, data: entry.data, parts: entry.mesh.userData.parts };
      const statusColor = getStatusColor(data);
      parts.ringMat.color.setHex(statusColor);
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

        // Cartoon walk cycle!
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

      // Spin & pulse overhead badge; pulse urgently if OVERTIME or 10m WARNING!
      parts.badge.rotation.y += dt * 2.2;
      if (data.timerState === 'OVERTIME') {
        const pulse = 1.25 + Math.sin(now * 0.012) * 0.45;
        parts.badge.scale.setScalar(pulse);
        parts.badge.position.y = 2.35 + Math.sin(now * 0.01) * 0.14;
      } else if (data.timerState === 'WARNING') {
        const warnPulse = 1.15 + Math.sin(now * 0.008) * 0.25;
        parts.badge.scale.setScalar(warnPulse);
        parts.badge.position.y = 2.28 + Math.sin(now * 0.007) * 0.08;
      } else if (state.selectedPassCode === code) {
        parts.badge.scale.setScalar(1.45);
      } else {
        parts.badge.scale.setScalar(1.0);
        parts.badge.position.y = 2.22;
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
