import * as THREE from "three";
import { DOCK_Z, ROUTE_MARKER_Z } from "../data/world.js";
import { rand } from "../utils/random.js";

export function createGlowingPathTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d");
  // Soft bell-shaped falloff with a long, gentle tail so the glow eases into the floor instead of ending at a defined edge.
  const gradient = ctx.createLinearGradient(0, 0, 64, 0);
  gradient.addColorStop(0, "rgba(20, 40, 90, 0)");
  gradient.addColorStop(0.1, "rgba(80, 140, 230, 0.06)");
  gradient.addColorStop(0.26, "rgba(135, 185, 250, 0.28)");
  gradient.addColorStop(0.42, "rgba(200, 225, 255, 0.7)");
  gradient.addColorStop(0.5, "rgba(255, 255, 255, 0.95)");
  gradient.addColorStop(0.58, "rgba(200, 225, 255, 0.7)");
  gradient.addColorStop(0.74, "rgba(135, 185, 250, 0.28)");
  gradient.addColorStop(0.9, "rgba(80, 140, 230, 0.06)");
  gradient.addColorStop(1, "rgba(20, 40, 90, 0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 1024);

  // Faint shimmer confined to the core
  ctx.fillStyle = "rgba(220, 235, 255, 0.45)";
  for (let i = 0; i < 40; i++) {
    ctx.fillRect(rand(24, 40), rand(0, 1024), 1, 1);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

export function createGlowingPathStrip({ curve, texture, halfWidth, y, opacity, color, repeats = 6, segmentCount = 180, depthTest = true, renderOrder = 0 }) {
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= segmentCount; i++) {
    const t = i / segmentCount;
    const point = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();
    const normal = new THREE.Vector3(tangent.z, 0, -tangent.x).normalize();

    positions.push(
      point.x - normal.x * halfWidth,
      y,
      point.z - normal.z * halfWidth,
      point.x + normal.x * halfWidth,
      y,
      point.z + normal.z * halfWidth,
    );
    const v = t * repeats;
    uvs.push(0, v, 1, v);
  }

  for (let i = 0; i < segmentCount; i++) {
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    map: texture,
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest,
    side: THREE.DoubleSide,
  }));
  mesh.renderOrder = renderOrder;
  return mesh;
}

export function createOceanRoute() {
  const group = new THREE.Group();
  const texture = createGlowingPathTexture();
  const points = [
    new THREE.Vector3(0, 0.12, 152),
    ...ROUTE_MARKER_Z.map((z) => new THREE.Vector3(Math.sin(z * 0.04) * 8, 0.12, z)),
    new THREE.Vector3(0, 0.12, DOCK_Z - 8),
  ];
  const curve = new THREE.CatmullRomCurve3(points);

  group.add(
    createGlowingPathStrip({ curve, texture, halfWidth: 20, y: 0.14, opacity: 0.18, color: 0x2a3a70 }),
    createGlowingPathStrip({ curve, texture, halfWidth: 7.2, y: 0.2, opacity: 0.68, color: 0x7fb4ff }),
  );
  group.userData.dispose = () => texture.dispose();
  return group;
}
