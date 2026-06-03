import * as THREE from "three";
import {
  ISLAND_CENTER,
  ISLAND_GROUND_Y,
  ISLAND_LAND_RADIUS,
  ISLAND_PATH_WIDTH,
  ISLAND_RADIUS,
  placeOnIslandPath,
} from "../data/world.js";
import { rand } from "../utils/random.js";
import { createGlowingPathStrip, createGlowingPathTexture } from "./paths.js";

const fireflyDummy = new THREE.Object3D();
const fireflyColor = new THREE.Color();

const GROUND_DIFFUSE_URL = new URL("../assets/textures/forest_ground_04_diff_1k.jpg", import.meta.url).href;
const GROUND_NORMAL_URL = new URL("../assets/textures/forest_ground_04_nor_gl_1k.jpg", import.meta.url).href;

function loadGroundTexture(url, srgb) {
  const texture = new THREE.TextureLoader().load(url);
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(14, 14);
  return texture;
}

function buildGround(group) {
  const geometry = new THREE.RingGeometry(0.5, ISLAND_RADIUS, 160, 64);
  const positions = geometry.attributes.position;
  const uvs = geometry.attributes.uv;

  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const y = positions.getY(i);
    const radius = Math.hypot(x, y);
    // Pull the coastline in on the dock side (local -y bearing) to carve a small
    // cove, so the boat docks in open water instead of overlapping the shore.
    const towardDock = Math.max(0, -y / Math.max(radius, 0.001));
    const landRadius = ISLAND_LAND_RADIUS - towardDock * towardDock * 10;
    // Fade the bumpy ridges out before the rim so the coastline isn't wavy, then
    // drop the ground steeply past landRadius so the shore sinks below the water.
    const ridgeFade = 1 - THREE.MathUtils.smoothstep(radius, landRadius - 22, landRadius);
    const ridge = (Math.sin(x * 0.035) * 0.6 + Math.cos(y * 0.028) * 0.5) * ridgeFade;
    const coast = THREE.MathUtils.smoothstep(radius, landRadius, ISLAND_RADIUS - 1);
    positions.setZ(i, ridge - coast * 8);
    // Planar UVs — RingGeometry's default polar UVs would streak the texture.
    uvs.setXY(i, (x / ISLAND_RADIUS + 1) / 2, (y / ISLAND_RADIUS + 1) / 2);
  }

  geometry.rotateX(-Math.PI / 2);
  geometry.computeVertexNormals();

  const diffuse = loadGroundTexture(GROUND_DIFFUSE_URL, true);
  const normal = loadGroundTexture(GROUND_NORMAL_URL, false);
  const ground = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({
      map: diffuse,
      emissiveMap: diffuse,
      normalMap: normal,
      color: 0x9098a8,
      emissive: 0x1c2740,
      emissiveIntensity: 0.85,
      roughness: 0.95,
      metalness: 0,
    }),
  );
  ground.position.copy(ISLAND_CENTER);
  ground.receiveShadow = true;
  group.add(ground);

  return [diffuse, normal];
}

function buildCurvedPath(group) {
  const pathTexture = createGlowingPathTexture();
  const curve = {
    getPointAt(t) {
      return placeOnIslandPath(t, 0).position;
    },
    getTangentAt(t) {
      return placeOnIslandPath(t, 0).tangent;
    },
  };
  // depthTest is disabled so the glow lays seamlessly over the terrain ridges.
  const haloPath = createGlowingPathStrip({
    curve,
    texture: pathTexture,
    halfWidth: ISLAND_PATH_WIDTH * 3,
    y: ISLAND_GROUND_Y + 0.04,
    opacity: 0.16,
    color: 0x3450a4,
    repeats: 5,
    segmentCount: 200,
    depthTest: false,
    renderOrder: 2,
  });
  const widePath = createGlowingPathStrip({
    curve,
    texture: pathTexture,
    halfWidth: ISLAND_PATH_WIDTH * 1.5,
    y: ISLAND_GROUND_Y + 0.06,
    opacity: 0.34,
    color: 0x5470c8,
    repeats: 5,
    segmentCount: 200,
    depthTest: false,
    renderOrder: 3,
  });
  const narrowPath = createGlowingPathStrip({
    curve,
    texture: pathTexture,
    halfWidth: ISLAND_PATH_WIDTH / 2,
    y: ISLAND_GROUND_Y + 0.08,
    opacity: 0.82,
    color: 0xb6d4ff,
    repeats: 5,
    segmentCount: 200,
    depthTest: false,
    renderOrder: 4,
  });
  group.add(haloPath, widePath, narrowPath);
  return [pathTexture];
}

function buildFireflies(group) {
  const data = [];
  const geometry = new THREE.SphereGeometry(0.24, 8, 8);
  const material = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const randomCount = 470;
  const garlandArchCount = 44;
  const garlandColumnCount = 22; 
  const garlandCount = garlandArchCount + garlandColumnCount * 2;
  const wingsCount = 30;
  const mesh = new THREE.InstancedMesh(geometry, material, randomCount + garlandCount + wingsCount);

  // Match the Bloom Arch sculpture's world transform 
  const archPlacement = placeOnIslandPath(0.06, 0);
  const archPos = archPlacement.position;
  const archYaw = Math.atan2(-archPlacement.perpRight.z, archPlacement.perpRight.x);
  const cosYaw = Math.cos(archYaw);
  const sinYaw = Math.sin(archYaw);
  const archScale = 2.5;
  const archRadius = 4;
  const archCenterY = 5;
  const archTube = 0.65; // arch torus thickness — the string winds around it
  const archSpan = 4; // half-distance between the two columns
  const columnRadius = 0.95; // pillar radius the string winds around
  const archWraps = 7; // times the string winds helically around the arch tube
  const columnWraps = 3; // winds per column
  const wingsPos = placeOnIslandPath(1, 0).position;

  const archLocalToWorld = (lx, ly, lz) => {
    const sx = lx * archScale;
    const sy = ly * archScale;
    const sz = lz * archScale;
    return new THREE.Vector3(
      archPos.x + sx * cosYaw + sz * sinYaw,
      archPos.y + sy,
      archPos.z - sx * sinYaw + sz * cosYaw,
    );
  };

  const scatteredNearArch = () => {
    const radius = rand(3, 15);
    const angle = rand(0, Math.PI * 2);
    return new THREE.Vector3(
      archPos.x + Math.cos(angle) * radius,
      ISLAND_GROUND_Y + rand(1.5, 14.5),
      archPos.z + Math.sin(angle) * radius,
    );
  };

  const pushItem = (anchor, gathered = null) => {
    data.push({
      anchor,
      gathered,
      garland: Boolean(gathered),
      phase: rand(0, Math.PI * 2),
      speed: rand(0.4, 1.2),
      ampX: rand(0.6, 2.2),
      ampY: rand(0.3, 1.5),
      ampZ: rand(0.6, 2.2),
      hue: rand(0, 1),
    });
  };

  // Ambient fireflies scattered
  for (let i = 0; i < randomCount; i++) {
    const radius = Math.sqrt(rand(0, 1)) * (ISLAND_LAND_RADIUS - 6);
    const angle = rand(0, Math.PI * 2);
    pushItem(
      new THREE.Vector3(
        ISLAND_CENTER.x + Math.cos(angle) * radius,
        ISLAND_GROUND_Y + rand(1.5, 13.5),
        ISLAND_CENTER.z + Math.sin(angle) * radius,
      ),
    );
  }

  // Garland wound over the arch
  for (let k = 0; k < garlandArchCount; k++) {
    const t = k / (garlandArchCount - 1);
    const theta = Math.PI * t;
    const phi = t * Math.PI * 2 * archWraps;
    const wrap = Math.cos(phi) * archTube;
    pushItem(
      scatteredNearArch(),
      archLocalToWorld(
        (archRadius + wrap) * Math.cos(theta),
        archCenterY + (archRadius + wrap) * Math.sin(theta),
        Math.sin(phi) * archTube,
      ),
    );
  }

  for (const side of [-1, 1]) {
    for (let k = 0; k < garlandColumnCount; k++) {
      const u = k / (garlandColumnCount - 1);
      const phi = u * Math.PI * 2 * columnWraps;
      pushItem(
        scatteredNearArch(),
        archLocalToWorld(
          side * archSpan + Math.cos(phi) * columnRadius,
          4.6 - u * 3.8,
          Math.sin(phi) * columnRadius,
        ),
      );
    }
  }

  // Fireflies lifting around the wings
  for (let i = 0; i < wingsCount; i++) {
    const radius = rand(2, 6);
    const angle = rand(0, Math.PI * 2);
    pushItem(
      new THREE.Vector3(
        wingsPos.x + Math.cos(angle) * radius,
        ISLAND_GROUND_Y + rand(3, 21),
        wingsPos.z + Math.sin(angle) * radius,
      ),
    );
  }

  for (let i = 0; i < data.length; i++) {
    const item = data[i];
    fireflyDummy.position.copy(item.anchor);
    fireflyDummy.scale.setScalar(rand(0.7, 1.5));
    fireflyDummy.updateMatrix();
    mesh.setMatrixAt(i, fireflyDummy.matrix);
    fireflyColor.setHSL(item.hue, 0.9, 0.7);
    mesh.setColorAt(i, fireflyColor);
  }

  mesh.instanceMatrix.needsUpdate = true;
  mesh.instanceColor.needsUpdate = true;
  group.add(mesh);
  return { mesh, data };
}

// Soft glow halo
function createBloomGlowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0.0, "rgba(255, 255, 255, 1)");
  gradient.addColorStop(0.32, "rgba(255, 255, 255, 0.92)");
  gradient.addColorStop(0.62, "rgba(255, 255, 255, 0.32)");
  gradient.addColorStop(1.0, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function buildGroundBlooms(group) {
  const count = 360;

  const pathPoints = [];
  for (let p = 0; p <= 30; p++) pathPoints.push(placeOnIslandPath(p / 30, 0).position);
  const pathClearance = ISLAND_PATH_WIDTH * 0.7;

  const spots = [];
  let tries = 0;
  while (spots.length < count && tries < count * 6) {
    tries++;
    const radius = Math.sqrt(rand(0, 1)) * (ISLAND_LAND_RADIUS - 12);
    const angle = rand(0, Math.PI * 2);
    const x = ISLAND_CENTER.x + Math.cos(angle) * radius;
    const z = ISLAND_CENTER.z + Math.sin(angle) * radius;

    if (pathPoints.some((p) => Math.hypot(x - p.x, z - p.z) < pathClearance)) continue;

    spots.push({ x, y: ISLAND_GROUND_Y + rand(0.5, 1.6), z });
  }

  const total = spots.length;
  const color = new THREE.Color();

  const crystalGeometry = new THREE.IcosahedronGeometry(0.27, 0);
  const crystalMaterial = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const crystals = new THREE.InstancedMesh(crystalGeometry, crystalMaterial, total);
  const dummy = new THREE.Object3D();

  // Soft additive glow halo bleeding around each crystal, like the petals.
  const glowTexture = createBloomGlowTexture();
  const positions = [];
  const colors = [];

  for (let i = 0; i < total; i++) {
    const spot = spots[i];
    color.setHSL(rand(0, 1), 0.85, rand(0.6, 0.75));

    dummy.position.set(spot.x, spot.y, spot.z);
    dummy.rotation.set(rand(0, Math.PI), rand(0, Math.PI), rand(0, Math.PI));
    dummy.scale.setScalar(rand(0.46, 1.46));
    dummy.updateMatrix();
    crystals.setMatrixAt(i, dummy.matrix);
    crystals.setColorAt(i, color);

    positions.push(spot.x, spot.y, spot.z);
    colors.push(color.r, color.g, color.b);
  }
  crystals.instanceMatrix.needsUpdate = true;
  crystals.instanceColor.needsUpdate = true;

  const glowGeometry = new THREE.BufferGeometry();
  glowGeometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  glowGeometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const glowMaterial = new THREE.PointsMaterial({
    map: glowTexture,
    size: 2.05,
    sizeAttenuation: true,
    vertexColors: true,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });

  group.add(crystals, new THREE.Points(glowGeometry, glowMaterial));
  return glowTexture;
}

export function createIsland() {
  const group = new THREE.Group();
  const disposables = [];

  disposables.push(...buildGround(group));
  disposables.push(...buildCurvedPath(group));
  const fireflies = buildFireflies(group);
  disposables.push(buildGroundBlooms(group));

  // archGather (0→1) tracks how clustered the Bloom Arch petals are
  group.userData.update = (time, archGather = 0) => {
    for (let i = 0; i < fireflies.data.length; i++) {
      const item = fireflies.data[i];
      let baseX = item.anchor.x;
      let baseY = item.anchor.y;
      let baseZ = item.anchor.z;
      let ampScale = 1;
      if (item.garland) {
        baseX += (item.gathered.x - baseX) * archGather;
        baseY += (item.gathered.y - baseY) * archGather;
        baseZ += (item.gathered.z - baseZ) * archGather;
        ampScale = 1 - archGather * 0.82;
      }
      fireflyDummy.position.set(
        baseX + Math.sin(time * item.speed + item.phase) * item.ampX * ampScale,
        baseY + Math.sin(time * item.speed * 0.7 + item.phase * 1.3) * item.ampY * ampScale,
        baseZ + Math.cos(time * item.speed * 1.1 + item.phase * 0.9) * item.ampZ * ampScale,
      );
      const pulse = 0.5 + 0.5 * Math.sin(time * (item.speed + 1) + item.phase);
      fireflyDummy.scale.setScalar(0.6 + pulse * 0.7);
      fireflyDummy.updateMatrix();
      fireflies.mesh.setMatrixAt(i, fireflyDummy.matrix);
      fireflyColor.setHSL(item.hue, 0.9, 0.45 + pulse * 0.45);
      fireflies.mesh.setColorAt(i, fireflyColor);
    }
    fireflies.mesh.instanceMatrix.needsUpdate = true;
    fireflies.mesh.instanceColor.needsUpdate = true;
  };

  group.userData.dispose = () => {
    for (const item of disposables) item.dispose?.();
  };

  return group;
}
