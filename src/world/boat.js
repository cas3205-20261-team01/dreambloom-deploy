import * as THREE from "three";
import { createCanvasTexture } from "../utils/canvasTexture.js";
import { rand } from "../utils/random.js";

const tmpCameraOffset = new THREE.Vector3();
const tmpCameraEuler = new THREE.Euler();

function createWoodTexture() {
  return createCanvasTexture((ctx, canvas) => {
    ctx.fillStyle = "#6b3f1f";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let y = 0; y < canvas.height; y++) {
      const wave = Math.sin(y * 0.045) * 18 + Math.sin(y * 0.012) * 30 + rand(0, 12);
      ctx.strokeStyle = `rgba(${85 + wave * 0.8}, ${45 + wave * 0.35}, ${20 + wave * 0.15}, 0.42)`;
      ctx.beginPath();
      ctx.moveTo(0, y);

      for (let x = 0; x < canvas.width; x += 16) {
        ctx.lineTo(x, y + Math.sin(x * 0.03 + y * 0.02) * 10 + Math.sin(x * 0.08) * 4);
      }

      ctx.stroke();
    }

    ctx.strokeStyle = "rgba(30, 15, 5, 0.45)";
    ctx.lineWidth = 3;
    for (let y = 64; y < canvas.height; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y + Math.sin(y) * 5);
      ctx.stroke();
    }
  }, 1.5, 1.5);
}

function createSailTexture() {
  return createCanvasTexture((ctx, canvas) => {
    ctx.fillStyle = "#eee8d8";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let i = 0; i < 18000; i++) {
      ctx.fillStyle = `rgba(80, 70, 55, ${rand(0, 0.12)})`;
      ctx.fillRect(rand(0, canvas.width), rand(0, canvas.height), 1, 1);
    }

    ctx.strokeStyle = "rgba(130, 120, 95, 0.16)";
    for (let x = 0; x < canvas.width; x += 12) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + Math.sin(x) * 2, canvas.height);
      ctx.stroke();
    }

    ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
    for (let y = 0; y < canvas.height; y += 18) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y + Math.sin(y) * 2);
      ctx.stroke();
    }
  });
}

export function createBoat() {
  const boat = new THREE.Group();
  const woodTexture = createWoodTexture();
  const sailTexture = createSailTexture();
  const hullMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: woodTexture,
    roughness: 0.84,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const darkWoodMaterial = new THREE.MeshStandardMaterial({
    color: 0x5a2f14,
    map: woodTexture,
    roughness: 0.9,
    metalness: 0.02,
  });
  const sailMaterial = new THREE.MeshStandardMaterial({
    color: 0xf2ead8,
    map: sailTexture,
    roughness: 0.7,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.88,
  });
  const sailSeamMaterial = new THREE.MeshStandardMaterial({
    color: 0xd8caae,
    roughness: 0.82,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.58,
  });

  const length = 13.5;
  const halfLength = length / 2;
  const maxHalfWidth = 2.65;

  function widthAtZ(z) {
    const t = (z + halfLength) / length;
    return maxHalfWidth * (0.08 + 0.92 * Math.sin(Math.PI * THREE.MathUtils.clamp(t, 0, 1)));
  }

  function endRiseAtZ(z) {
    return Math.pow(Math.abs(z) / halfLength, 2.4) * 0.95;
  }

  function createCurvedSailGeometry(width, height) {
    const verticalSegments = 18;
    const horizontalSegments = 8;
    const vertices = [];
    const uvs = [];
    const indices = [];

    for (let yIndex = 0; yIndex <= verticalSegments; yIndex++) {
      const v = yIndex / verticalSegments;
      const rightEdge = width * Math.pow(Math.sin(Math.PI * v), 0.78) * (1.06 - v * 0.18);

      for (let xIndex = 0; xIndex <= horizontalSegments; xIndex++) {
        const u = xIndex / horizontalSegments;
        const x = rightEdge * u;
        const y = height * v;
        const z = Math.sin(Math.PI * u) * Math.sin(Math.PI * v) * 0.32;

        vertices.push(x, y, z);
        uvs.push(u, v);
      }
    }

    const rowSize = horizontalSegments + 1;
    for (let yIndex = 0; yIndex < verticalSegments; yIndex++) {
      for (let xIndex = 0; xIndex < horizontalSegments; xIndex++) {
        const a = yIndex * rowSize + xIndex;
        const b = a + 1;
        const c = (yIndex + 1) * rowSize + xIndex;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  }

  function createSidePlank(side, plankIndex) {
    const segments = 36;
    const vertices = [];
    const uvs = [];
    const indices = [];
    const plankHeight = 0.17;
    const baseY = -0.34 + plankIndex * 0.21;
    const xScale = 0.46 + plankIndex * 0.08;

    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const z = -halfLength + t * length;
      const width = widthAtZ(z);
      const y = baseY + endRiseAtZ(z) * 0.45 - Math.sin(t * Math.PI) * 0.06;
      const x = side * width * xScale;

      vertices.push(x, y - plankHeight * 0.5, z, x, y + plankHeight * 0.5, z);
      uvs.push(t * 4.0, 0, t * 4.0, 1);
    }

    for (let i = 0; i < segments; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(side > 0 ? a : a, side > 0 ? b : c, side > 0 ? c : b, b, d, c);
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    boat.add(new THREE.Mesh(geometry, hullMaterial));
  }

  for (const side of [-1, 1]) {
    for (let i = 0; i < 7; i++) createSidePlank(side, i);
  }

  const keel = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, length * 0.9), darkWoodMaterial);
  keel.position.set(0, -0.58, 0);
  boat.add(keel);

  for (let i = -3; i <= 3; i++) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, length * 0.58), hullMaterial);
    plank.position.set(i * 0.38, -0.34, 0.2);
    plank.rotation.z = Math.sin(i) * 0.025;
    boat.add(plank);
  }

  for (const z of [-3.5, -0.4, 2.8]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(widthAtZ(z) * 1.45, 0.16, 0.55), hullMaterial);
    seat.position.set(0, 0.54, z);
    boat.add(seat);
  }

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.17, 7.6, 18), darkWoodMaterial);
  mast.position.set(0, 3.1, -0.6);
  boat.add(mast);

  const mainSail = new THREE.Mesh(createCurvedSailGeometry(3.55, 5.82), sailMaterial);
  mainSail.position.set(0.08, 1.35, -0.44);
  mainSail.userData.basePositions = mainSail.geometry.attributes.position.array.slice();
  boat.add(mainSail);
  boat.userData.mainSail = mainSail;
  boat.userData.sailSeams = [];
  boat.userData.sailMotion = 0;
  boat.userData.lastSailTime = 0;

  for (const y of [2.35, 3.35, 4.35]) {
    const seam = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.035, 0.018), sailSeamMaterial);
    seam.position.set(0.84, y + 0.08, -0.4);
    seam.rotation.z = -0.18;
    seam.userData.baseZ = seam.position.z;
    boat.userData.sailSeams.push(seam);
    boat.add(seam);
  }

  const bowPost = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.75, 0.38), darkWoodMaterial);
  bowPost.position.set(0, 0.55, -halfLength - 0.06);
  bowPost.rotation.x = -0.22;
  boat.add(bowPost);

  boat.traverse((object) => {
    if (object.isMesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });
  boat.userData.dispose = () => {
    woodTexture.dispose();
    sailTexture.dispose();
  };

  return boat;
}

export function syncBoatToCamera({
  boat,
  playerPosition,
  headingYaw,
  time,
  cameraOffset,
  targetYaw,
  speedAmount = 0,
}) {
  const yawDelta = Math.atan2(Math.sin(targetYaw - headingYaw), Math.cos(targetYaw - headingYaw));
  const visualYaw = headingYaw + yawDelta * 0.18;
  boat.rotation.set(Math.sin(time * 1.1) * 0.018, visualYaw, Math.sin(time * 0.8) * 0.028);

  tmpCameraEuler.set(0, visualYaw, 0);
  const offsetWorld = tmpCameraOffset.copy(cameraOffset).applyEuler(tmpCameraEuler);
  boat.position.copy(playerPosition).sub(offsetWorld);
  boat.position.y = 0.72 + Math.sin(time * 1.4) * 0.18;

  const sail = boat.userData.mainSail;
  const basePositions = sail?.userData.basePositions;
  if (sail && basePositions) {
    const position = sail.geometry.attributes.position;
    const targetMotion = THREE.MathUtils.clamp(speedAmount, 0, 1);
    const lastSailTime = boat.userData.lastSailTime || time;
    const delta = THREE.MathUtils.clamp(time - lastSailTime, 0, 0.033);
    const damping = targetMotion > boat.userData.sailMotion ? 1.25 : 2.8;
    const blend = 1 - Math.exp(-damping * delta);
    boat.userData.sailMotion = THREE.MathUtils.lerp(boat.userData.sailMotion, targetMotion, blend);
    boat.userData.lastSailTime = time;

    const movement = boat.userData.sailMotion;
    const amplitude = 0.1 + Math.pow(movement, 1.15) * 0.86;

    for (let i = 0; i < position.count; i++) {
      const index = i * 3;
      const x = basePositions[index];
      const y = basePositions[index + 1];
      const z = basePositions[index + 2];
      const anchored = x < 0.08 ? 0 : 1;
      const heightFactor = THREE.MathUtils.clamp(y / 5.82, 0, 1);
      const wave = Math.sin(time * (2.2 + movement * 1.6) + y * 1.55 + x * 0.8);

      position.array[index + 2] = z + wave * amplitude * anchored * (0.25 + heightFactor * 0.75);
    }

    position.needsUpdate = true;
    sail.geometry.computeVertexNormals();

    for (const seam of boat.userData.sailSeams ?? []) {
      const heightFactor = THREE.MathUtils.clamp((seam.position.y - sail.position.y) / 5.82, 0, 1);
      const wave = Math.sin(time * (2.2 + movement * 1.6) + seam.position.y * 1.55 + seam.position.x * 0.8);
      seam.position.z = seam.userData.baseZ + wave * amplitude * (0.35 + heightFactor * 0.65);
    }
  }
}
