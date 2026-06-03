import * as THREE from "three";
import { MeshSurfaceSampler } from "three/addons/math/MeshSurfaceSampler.js";
import * as BufferGeometryUtils from "three/addons/utils/BufferGeometryUtils.js";
import {
  BACKGROUND_ISLAND_SCULPTURES,
  MAIN_ISLAND_SCULPTURES,
  OCEAN_SCULPTURES,
} from "../data/sculptures.js";
import {
  ISLAND_GROUND_Y,
  PETAL_COUNT,
  PETAL_FAR_MAX,
  PETAL_FAR_REF,
  PETAL_SIZE,
  PETAL_STATE,
  RAIN_AREA,
  RAIN_BOTTOM,
  RAIN_TOP,
  RESET_DURATION,
  SCULPTURE_DURATION,
  TORNADO_DURATION,
  placeOnIslandPath,
} from "../data/world.js";
import { rand } from "../utils/random.js";

const tmpColor = new THREE.Color();
const tmpPlayerFlat = new THREE.Vector3();
const tmpZoneFlat = new THREE.Vector3();
const tmpLocalTarget = new THREE.Vector3();
const tmpAnimalDelta = new THREE.Vector3();
const tmpYAxis = new THREE.Vector3(0, 1, 0);
const dummy = new THREE.Object3D();
const ANIMATED_ANIMAL_SHAPES = ["deer", "rabbit", "unicorn"];
const ANIMATED_TREE_SHAPES = ["tree", "willow"];
const ANIMATED_OCEAN_SHAPES = ["dolphin", "turtle", "jellyfish", "coralReef"];
const resetColor = new THREE.Color(0.8, 0.8, 0.82);

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeInCubic(t) {
  return t * t * t;
}

function petalDensityBoost(scale = 1) {
  return THREE.MathUtils.clamp(1 + Math.max(0, scale - 2.4) * 0.16, 1, 1.42);
}

function cleanGeom(geometry) {
  const source = geometry.index ? geometry.toNonIndexed() : geometry;
  for (const key of Object.keys(source.attributes)) {
    if (key !== "position" && key !== "normal" && key !== "uv") source.deleteAttribute(key);
  }
  if (source !== geometry) geometry.dispose();
  return source;
}

function mergeParts(parts) {
  const cleaned = parts.map(cleanGeom);
  const merged = BufferGeometryUtils.mergeGeometries(cleaned);
  for (const geometry of cleaned) geometry.dispose?.();
  return merged;
}

function makeFeather(length, width) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(width * 0.6, length * 0.15, width * 0.55, length * 0.7, 0, length);
  shape.bezierCurveTo(-width * 0.55, length * 0.7, -width * 0.6, length * 0.15, 0, 0);
  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.03,
    bevelThickness: 0.03,
  });
}

function computeIslandYRotation(spot) {
  if (spot.axis === "across") {
    return Math.atan2(-spot.perpRight.z, spot.perpRight.x);
  }
  if (spot.axis === "wings") {
    return Math.atan2(-spot.tangent.x, -spot.tangent.z);
  }

  const side = Math.sign(spot.sideOffset || 0);
  if (side === 0) return 0;
  // Stand the body parallel to the path
  const dirX = spot.tangent.x * side;
  const dirZ = spot.tangent.z * side;
  return Math.atan2(-dirZ, dirX);
}

function getShapeFactory(shape) {
  const factory = SCULPTURE_SHAPES[shape];
  if (!factory) throw new Error(`Unknown sculpture shape: ${shape}`);
  return factory;
}

function createIslandSculptureDefinition(data, index, isBackground = false) {
  const placement = placeOnIslandPath(data.pathT, data.sideOffset, ISLAND_GROUND_Y);
  const spot = { ...data, ...placement };
  const triggerRadius = data.trigger ?? 22;

  return {
    name: data.name ?? `Quiet ${data.shape} ${index + 1}`,
    shape: data.shape,
    position: placement.position,
    triggerRadius,
    exitRadius: triggerRadius + Math.max(5, triggerRadius * 0.34),
    baseHue: data.hue,
    baseColor: new THREE.Color().setHSL(data.hue, 0.58, isBackground ? 0.36 : 0.44).getHex(),
    scale: data.scale,
    y: ISLAND_GROUND_Y + 6,
    geometry: getShapeFactory(data.shape),
    surface: "island",
    petalCount: data.petals,
    petalSizeMul: data.sizeMul,
    groundBased: !data.isWings,
    isWings: Boolean(data.isWings),
    sculptureCenterY: data.sculptureCenterY,
    yRotation: computeIslandYRotation(spot),
  };
}

export function createSculptureDefinitions() {
  return [
    ...OCEAN_SCULPTURES.map((definition) => ({
      ...definition,
      geometry: getShapeFactory(definition.shape),
    })),
    ...MAIN_ISLAND_SCULPTURES.map((spot, index) => createIslandSculptureDefinition(spot, index, false)),
    ...BACKGROUND_ISLAND_SCULPTURES.map((spot, index) => createIslandSculptureDefinition(spot, index, true)),
  ];
}

function createPetalTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");

  const halo = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  halo.addColorStop(0.0, "rgba(255, 226, 244, 0.5)");
  halo.addColorStop(0.45, "rgba(214, 158, 230, 0.2)");
  halo.addColorStop(0.8, "rgba(150, 110, 205, 0.06)");
  halo.addColorStop(1.0, "rgba(120, 90, 180, 0)");
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const glow = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  glow.addColorStop(0.0, "rgba(255, 246, 251, 0.82)");
  glow.addColorStop(0.4, "rgba(255, 184, 222, 0.46)");
  glow.addColorStop(0.78, "rgba(178, 122, 220, 0.16)");
  glow.addColorStop(1.0, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.moveTo(64, 10);
  ctx.bezierCurveTo(112, 32, 108, 95, 64, 120);
  ctx.bezierCurveTo(20, 95, 16, 32, 64, 10);
  ctx.closePath();
  ctx.fill();

  const streak = ctx.createLinearGradient(64, 12, 64, 116);
  streak.addColorStop(0.0, "rgba(255, 255, 255, 0.42)");
  streak.addColorStop(0.5, "rgba(255, 255, 255, 0.15)");
  streak.addColorStop(1.0, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = streak;
  ctx.beginPath();
  ctx.moveTo(64, 12);
  ctx.bezierCurveTo(70, 42, 70, 84, 64, 112);
  ctx.bezierCurveTo(58, 84, 58, 42, 64, 12);
  ctx.closePath();
  ctx.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createSculptureZones(scene, petalTexture) {
  const zones = [];

  for (const definition of createSculptureDefinitions()) {
    const size = PETAL_SIZE * (definition.petalSizeMul ?? 1);
    const geometry = new THREE.PlaneGeometry(size, size * 1.3);
    const material = new THREE.MeshBasicMaterial({
      map: petalTexture,
      color: new THREE.Color(1.16, 1.16, 1.16),
      transparent: true,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    });
    zones.push(new SculptureZone(scene, material, geometry, definition));
  }

  return zones;
}

export function createSculptureSystem(scene) {
  const petalTexture = createPetalTexture();
  const zones = createSculptureZones(scene, petalTexture);

  return {
    zones,
    dispose() {
      for (const zone of zones) zone.dispose();
      petalTexture.dispose();
    },
  };
}

export class SculptureZone {
  constructor(scene, material, geometry, definition) {
    Object.assign(this, definition);
    this.scene = scene;
    this.densityBoost = petalDensityBoost(this.scale);
    this.petalCount = Math.round((this.petalCount ?? PETAL_COUNT) * this.densityBoost);
    this.state = PETAL_STATE.RAIN;
    this.stateTime = 0;
    this.completed = false;
    this.particles = [];
    this.distance = Infinity;
    this.distanceScale = 1;

    this.mesh = new THREE.InstancedMesh(geometry, material, this.petalCount);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor?.setUsage?.(THREE.DynamicDrawUsage);
    scene.add(this.mesh);

    this.sampleTargets();
    this.initParticles();
  }

  sampleTargets() {
    const geometry = this.geometry();
    geometry.scale(this.scale, this.scale, this.scale);
    geometry.computeBoundingBox();

    if (this.groundBased) {
      const box = geometry.boundingBox;
      const centerX = (box.min.x + box.max.x) / 2;
      const centerZ = (box.min.z + box.max.z) / 2;
      geometry.translate(-centerX, -box.min.y, -centerZ);
      if (this.yRotation) geometry.rotateY(this.yRotation);
      geometry.translate(this.position.x, this.position.y, this.position.z);
    } else {
      geometry.center();
      if (this.yRotation) geometry.rotateY(this.yRotation);
      geometry.translate(this.position.x, this.sculptureCenterY ?? this.y, this.position.z);
    }

    geometry.computeBoundingBox();
    this.sculptureCenterY = (geometry.boundingBox.min.y + geometry.boundingBox.max.y) / 2;
    // Only the wings sculpture needs its bounds retained (for the rainbow gradient).
    if (this.isWings) this.targetBox = geometry.boundingBox.clone();
    if (
      ANIMATED_ANIMAL_SHAPES.includes(this.shape) ||
      ANIMATED_TREE_SHAPES.includes(this.shape) ||
      ANIMATED_OCEAN_SHAPES.includes(this.shape)
    ) {
      this.localTargetBox = new THREE.Box3();
    }

    const samplerMesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
    const sampler = new MeshSurfaceSampler(samplerMesh).build();
    const position = new THREE.Vector3();
    const normal = new THREE.Vector3();
    const forward = new THREE.Vector3(0, 0, 1);
    const quaternion = new THREE.Quaternion();

    this.targets = [];
    for (let i = 0; i < this.petalCount; i++) {
      sampler.sample(position, normal);
      quaternion.setFromUnitVectors(forward, normal.normalize());
      tmpLocalTarget.copy(position).sub(this.position);
      if (this.yRotation) tmpLocalTarget.applyAxisAngle(tmpYAxis, -this.yRotation);
      this.localTargetBox?.expandByPoint(tmpLocalTarget);
      this.targets.push({
        position: position.clone(),
        localPosition: tmpLocalTarget.clone(),
        rotation: new THREE.Euler().setFromQuaternion(quaternion),
      });
    }

    geometry.dispose();
  }

  initParticles() {
    for (let i = 0; i < this.petalCount; i++) {
      this.particles.push(this.createParticle(i));
    }
  }

  createParticle(index) {
    const target = this.targets[index] ?? {
      position: this.position.clone().setY(this.sculptureCenterY ?? this.y),
      rotation: new THREE.Euler(),
    };
    return {
      targetColor: this.sculptureTargetColor(target.position),
      pos: this.randomRainPosition(),
      rot: new THREE.Euler(rand(0, Math.PI * 2), rand(0, Math.PI * 2), rand(0, Math.PI * 2)),
      scale: rand(0.4, 0.9),
      currentScale: 0.5,
      fallSpeed: rand(0.7, 1.8),
      swayAmp: rand(0.25, 0.75),
      swayFreq: rand(0.4, 1.2),
      swayPhase: rand(0, Math.PI * 2),
      rotSpeed: new THREE.Vector3(rand(-1.4, 1.4), rand(-1.4, 1.4), rand(-1.4, 1.4)),
      tornadoAngle: rand(0, Math.PI * 2),
      tornadoSpinSpeed: rand(2.6, 5.2),
      tornadoRadiusFinal: rand(0.4, this.isWings ? 2 : 1.35),
      tornadoHeightFinal: (this.sculptureCenterY ?? this.y) - 3 + rand(0, 6),
      swirlAmp: rand(this.isWings ? 2 : 1.2, this.isWings ? 5 : 3.2),
      targetPos: target.position.clone(),
      localTargetPos: target.localPosition?.clone() ?? new THREE.Vector3(),
      targetRot: target.rotation.clone(),
      targetScale: rand(this.isWings ? 0.52 : 0.39, this.isWings ? 0.92 : 0.7) * Math.sqrt(this.densityBoost),
      startPos: new THREE.Vector3(),
      startRot: new THREE.Euler(),
      startScale: 0.5,
      startColor: new THREE.Color(1, 1, 1),
      color: new THREE.Color(1, 1, 1),
      resetTarget: null,
      twinklePhase: rand(0, Math.PI * 2),
      twinkleSpeed: rand(1.5, 5),
    };
  }

  sculptureTargetColor(targetPosition) {
    if (this.shape === "turtle") {
      const localY = targetPosition.y - (this.sculptureCenterY ?? this.y);
      const localZ = targetPosition.z - this.position.z;
      const isShell = localY > -0.18 && Math.abs(localZ) < this.scale * 2.65;
      if (isShell) return new THREE.Color().setHSL(0.16 + rand(-0.025, 0.025), 0.74, rand(0.44, 0.56));
      return new THREE.Color().setHSL(0.38 + rand(-0.04, 0.04), 0.62, rand(0.36, 0.48));
    }

    if (this.shape === "coralReef") {
      // Brighter, more varied hues so each thin branch stands out.
      return new THREE.Color().setHSL((this.baseHue + rand(-0.06, 0.1) + 1) % 1, 0.9, rand(0.74, 0.92));
    }

    return this.wingsRainbowColor(targetPosition);
  }

  wingsRainbowColor(targetPosition) {
    if (!this.isWings || !this.targetBox) {
      return new THREE.Color().setHSL((this.baseHue + rand(-0.09, 0.09) + 1) % 1, 0.94, rand(0.66, 0.84));
    }
    const centerX = (this.targetBox.min.x + this.targetBox.max.x) / 2;
    const halfSpan = Math.max(0.001, (this.targetBox.max.x - this.targetBox.min.x) / 2);
    const t = THREE.MathUtils.clamp(Math.abs(targetPosition.x - centerX) / halfSpan, 0, 1);
    return new THREE.Color().setHSL((t * 0.82 + rand(-0.04, 0.04) + 1) % 1, 0.98, rand(0.68, 0.88));
  }

  randomRainPosition() {
    const bottom = this.surface === "island" ? this.position.y + 0.2 : RAIN_BOTTOM;
    const top = this.surface === "island" ? this.position.y + 25 : RAIN_TOP;
    return new THREE.Vector3(
      this.position.x + rand(-RAIN_AREA, RAIN_AREA),
      rand(bottom, top),
      this.position.z + rand(-RAIN_AREA, RAIN_AREA),
    );
  }

  snapshot() {
    for (const particle of this.particles) {
      particle.startPos.copy(particle.pos);
      particle.startRot.copy(particle.rot);
      particle.startColor.copy(particle.color);
      particle.startScale = particle.currentScale;
    }
  }

  setState(state) {
    this.snapshot();
    this.state = state;
    this.stateTime = 0;
    if (state === PETAL_STATE.SCULPTURE) this.completed = true;
    if (state === PETAL_STATE.RESET) {
      for (const particle of this.particles) particle.resetTarget = null;
    }
  }

  updateRain(particle, delta, time, index) {
    particle.pos.y -= particle.fallSpeed * delta;
    particle.pos.x += Math.sin(time * particle.swayFreq + particle.swayPhase) * particle.swayAmp * delta;
    particle.pos.z += Math.cos(time * particle.swayFreq * 0.8 + particle.swayPhase) * particle.swayAmp * delta;

    const bottom = this.surface === "island" ? this.position.y + 0.2 : RAIN_BOTTOM;
    const top = this.surface === "island" ? this.position.y + 25 : RAIN_TOP;

    if (particle.pos.y < bottom) {
      particle.pos.copy(this.randomRainPosition());
      particle.pos.y = top + rand(0, 3);
    }

    particle.rot.x += particle.rotSpeed.x * delta;
    particle.rot.y += particle.rotSpeed.y * delta;
    particle.rot.z += particle.rotSpeed.z * delta;

    const flicker = 0.9 + 0.26 * Math.sin(time * 3 + index * 0.21);
    particle.color.setRGB(flicker, flicker, flicker * 1.04);
    particle.currentScale = particle.scale;
  }

  updateTornado(particle, delta) {
    const t = Math.min(this.stateTime / TORNADO_DURATION, 1);
    const eased = easeInOutCubic(t);
    const angle = particle.tornadoAngle + particle.tornadoSpinSpeed * this.stateTime;
    const radius = THREE.MathUtils.lerp(this.isWings ? 14 : 8, particle.tornadoRadiusFinal, eased);

    particle.pos.x = THREE.MathUtils.lerp(particle.startPos.x, this.position.x + Math.cos(angle) * radius, eased);
    particle.pos.y = THREE.MathUtils.lerp(particle.startPos.y, particle.tornadoHeightFinal, eased);
    particle.pos.z = THREE.MathUtils.lerp(particle.startPos.z, this.position.z + Math.sin(angle) * radius, eased);
    // Coherent vortex spin — mostly about the vertical axis, like leaves caught in
    // a whirlwind, instead of frantic tumbling that flashes the flat quads.
    particle.rot.x += particle.rotSpeed.x * delta * 1.4;
    particle.rot.y += (particle.tornadoSpinSpeed * 0.4 + particle.rotSpeed.y) * delta;
    particle.rot.z += particle.rotSpeed.z * delta * 1.4;
    particle.color.copy(tmpColor.copy(particle.startColor).lerp(particle.targetColor, eased * 0.4));
    particle.currentScale = particle.scale;
  }

  updateSculpture(particle, time, index) {
    const t = Math.min(this.stateTime / SCULPTURE_DURATION, 1);
    const eased = easeInOutCubic(t);
    const collapse = Math.sin(eased * Math.PI);
    const swirlAngle = particle.tornadoAngle + this.stateTime * particle.tornadoSpinSpeed;
    const swirl = collapse * particle.swirlAmp;

    particle.pos.lerpVectors(particle.startPos, particle.targetPos, eased);
    particle.pos.x += Math.cos(swirlAngle) * swirl;
    particle.pos.z += Math.sin(swirlAngle) * swirl;
    particle.pos.y += Math.sin(swirlAngle * 0.6) * swirl * 0.4;

    particle.rot.x = THREE.MathUtils.lerp(particle.startRot.x, particle.targetRot.x, eased);
    particle.rot.y = THREE.MathUtils.lerp(particle.startRot.y, particle.targetRot.y, eased);
    particle.rot.z = THREE.MathUtils.lerp(particle.startRot.z, particle.targetRot.z, eased);
    particle.rot.x += Math.sin(time * 4 + index) * collapse * 0.5;
    particle.rot.z += Math.cos(time * 3.3 + index) * collapse * 0.5;

    particle.color.copy(tmpColor.copy(particle.startColor).lerp(particle.targetColor, eased));
    particle.currentScale = THREE.MathUtils.lerp(particle.startScale, particle.targetScale, eased);

    if (t >= 1) {
      const shimmer = this.isWings ? 0.25 : 0.13;
      particle.pos.x += Math.sin(time * 2.0 + index * 0.71) * shimmer;
      particle.pos.y += Math.cos(time * 1.7 + index * 0.43) * shimmer;
      particle.pos.z += Math.sin(time * 1.3 + index * 0.59) * shimmer;

      if (this.isWings) {
        const twinkle = 1.18 + 0.62 * Math.sin(time * particle.twinkleSpeed + particle.twinklePhase);
        const pulse = 1.0 + 0.32 * Math.sin(time * 1.5 + index * 0.18);
        particle.color.copy(particle.targetColor).multiplyScalar(pulse * twinkle);
        particle.currentScale = particle.targetScale * (1.0 + 0.13 * Math.sin(time * 1.4 + index * 0.1));
      } else {
        particle.color.copy(particle.targetColor).multiplyScalar(1.18 + 0.34 * Math.sin(time * 1.8 + index * 0.2));
        particle.currentScale = particle.targetScale * (1.0 + 0.09 * Math.sin(time * 1.2 + index * 0.15));
      }

      this.updateCompletedAnimalMotion(particle, time);
      this.updateCompletedTreeMotion(particle, time, index);
      this.updateCompletedOceanMotion(particle, time);
    }

    // Grow petals with viewing distance so on-screen coverage stays roughly
    // constant — keeps the form solid from afar without raising the petal count.
    particle.currentScale *= this.distanceScale;
  }

  updateCompletedAnimalMotion(particle, time) {
    if (!ANIMATED_ANIMAL_SHAPES.includes(this.shape) || !this.localTargetBox) return;

    const local = particle.localTargetPos;
    const box = this.localTargetBox;
    const height = Math.max(0.001, box.max.y - box.min.y);
    const spanX = Math.max(0.001, box.max.x - box.min.x);
    const spanZ = Math.max(0.001, box.max.z - box.min.z);
    const bodyTop = THREE.MathUtils.clamp((local.y - box.min.y) / height, 0, 1);
    const front = THREE.MathUtils.clamp((local.x - box.min.x) / spanX, 0, 1);
    const side = THREE.MathUtils.clamp((local.z - box.min.z) / spanZ, 0, 1);
    const lowerBody = 1 - THREE.MathUtils.smoothstep(bodyTop, 0.18, 0.46);
    const footWeight = 1 - THREE.MathUtils.smoothstep(bodyTop, 0.08, 0.28);
    const upperWeight = THREE.MathUtils.smoothstep(bodyTop, 0.32, 0.86);
    const motionScale = 1.35;
    const runSpeed = this.shape === "rabbit" ? 4.8 : 3.6;
    const travelSpeed = this.shape === "rabbit" ? 1.12 : 0.82;
    const turnSpeed = this.shape === "rabbit" ? 1.35 : 0.95;
    const travelScale = (this.shape === "rabbit" ? 2.8 : 2.15) * motionScale;
    const turnScale = (this.shape === "rabbit" ? 0.42 : 0.32) * motionScale;
    const travelPhase = time * travelSpeed + this.position.x * 0.04 + this.position.z * 0.015;
    const turn = Math.sin(time * turnSpeed + this.position.z * 0.02) * turnScale;
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    const rotatedX = local.x * cos - local.z * sin;
    const rotatedZ = local.x * sin + local.z * cos;
    const travel = Math.sin(travelPhase) * travelScale;
    const stride = Math.sin(time * runSpeed + local.x * 1.25);
    const oppositeStride = Math.sin(time * runSpeed + local.x * 1.25 + Math.PI);
    const hop = Math.max(0, Math.sin(time * runSpeed - 0.4));
    const frontLeg = THREE.MathUtils.smoothstep(front, 0.58, 0.92);
    const backLeg = 1 - THREE.MathUtils.smoothstep(front, 0.12, 0.42);
    const legPhase = frontLeg * stride + backLeg * oppositeStride;
    const sideSwing = Math.sin(time * runSpeed * 0.5 + side * Math.PI * 2);
    const hopScale = (this.shape === "rabbit" ? 0.82 : 0.52) * motionScale;
    const strideScale = (this.shape === "rabbit" ? 0.44 : 0.34) * motionScale;

    tmpAnimalDelta.set(rotatedX - local.x + travel, 0, rotatedZ - local.z);
    if (this.yRotation) tmpAnimalDelta.applyAxisAngle(tmpYAxis, this.yRotation);
    particle.pos.add(tmpAnimalDelta);

    particle.pos.y += hop * hopScale * (0.45 + upperWeight * 0.55);
    particle.pos.x += Math.sin(time * runSpeed * 0.5) * 0.42 * motionScale * (0.35 + upperWeight * 0.65);
    particle.pos.z += sideSwing * 0.24 * motionScale * upperWeight;
    particle.pos.x += legPhase * strideScale * 1.35 * lowerBody;
    particle.pos.y += Math.abs(legPhase) * 0.42 * footWeight;
    particle.rot.y += turn * (0.45 + upperWeight * 0.55);
    particle.rot.z += Math.sin(time * runSpeed * 0.5) * 0.24 * motionScale * upperWeight;
    particle.rot.x += legPhase * 0.28 * motionScale * lowerBody;
  }

  updateCompletedTreeMotion(particle, time, index) {
    if (!ANIMATED_TREE_SHAPES.includes(this.shape) || !this.localTargetBox) return;

    const local = particle.localTargetPos;
    const box = this.localTargetBox;
    const height = Math.max(0.001, box.max.y - box.min.y);
    const crownWeight = THREE.MathUtils.smoothstep((local.y - box.min.y) / height, 0.28, 1);
    const branchWeight = THREE.MathUtils.smoothstep(Math.abs(local.x) + Math.abs(local.z), 0.45 * this.scale, 1.8 * this.scale);
    const windPhase = time * 1.15 + this.position.x * 0.03 + this.position.z * 0.021;
    const gust = Math.sin(windPhase + local.y * 0.18) + Math.sin(windPhase * 0.63 + index * 0.11) * 0.45;
    const sway = gust * crownWeight * (0.3 + branchWeight * 0.36);

    tmpAnimalDelta.set(sway, Math.sin(windPhase * 0.82 + index * 0.07) * crownWeight * 0.08, sway * 0.52);
    if (this.yRotation) tmpAnimalDelta.applyAxisAngle(tmpYAxis, this.yRotation);
    particle.pos.add(tmpAnimalDelta);
    particle.rot.z += sway * 0.055;
    particle.rot.x += Math.sin(windPhase * 0.74 + local.z * 0.2) * crownWeight * 0.055;
  }

  updateCompletedOceanMotion(particle, time) {
    if (!ANIMATED_OCEAN_SHAPES.includes(this.shape) || !this.localTargetBox) return;

    const local = particle.localTargetPos;
    const box = this.localTargetBox;
    const height = Math.max(0.001, box.max.y - box.min.y);
    const spanX = Math.max(0.001, box.max.x - box.min.x);
    const clamp = THREE.MathUtils.clamp;
    const smoothstep = THREE.MathUtils.smoothstep;

    if (this.shape === "dolphin") {
      // A leaping porpoise: the whole body rises and falls in an arc, pitching
      // nose-up as it climbs and nose-down as it dives, with the tail pumping.
      const along = clamp((local.x - box.min.x) / spanX, 0, 1); // 0 tail .. 1 head
      const tailWeight = 1 - smoothstep(along, 0.1, 0.42);
      const phase = time * 1.5 + this.position.z * 0.02;
      const leap = Math.sin(phase);
      const pitch = Math.cos(phase) * 0.3; // body pitch about local Z
      const cosP = Math.cos(pitch);
      const sinP = Math.sin(pitch);
      const rotatedX = local.x * cosP - local.y * sinP;
      const rotatedY = local.x * sinP + local.y * cosP;
      const flukePump = Math.sin(time * 3.0 + this.position.z * 0.02);
      tmpAnimalDelta.set(rotatedX - local.x, rotatedY - local.y + leap * 1.3 + flukePump * 0.85 * tailWeight, 0);
      if (this.yRotation) tmpAnimalDelta.applyAxisAngle(tmpYAxis, this.yRotation);
      particle.pos.add(tmpAnimalDelta);
      particle.rot.z += pitch * 0.5 + flukePump * 0.22 * tailWeight;
      return;
    }

    if (this.shape === "turtle") {
      // Sea-turtle "flight": the broad flippers (far from the centreline) stroke
      // up and down, front pair leading the rear, over a gentle gliding bob.
      const lateral = clamp(Math.abs(local.x) / (spanX * 0.5), 0, 1); // 0 centre .. 1 flipper tip
      const flipperWeight = smoothstep(lateral, 0.38, 1);
      const front = local.z > 0; // front flippers lead the stroke
      const side = Math.sign(local.x) || 1;
      const phase = time * 2.4 + this.position.x * 0.03 + (front ? 0 : Math.PI * 0.5);
      const stroke = Math.sin(phase);
      const amp = front ? 1.15 : 0.55;
      tmpAnimalDelta.set(0, stroke * amp * flipperWeight, -Math.abs(stroke) * 0.22 * flipperWeight);
      // Whole-body swim: glide up and down, and surge strongly fore-and-aft.
      const swim = time * 0.9 + this.position.z * 0.02;
      tmpAnimalDelta.y += Math.sin(swim) * 0.8;
      tmpAnimalDelta.z += Math.sin(swim * 0.7) * 4.5;
      if (this.yRotation) tmpAnimalDelta.applyAxisAngle(tmpYAxis, this.yRotation);
      particle.pos.add(tmpAnimalDelta);
      particle.rot.x += stroke * 0.34 * flipperWeight * side;
      return;
    }

    if (this.shape === "coralReef") {
      // Coral drifting in a slow current: branches sway, the motion growing with
      // height and with reach out from the central axis, so the tips move most.
      const heightWeight = clamp((local.y - box.min.y) / height, 0, 1);
      const reach = Math.hypot(local.x, local.z);
      const reachWeight = smoothstep(reach, 0.3 * this.scale, 1.6 * this.scale);
      const tipWeight = heightWeight * (0.4 + reachWeight * 0.6);
      const phase = time * 1.6 + this.position.x * 0.03 + this.position.z * 0.02;
      // Two-frequency gusts so the sway surges and eases instead of a flat wobble.
      const gustX = Math.sin(phase + local.y * 0.35) + 0.5 * Math.sin(phase * 1.9 + local.x * 0.5);
      const gustZ = Math.cos(phase * 0.85 + local.z * 0.3) + 0.5 * Math.cos(phase * 2.1 + local.y * 0.4);
      tmpAnimalDelta.set(gustX * 0.62 * tipWeight, Math.sin(phase * 1.1) * 0.2 * tipWeight, gustZ * 0.62 * tipWeight);
      if (this.yRotation) tmpAnimalDelta.applyAxisAngle(tmpYAxis, this.yRotation);
      particle.pos.add(tmpAnimalDelta);
      particle.rot.z += gustX * 0.09 * tipWeight;
      particle.rot.x += gustZ * 0.08 * tipWeight;
      return;
    }

    // Jellyfish: the bell pulses (contracting inward and lifting) while the
    // trailing tentacles sway, the motion growing toward their drifting tips.
    const top = clamp((local.y - box.min.y) / height, 0, 1); // 0 tentacle tip .. 1 bell crown
    const tentacleWeight = 1 - smoothstep(top, 0.12, 0.58);
    const bellWeight = smoothstep(top, 0.5, 1);
    const pulse = Math.sin(time * 1.8 + this.position.z * 0.02);
    const radial = Math.hypot(local.x, local.z) || 0.001;
    const contract = pulse * 0.5 * bellWeight;
    const drift = time * 1.8 - top * 3.0;
    tmpAnimalDelta.set(
      (-local.x / radial) * contract + Math.sin(drift + local.z * 0.6) * 0.5 * tentacleWeight,
      pulse * 0.4 * bellWeight - Math.abs(pulse) * 0.3 * tentacleWeight,
      (-local.z / radial) * contract + Math.cos(drift + local.x * 0.6) * 0.5 * tentacleWeight,
    );
    // Whole-body jet propulsion: surge up on each bell contraction, drift to and fro.
    const jet = Math.max(0, pulse);
    tmpAnimalDelta.y += jet * 0.9 - 0.35;
    tmpAnimalDelta.x += Math.sin(time * 0.7 + this.position.x * 0.03) * 0.8;
    tmpAnimalDelta.z += Math.cos(time * 0.6 + this.position.z * 0.02) * 0.6;
    if (this.yRotation) tmpAnimalDelta.applyAxisAngle(tmpYAxis, this.yRotation);
    particle.pos.add(tmpAnimalDelta);
    particle.rot.z += Math.sin(drift + local.x * 0.6) * 0.12 * tentacleWeight;
    particle.rot.x += Math.cos(drift) * 0.1 * tentacleWeight;
  }

  updateReset(particle) {
    const t = Math.min(this.stateTime / RESET_DURATION, 1);
    const eased = easeInCubic(t);

    if (!particle.resetTarget) particle.resetTarget = this.randomRainPosition();
    particle.pos.lerpVectors(particle.startPos, particle.resetTarget, eased);
    particle.rot.x += particle.rotSpeed.x * 0.024;
    particle.rot.y += particle.rotSpeed.y * 0.024;
    particle.rot.z += particle.rotSpeed.z * 0.024;
    particle.color.copy(tmpColor.copy(particle.startColor).lerp(resetColor, eased));
    particle.currentScale = THREE.MathUtils.lerp(particle.startScale, particle.scale, eased);
  }

  update(delta, time, playerPosition) {
    // Flat player→zone distance, cached for getStatusFor() (which the HUD calls
    // each frame after every zone has updated).
    const distance = tmpPlayerFlat.copy(playerPosition).setY(0).distanceTo(tmpZoneFlat.copy(this.position).setY(0));
    this.distance = distance;

    if (!this.completed && this.state === PETAL_STATE.RAIN && distance < this.triggerRadius) this.setState(PETAL_STATE.TORNADO);
    // Ocean sculptures keep forming once triggered (the boat passes too fast to
    // linger), so they finish and stay rather than scattering back to petals.
    else if (!this.completed && this.state === PETAL_STATE.TORNADO && this.surface !== "ocean" && distance > this.exitRadius) this.setState(PETAL_STATE.RESET);
    else if (!this.completed && this.state === PETAL_STATE.TORNADO && this.stateTime >= TORNADO_DURATION) this.setState(PETAL_STATE.SCULPTURE);
    else if (!this.completed && this.state === PETAL_STATE.RESET && distance < this.triggerRadius) this.setState(PETAL_STATE.TORNADO);
    else if (!this.completed && this.state === PETAL_STATE.RESET && this.stateTime >= RESET_DURATION) {
      this.state = PETAL_STATE.RAIN;
      this.stateTime = 0;
    }

    this.stateTime += delta;
    this.distanceScale = THREE.MathUtils.clamp(distance / PETAL_FAR_REF, 1, PETAL_FAR_MAX);

    for (let i = 0; i < this.particles.length; i++) {
      const particle = this.particles[i];

      if (this.state === PETAL_STATE.RAIN) this.updateRain(particle, delta, time, i);
      else if (this.state === PETAL_STATE.TORNADO) this.updateTornado(particle, delta);
      else if (this.state === PETAL_STATE.SCULPTURE) this.updateSculpture(particle, time, i);
      else if (this.state === PETAL_STATE.RESET) this.updateReset(particle);

      dummy.position.copy(particle.pos);
      dummy.rotation.copy(particle.rot);
      dummy.scale.setScalar(particle.currentScale);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i, dummy.matrix);
      this.mesh.setColorAt(i, particle.color);
    }

    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }

  gatherFactor() {
    if (this.state !== PETAL_STATE.SCULPTURE) return 0;
    return easeInOutCubic(THREE.MathUtils.clamp(this.stateTime / SCULPTURE_DURATION, 0, 1));
  }

  getStatusFor() {
    return { distance: this.distance, name: this.name, exitRadius: this.exitRadius };
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

export function makeTreeGeometry() {
  const parts = [];
  const t1 = new THREE.CylinderGeometry(0.55, 0.75, 1.0, 16);
  t1.translate(0, 0.5, 0);
  parts.push(t1);
  const t2 = new THREE.CylinderGeometry(0.42, 0.55, 1.6, 16);
  t2.translate(0, 1.7, 0);
  parts.push(t2);
  const t3 = new THREE.CylinderGeometry(0.32, 0.42, 1.2, 14);
  t3.translate(0, 3.1, 0);
  parts.push(t3);

  for (const [angZ, angY, baseY, len, thick] of [
    [Math.PI / 3, 0, 3.0, 1.1, 0.13],
    [-Math.PI / 3, 0, 3.0, 1.1, 0.13],
    [Math.PI / 3.5, Math.PI / 2, 3.2, 1.0, 0.12],
    [-Math.PI / 3.5, Math.PI / 2, 3.2, 1.0, 0.12],
    [Math.PI / 4, Math.PI / 4, 3.4, 0.8, 0.1],
    [-Math.PI / 4, Math.PI / 4, 3.4, 0.8, 0.1],
  ]) {
    const branch = new THREE.CylinderGeometry(thick * 0.55, thick, len, 8);
    branch.translate(0, len / 2, 0);
    branch.rotateZ(angZ);
    branch.rotateY(angY);
    branch.translate(0, baseY, 0);
    parts.push(branch);
  }

  const canopy = [
    [0, 4.7, 0, 1.95, 16], [-1.5, 4.5, 0.5, 1.4, 14], [1.5, 4.5, -0.5, 1.4, 14],
    [-1, 4.6, -1.3, 1.3, 14], [1, 4.6, 1.3, 1.3, 14], [0, 5.7, 0, 1.55, 16],
    [-1.2, 5.4, 1, 1.1, 12], [1.2, 5.4, -1, 1.1, 12], [0, 4.3, 1.6, 1.1, 12],
    [0, 4.3, -1.6, 1.1, 12], [-0.6, 6.4, 0.6, 1, 12], [0.6, 6.4, -0.6, 1, 12],
    [0, 6.8, 0, 0.95, 12],
  ];
  for (const [x, y, z, r, seg] of canopy) {
    const leaf = new THREE.SphereGeometry(r, seg, Math.max(seg - 2, 8));
    leaf.translate(x, y, z);
    parts.push(leaf);
  }
  return mergeParts(parts);
}

export function makeRabbitGeometry() {
  const parts = [];
  const body = new THREE.SphereGeometry(1.05, 22, 18);
  body.scale(1.35, 1, 1.15);
  body.translate(0, 1.05, 0);
  parts.push(body);
  const rump = new THREE.SphereGeometry(0.85, 18, 14);
  rump.scale(1.05, 1.1, 1.05);
  rump.translate(-0.6, 1.15, 0);
  parts.push(rump);
  const neck = new THREE.SphereGeometry(0.45, 14, 12);
  neck.translate(0.95, 1.55, 0);
  parts.push(neck);
  const head = new THREE.SphereGeometry(0.6, 22, 18);
  head.scale(1.1, 1, 1);
  head.translate(1.4, 1.85, 0);
  parts.push(head);
  const snout = new THREE.SphereGeometry(0.35, 14, 12);
  snout.scale(1.3, 0.85, 0.95);
  snout.translate(1.85, 1.7, 0);
  parts.push(snout);
  for (let side = -1; side <= 1; side += 2) {
    const eye = new THREE.SphereGeometry(0.08, 10, 10);
    eye.translate(1.65, 2, 0.32 * side);
    parts.push(eye);
    const ear = new THREE.CylinderGeometry(0.13, 0.2, 1.4, 12);
    ear.translate(0, 0.7, 0);
    ear.rotateZ(side * 0.18);
    ear.rotateX(-0.15);
    ear.translate(1.2, 2.1, 0.3 * side);
    parts.push(ear);
  }
  const tail = new THREE.SphereGeometry(0.32, 14, 14);
  tail.translate(-1.45, 1.15, 0);
  parts.push(tail);
  for (let side = -1; side <= 1; side += 2) {
    const leg = new THREE.CylinderGeometry(0.18, 0.22, 0.55, 10);
    leg.translate(0.6, 0.28, 0.45 * side);
    parts.push(leg);
    const thigh = new THREE.SphereGeometry(0.4, 14, 12);
    thigh.scale(1.3, 1, 0.95);
    thigh.translate(-0.7, 0.7, 0.55 * side);
    parts.push(thigh);
  }
  return mergeParts(parts);
}

export function makeUnicornGeometry() {
  const parts = [];
  const body = new THREE.CapsuleGeometry(0.78, 2.5, 14, 20);
  body.rotateZ(Math.PI / 2);
  body.translate(0, 1.8, 0);
  parts.push(body);
  const chest = new THREE.SphereGeometry(0.9, 18, 16);
  chest.scale(1, 1.15, 1.05);
  chest.translate(1.1, 1.8, 0);
  parts.push(chest);
  const haunch = new THREE.SphereGeometry(0.95, 18, 16);
  haunch.scale(1.1, 1.1, 1.1);
  haunch.translate(-1.1, 1.85, 0);
  parts.push(haunch);
  const neck = new THREE.CylinderGeometry(0.5, 0.65, 1.15, 14);
  neck.translate(0, 0.58, 0);
  neck.rotateZ(-Math.PI / 4.7);
  neck.translate(1.58, 2.32, 0);
  parts.push(neck);
  const head = new THREE.SphereGeometry(0.5, 16, 14);
  head.scale(1.15, 1.05, 0.95);
  head.translate(2.35, 3.15, 0);
  parts.push(head);
  const muzzle = new THREE.CylinderGeometry(0.32, 0.4, 0.85, 14);
  muzzle.rotateZ(Math.PI / 2);
  muzzle.translate(3, 2.95, 0);
  parts.push(muzzle);
  const horn = new THREE.ConeGeometry(0.15, 1.6, 16);
  horn.translate(0, 0.8, 0);
  horn.rotateX(-0.12);
  horn.translate(2.25, 3.4, 0.05);
  parts.push(horn);
  for (let side = -1; side <= 1; side += 2) {
    const ear = new THREE.ConeGeometry(0.13, 0.42, 10);
    ear.translate(0, 0.21, 0);
    ear.rotateZ(side * 0.22);
    ear.translate(2.15, 3.6, 0.38 * side);
    parts.push(ear);
    const eye = new THREE.SphereGeometry(0.09, 10, 10);
    eye.translate(2.65, 3.3, 0.32 * side);
    parts.push(eye);
  }
  for (const [x, z] of [[1.1, 0.5], [1.1, -0.5], [-1.1, 0.55], [-1.1, -0.55]]) {
    const upper = new THREE.CylinderGeometry(0.24, 0.18, 1, 10);
    upper.translate(x, 1.3, z);
    parts.push(upper);
    const lower = new THREE.CylinderGeometry(0.16, 0.14, 0.85, 10);
    lower.translate(x, 0.45, z);
    parts.push(lower);
  }
  for (let i = 0; i < 10; i++) {
    const t = i / 10;
    const tail = new THREE.SphereGeometry(0.22 - t * 0.07, 10, 8);
    tail.scale(0.7, 1.6, 0.75);
    tail.translate(-1.85 - t * 0.55, 1.7 - t * 0.45, Math.sin(t * 3) * 0.13);
    parts.push(tail);
  }
  for (let i = 0; i < 14; i++) {
    const t = i / 14;
    const mane = new THREE.SphereGeometry(0.16, 10, 10);
    mane.scale(0.5, 1.8, 0.7);
    mane.translate(0.9 + t * 1.3, 2.1 + t * 1.1, rand(-0.5, 0.5) * 0.15);
    parts.push(mane);
  }
  return mergeParts(parts);
}

export function makeDeerGeometry() {
  const parts = [];
  const body = new THREE.CapsuleGeometry(0.58, 1.95, 12, 16);
  body.rotateZ(Math.PI / 2);
  body.translate(0, 1.95, 0);
  parts.push(body);
  const chest = new THREE.SphereGeometry(0.65, 14, 12);
  chest.translate(0.95, 1.95, 0);
  parts.push(chest);
  const haunch = new THREE.SphereGeometry(0.7, 14, 12);
  haunch.translate(-0.95, 1.95, 0);
  parts.push(haunch);
  const neck = new THREE.CylinderGeometry(0.32, 0.48, 1.1, 12);
  neck.translate(0, 0.55, 0);
  neck.rotateZ(-Math.PI / 4.5);
  neck.translate(1.25, 2.5, 0);
  parts.push(neck);
  const head = new THREE.SphereGeometry(0.38, 16, 14);
  head.scale(1.45, 1.1, 0.9);
  head.translate(2.35, 3.75, 0);
  parts.push(head);
  const snout = new THREE.CylinderGeometry(0.2, 0.25, 0.45, 12);
  snout.rotateZ(Math.PI / 2);
  snout.translate(2.78, 3.6, 0);
  parts.push(snout);
  for (let side = -1; side <= 1; side += 2) {
    const ear = new THREE.SphereGeometry(0.18, 10, 10);
    ear.scale(0.55, 1.5, 0.4);
    ear.rotateZ(side * 0.35);
    ear.translate(2.1, 4.15, 0.28 * side);
    parts.push(ear);
    const beam = new THREE.CylinderGeometry(0.06, 0.09, 1.05, 8);
    beam.translate(0, 0.52, 0);
    beam.rotateZ(side * 0.32);
    beam.rotateX(-0.25);
    beam.translate(2.2 + side * 0.22, 4.25, side * 0.13);
    parts.push(beam);
    const tine = new THREE.CylinderGeometry(0.04, 0.06, 0.55, 6);
    tine.translate(0, 0.27, 0);
    tine.rotateZ(side * 0.6);
    tine.rotateX(-0.7);
    tine.translate(2.05 + side * 0.45, 4.5, side * 0.25);
    parts.push(tine);
  }
  for (const [x, z] of [[0.85, 0.42], [0.85, -0.42], [-0.85, 0.42], [-0.85, -0.42]]) {
    const upper = new THREE.CylinderGeometry(0.14, 0.11, 1.15, 8);
    upper.translate(x, 1.4, z);
    parts.push(upper);
    const lower = new THREE.CylinderGeometry(0.11, 0.08, 0.95, 8);
    lower.translate(x, 0.4, z);
    parts.push(lower);
  }
  return mergeParts(parts);
}

export function makeFlowerGeometry() {
  const parts = [];
  const stem = new THREE.CylinderGeometry(0.09, 0.16, 3.5, 14);
  stem.translate(0, 1.75, 0);
  parts.push(stem);
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2;
    const leaf = new THREE.SphereGeometry(0.45, 14, 8);
    leaf.scale(2.2, 0.18, 1);
    leaf.rotateY(angle);
    leaf.rotateZ(0.42);
    leaf.translate(Math.cos(angle) * 0.55, 1 + i * 0.45, Math.sin(angle) * 0.55);
    parts.push(leaf);
  }
  const center = new THREE.SphereGeometry(0.42, 18, 18);
  center.translate(0, 3.55, 0);
  parts.push(center);
  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 2;
    const petal = new THREE.SphereGeometry(0.52, 16, 12);
    petal.scale(1.65, 0.26, 1);
    petal.rotateY(angle);
    petal.translate(Math.cos(angle) * 0.92, 3.48, Math.sin(angle) * 0.92);
    parts.push(petal);
  }
  return mergeParts(parts);
}

export function makeWeepingWillowGeometry() {
  const parts = [];
  const trunk1 = new THREE.CylinderGeometry(0.75, 1, 1.5, 16);
  trunk1.translate(0, 0.75, 0);
  parts.push(trunk1);
  const trunk2 = new THREE.CylinderGeometry(0.55, 0.8, 2, 16);
  trunk2.translate(0, 2.5, 0);
  parts.push(trunk2);
  const crown = new THREE.SphereGeometry(0.85, 16, 14);
  crown.translate(0, 4.2, 0);
  parts.push(crown);
  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 2 + rand(0, 0.2);
    const outR = 0.9 + rand(0, 0.4);
    for (let j = 0; j < 14; j++) {
      const t = j / 14;
      const r = outR + t * (3.5 + rand(0, 0.5));
      const y = Math.max(0.4, 4.2 - t * t * 3.8);
      const seg = new THREE.SphereGeometry(0.17 - t * 0.08, 8, 8);
      seg.translate(Math.cos(angle) * r, y, Math.sin(angle) * r);
      parts.push(seg);
    }
  }
  return mergeParts(parts);
}

export function makeArchwayGeometry() {
  const parts = [];
  for (let side = -1; side <= 1; side += 2) {
    const pillar = new THREE.CylinderGeometry(0.7, 0.95, 5, 18);
    pillar.translate(side * 4, 2.5, 0);
    parts.push(pillar);
    for (let i = 0; i < 8; i++) {
      const knot = new THREE.TorusGeometry(0.8, 0.13, 8, 18);
      knot.rotateX(Math.PI / 2);
      knot.translate(side * 4, 0.5 + i * 0.65, 0);
      parts.push(knot);
    }
  }
  const arch = new THREE.TorusGeometry(4, 0.65, 16, 36, Math.PI);
  arch.translate(0, 5, 0);
  parts.push(arch);
  for (let i = 0; i <= 36; i++) {
    const t = i / 36;
    const angle = Math.PI * t;
    const x = -Math.cos(angle) * 4;
    const y = 5 + Math.sin(angle) * 4;
    const bloom = new THREE.SphereGeometry(0.28, 10, 10);
    bloom.translate(x, y, 0);
    parts.push(bloom);
  }
  return mergeParts(parts);
}

export function makeRealisticWingsGeometry() {
  const parts = [];
  for (const side of [-1, 1]) {
    const rib = (u) => ({
      x: side * (0.7 + u * 8.8),
      y: 1.8 + Math.sin(Math.min(u, 0.86) * Math.PI) * 4.2,
      z: -0.4 - u * 0.45,
    });
    // Drape a feather downward, leaning outward more toward the wingtip.
    const drape = (feather, leanBase, leanSpan, u) => {
      feather.rotateZ(-Math.PI + side * (leanBase + u * leanSpan));
    };

    // Long primary flight feathers cascading down the outer wing
    const primaries = 18;
    for (let i = 0; i < primaries; i++) {
      const u = i / (primaries - 1);
      const p = rib(0.34 + u * 0.66);
      const feather = makeFeather(4.6 + Math.sin(u * Math.PI) * 2.8 + (1 - u) * 0.8, 0.9);
      drape(feather, 0.12, 1.0, u);
      feather.translate(p.x, p.y, p.z);
      parts.push(feather);
    }

    // Secondary feathers filling the inner wing
    const secondaries = 12;
    for (let i = 0; i < secondaries; i++) {
      const u = i / (secondaries - 1);
      const p = rib(0.02 + u * 0.36);
      const feather = makeFeather(2.9 + u * 1.7, 0.74);
      drape(feather, 0.04, 0.4, u);
      feather.translate(p.x, p.y, p.z + 0.2);
      parts.push(feather);
    }

    // Two layered rows of small coverts capping the top of the wing
    for (let row = 0; row < 2; row++) {
      const coverts = 22 - row * 5;
      for (let i = 0; i < coverts; i++) {
        const u = i / (coverts - 1);
        const p = rib(0.04 + u * 0.9);
        const feather = makeFeather(Math.max(0.55, 1.1 + Math.sin(u * Math.PI) * 0.8 - row * 0.25), 0.44);
        drape(feather, 0.1, 0.7, u);
        feather.translate(p.x, p.y + 0.25, p.z + 0.5 + row * 0.22);
        parts.push(feather);
      }
    }

    // Rounded scapular cluster at the wing root
    for (let i = 0; i < 10; i++) {
      const u = i / 9;
      const p = rib(u * 0.18);
      const shoulder = new THREE.SphereGeometry(0.34 + (1 - u) * 0.22, 12, 10);
      shoulder.translate(p.x - side * 0.25, p.y - 0.15, p.z + 0.45);
      parts.push(shoulder);
    }
  }

  const body = new THREE.SphereGeometry(0.95, 18, 14);
  body.scale(0.46, 1.7, 0.66);
  body.translate(0, 1.5, 0);
  parts.push(body);
  const gem = new THREE.OctahedronGeometry(0.7, 0);
  gem.scale(1, 1.25, 1);
  gem.translate(0, 2.1, 0.5);
  parts.push(gem);
  const halo = new THREE.TorusGeometry(0.78, 0.1, 10, 36);
  halo.rotateX(Math.PI / 2.2);
  halo.translate(0, 4.7, -0.1);
  parts.push(halo);

  const merged = mergeParts(parts);
  merged.center();
  return merged;
}

export function makeDolphinGeometry() {
  const parts = [];
  // Leaping arc, tail to head.
  const curve = new THREE.CatmullRomCurve3(
    [
      [-3.0, 0.1, 0],
      [-2.3, 1.3, 0],
      [-1.2, 2.3, 0],
      [0.0, 2.75, 0],
      [1.2, 2.5, 0],
      [2.1, 1.7, 0],
      [2.8, 0.7, 0],
    ].map((p) => new THREE.Vector3(p[0], p[1], p[2])),
  );

  // Streamlined body: tapering spheres along the arc.
  const segments = 30;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const point = curve.getPoint(t);
    // Torpedo profile peaking at mid-body: a slender tail stock that swells to
    // the thickest girth at the centre, then eases gently toward a still-full
    // head (the melon caps it). The head side falls off slower than the tail.
    const sigma = t < 0.5 ? 0.28 : 0.5;
    const d = (t - 0.5) / sigma;
    const r = 0.12 + 0.82 * Math.exp(-(d * d));
    const seg = new THREE.SphereGeometry(r, 12, 10);
    seg.scale(1, 1, 0.86);
    seg.translate(point.x, point.y, point.z);
    parts.push(seg);
  }

  // Full, rounded melon flowing into a short beak.
  const head = curve.getPoint(0.93);
  const tip = curve.getPoint(1);
  const beakDir = tip.clone().sub(curve.getPoint(0.85)).normalize();
  const melon = new THREE.SphereGeometry(0.56, 16, 14);
  melon.scale(1.12, 1.06, 1);
  melon.translate(head.x + 0.08, head.y + 0.12, head.z);
  parts.push(melon);
  // Rounded jaw filling the crease where the beak meets the melon.
  const jaw = new THREE.SphereGeometry(0.36, 14, 12);
  jaw.translate(tip.x + beakDir.x * 0.1, tip.y + beakDir.y * 0.1, tip.z);
  parts.push(jaw);
  // Short beak protruding from below the melon.
  const beak = new THREE.ConeGeometry(0.2, 1.2, 12);
  beak.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), beakDir));
  beak.translate(tip.x + beakDir.x * 0.58, tip.y + beakDir.y * 0.58, tip.z + beakDir.z * 0.58);
  parts.push(beak);

  // Falcate dorsal fin near mid-body, swept back toward the tail.
  const dorsalAt = curve.getPoint(0.5);
  const dorsal = new THREE.ConeGeometry(0.6, 2.8, 14);
  dorsal.scale(1, 1, 0.34);
  dorsal.rotateZ(0.5);
  dorsal.translate(dorsalAt.x - 0.35, dorsalAt.y + 0.9, dorsalAt.z);
  parts.push(dorsal);

  // Pointed pectoral flippers on the lower front sides, angled down and back.
  const pecAt = curve.getPoint(0.7);
  for (const side of [-1, 1]) {
    const pec = new THREE.ConeGeometry(0.3, 1.3, 12);
    pec.scale(1, 1, 0.26);
    pec.rotateZ(2.15);
    pec.rotateY(side * 0.55);
    pec.translate(pecAt.x + 0.15, pecAt.y - 0.5, pecAt.z + side * 0.5);
    parts.push(pec);
  }

  // Wide, flat tail flukes swept back into a crescent with a central notch.
  const tail = curve.getPoint(0);
  for (const side of [-1, 1]) {
    const fluke = new THREE.ConeGeometry(0.5, 2.5, 12);
    fluke.rotateX((side * Math.PI) / 2);
    fluke.scale(1, 0.2, 1);
    fluke.rotateY(-side * 0.4);
    fluke.translate(tail.x - 0.45, tail.y + 0.05, tail.z + side * 0.22);
    parts.push(fluke);
  }

  // Eyes.
  for (const side of [-1, 1]) {
    const eye = new THREE.SphereGeometry(0.07, 8, 8);
    eye.translate(head.x + 0.16, head.y + 0.02, head.z + side * 0.3);
    parts.push(eye);
  }

  return mergeParts(parts);
}

export function makeCoralReefGeometry() {
  // A 3D staghorn coral: a handful of roots fan out from the base in every
  // direction, then each branch forks into fresh 3D directions (golden-angle
  // azimuths) so no two branches stay coplanar. Branches are thin, tapering and
  // kept well apart — no cross-links — so each reads as its own clear limb.
  const parts = [];
  const up = new THREE.Vector3(0, 1, 0);

  const addSegment = (start, end, thickStart, thickEnd) => {
    const delta = end.clone().sub(start);
    const length = delta.length();
    if (length <= 0.001) return;
    const direction = delta.normalize();
    const seg = new THREE.CylinderGeometry(thickEnd, thickStart, length, 7);
    seg.translate(0, length / 2, 0);
    seg.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, direction));
    seg.translate(start.x, start.y, start.z);
    parts.push(seg);
  };

  const addTip = (point, thick) => {
    const knob = new THREE.SphereGeometry(thick * 1.2, 8, 6);
    knob.translate(point.x, point.y, point.z);
    parts.push(knob);
  };

  // A unit vector perpendicular to dir at azimuth az — used to splay children
  // into genuine 3D directions rather than a single plane.
  const perpAt = (dir, az) => {
    const ref = Math.abs(dir.y) > 0.85 ? new THREE.Vector3(1, 0, 0) : up;
    const e1 = new THREE.Vector3().crossVectors(dir, ref).normalize();
    const e2 = new THREE.Vector3().crossVectors(dir, e1).normalize();
    return e1.multiplyScalar(Math.cos(az)).add(e2.multiplyScalar(Math.sin(az)));
  };

  // Grow one gently curving, tapering limb, then fork into 3D sub-branches.
  const grow = (basePos, baseDir, length, thick, depth, seed) => {
    const steps = 4;
    const stepLen = length / steps;
    let p = basePos.clone();
    let d = baseDir.clone().normalize();
    for (let s = 0; s < steps; s++) {
      d.y += 0.08; // slight upward reach
      d.add(perpAt(d, seed * 1.7 + s * 1.3).multiplyScalar(0.05)); // organic curl
      d.normalize();
      const next = p.clone().add(d.clone().multiplyScalar(stepLen));
      const t0 = s / steps;
      const t1 = (s + 1) / steps;
      addSegment(p, next, thick * (1 - t0 * 0.4), thick * (1 - t1 * 0.4));
      p = next;
    }
    if (depth <= 0) {
      addTip(p, thick * 0.62);
      return;
    }
    for (let c = 0; c < 2; c++) {
      const az = seed * 2.0 + c * 2.39996; // golden-angle spacing
      const branchAngle = 0.72 + (c % 2) * 0.22; // ~41-54° splay
      const childDir = d
        .clone()
        .multiplyScalar(Math.cos(branchAngle))
        .add(perpAt(d, az).multiplyScalar(Math.sin(branchAngle)))
        .normalize();
      grow(p.clone(), childDir, length * 0.78, thick * 0.62, depth - 1, seed + c + 1.3);
    }
    if (depth >= 2) {
      // Continue the leader upward so the colony keeps a tall core.
      const lead = d.clone();
      lead.y += 0.3;
      grow(p.clone(), lead.normalize(), length * 0.82, thick * 0.66, depth - 1, seed + 5.1);
    }
  };

  // Roots splaying out from the base in all azimuths, leaning outward.
  const roots = 7;
  for (let i = 0; i < roots; i++) {
    const az = (i / roots) * Math.PI * 2 + 0.4;
    const tilt = 0.52 + (i % 3) * 0.12; // outward lean from vertical
    const dir = new THREE.Vector3(Math.sin(tilt) * Math.cos(az), Math.cos(tilt), Math.sin(tilt) * Math.sin(az));
    const base = new THREE.Vector3(Math.cos(az) * 0.3, 0, Math.sin(az) * 0.3);
    grow(base, dir, 1.65, 0.16, 2, i * 1.7);
  }
  // Central upright trunk for a solid core.
  grow(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.05, 1, 0.04).normalize(), 1.85, 0.19, 2, 0.5);

  return mergeParts(parts);
}

export function makeTurtleGeometry() {
  const parts = [];
  // Domed carapace, longer front-to-back (+z is the head direction).
  // Low domed carapace (a flat-bottomed dome) so it reads as a shell, not a fat oval.
  const shell = new THREE.SphereGeometry(1.7, 30, 18, 0, Math.PI * 2, 0, Math.PI * 0.52);
  shell.scale(1.3, 0.5, 1.72);
  shell.translate(0, 0.05, 0);
  parts.push(shell);

  // Marginal rim hugging the shell edge.
  const rim = new THREE.TorusGeometry(1.78, 0.16, 10, 56);
  rim.rotateX(Math.PI / 2);
  rim.scale(1.16, 1, 1.52);
  rim.translate(0, 0.05, 0);
  parts.push(rim);

  // Flat plastron closing the underside.
  const belly = new THREE.SphereGeometry(1.62, 24, 10, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5);
  belly.scale(1.2, 0.16, 1.62);
  belly.translate(0, 0.05, 0);
  parts.push(belly);

  // Scute bumps across the shell.
  for (const [x, z, sx, sz] of [
    [0, 0.72, 0.78, 1.15],
    [0, -0.72, 0.78, 1.15],
    [0, 1.62, 0.58, 0.72],
    [0, -1.62, 0.58, 0.72],
    [0.82, 0.35, 0.56, 0.85],
    [-0.82, 0.35, 0.56, 0.85],
    [0.82, -0.95, 0.52, 0.75],
    [-0.82, -0.95, 0.52, 0.75],
  ]) {
    const scute = new THREE.SphereGeometry(0.36, 12, 8);
    scute.scale(sx, 0.26, sz);
    scute.translate(x, 0.72 - Math.abs(z) * 0.07, z);
    parts.push(scute);
  }
  // Neck + head.
  const neck = new THREE.CylinderGeometry(0.28, 0.42, 1.32, 12);
  neck.rotateX(Math.PI / 2.3);
  neck.translate(0, 0.38, 2.72);
  parts.push(neck);
  const head = new THREE.SphereGeometry(0.46, 16, 12);
  head.scale(0.95, 0.82, 1.36);
  head.translate(0, 0.44, 3.36);
  parts.push(head);
  // Tail.
  const tail = new THREE.ConeGeometry(0.18, 1.12, 10);
  tail.rotateX(-Math.PI / 2.1);
  tail.translate(0, 0.2, -2.76);
  parts.push(tail);
  // Flat paddle flippers, swept back; front pair large, rear pair small.
  // Built pointing outward (+X) then mirrored onto the left so both sides match.
  const flipper = (side, z, len, width, sweep, y) => {
    const f = makeFeather(len, width);
    f.rotateZ(-Math.PI / 2); // lay the blade flat, pointing +X
    f.rotateY(sweep); // sweep it back toward the tail
    f.rotateX(0.22); // lift the blade a little
    if (side < 0) f.scale(-1, 1, 1); // mirror onto the left side
    f.translate(side * 1.5, y, z);
    parts.push(f);
  };
  flipper(1, 1.4, 2.9, 0.98, 0.55, 0.12);
  flipper(-1, 1.4, 2.9, 0.98, 0.55, 0.12);
  flipper(1, -1.5, 1.9, 0.64, 0.4, 0.04);
  flipper(-1, -1.5, 1.9, 0.64, 0.4, 0.04);
  return mergeParts(parts);
}

export function makeClamGeometry() {
  // A closed scallop: two plump valves (front bulging +Z, back bulging -Z) that
  // meet at a scalloped rim, with radial flutes carved into both curved faces so
  // it reads as a solid 3D shell from every angle — not a flat fan.
  const parts = [];
  const ribs = 16;
  const phiMax = (52 * Math.PI) / 180; // fan spread either side of vertical
  const baseR = 3.3;
  const domeAmp = 1.05; // half-thickness through the middle
  const fluteDepth = 0.16; // ridge/groove relief of the flutes

  // Outer-edge radius as a function of the fan angle: slightly shorter at the
  // flanks, with a ripple that gives the crenellated scallop margin.
  const edgeR = (phi) => {
    const u = phi / phiMax; // -1..1 across the fan
    const round = baseR * (1 - 0.16 * u * u);
    const scallop = 1 + 0.1 * Math.cos(u * ribs * Math.PI);
    return round * scallop;
  };

  // One valve: a subdivided fan whose surface bulges out (sign) and is fluted.
  // The bulge envelope is zero at the hinge and the rim, so the two valves seal.
  const buildValve = (sign) => {
    const cols = 120; // around the fan
    const rows = 14; // hinge -> rim
    const grid = [];
    for (let i = 0; i <= cols; i++) {
      const phi = -phiMax + (i / cols) * phiMax * 2;
      const u = phi / phiMax;
      const rEdge = edgeR(phi);
      const flute = fluteDepth * Math.cos(u * ribs * Math.PI);
      const col = [];
      for (let j = 0; j <= rows; j++) {
        const nr = j / rows;
        const r = nr * rEdge;
        const env = Math.sin(nr * Math.PI); // 0 at hinge & rim, 1 mid
        const z = sign * env * (domeAmp + flute);
        col.push(new THREE.Vector3(Math.sin(phi) * r, Math.cos(phi) * r, z));
      }
      grid.push(col);
    }
    const verts = [];
    const tri = (p, q, r) => verts.push(p.x, p.y, p.z, q.x, q.y, q.z, r.x, r.y, r.z);
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const a = grid[i][j];
        const b = grid[i + 1][j];
        const c = grid[i + 1][j + 1];
        const d = grid[i][j + 1];
        // wind so each valve's outer face points the way it bulges
        if (sign > 0) {
          tri(a, b, c);
          tri(a, c, d);
        } else {
          tri(a, c, b);
          tri(a, d, c);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    g.computeVertexNormals();
    g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((verts.length / 3) * 2), 2));
    return g;
  };
  parts.push(buildValve(1));
  parts.push(buildValve(-1));

  // A rounded knob at each flute tip emphasises the scalloped margin.
  for (let i = 0; i < ribs; i++) {
    const phi = -phiMax + (i / (ribs - 1)) * phiMax * 2;
    const r = edgeR(phi) * 0.99;
    const knob = new THREE.SphereGeometry(0.16, 9, 7);
    knob.scale(1.1, 1.1, 0.9);
    knob.translate(Math.sin(phi) * r, Math.cos(phi) * r, 0);
    parts.push(knob);
  }

  // Umbo (hinge beak) bulging on both sides, and the two ears/auricles.
  const umbo = new THREE.SphereGeometry(0.42, 16, 12);
  umbo.scale(1.15, 0.8, 1.15);
  umbo.translate(0, -0.02, 0);
  parts.push(umbo);
  for (const side of [-1, 1]) {
    const ear = new THREE.BoxGeometry(0.95, 0.42, 0.5);
    ear.rotateZ(side * -0.2);
    ear.translate(side * 0.66, -0.02, 0);
    parts.push(ear);
  }

  return mergeParts(parts);
}

export function makeJellyfishGeometry() {
  const parts = [];
  const bellY = 2.6;
  // Smooth bell dome.
  const bell = new THREE.SphereGeometry(1.7, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.58);
  bell.scale(1.08, 0.9, 1.08);
  bell.translate(0, bellY, 0);
  parts.push(bell);

  const crown = new THREE.SphereGeometry(1.05, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.45);
  crown.scale(0.9, 0.75, 0.9);
  crown.translate(0, bellY + 0.42, 0);
  parts.push(crown);

  // Thickened frilly rim at the bell margin.
  const rim = new THREE.TorusGeometry(1.62, 0.16, 10, 48);
  rim.rotateX(Math.PI / 2);
  rim.translate(0, bellY - 0.04, 0);
  parts.push(rim);

  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const frill = new THREE.SphereGeometry(0.22, 8, 6);
    frill.scale(1.35, 0.55, 0.8);
    frill.translate(Math.cos(a) * 1.5, bellY - 0.15 + Math.sin(i * 1.7) * 0.07, Math.sin(a) * 1.5);
    parts.push(frill);
  }

  // Ruffled oral arms hanging from the centre.
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.38;
    for (let j = 0; j < 11; j++) {
      const t = j / 10;
      const seg = new THREE.SphereGeometry(0.34 - t * 0.19, 10, 8);
      const sway = Math.sin(t * Math.PI * 1.8 + i) * (0.24 + t * 0.52);
      seg.scale(1, 0.86, 1);
      seg.translate(Math.cos(a) * (0.38 + t * 0.58 + sway), bellY - 0.32 - t * 3.2, Math.sin(a) * (0.38 + t * 0.58));
      parts.push(seg);
    }
  }
  // Thin trailing tentacles from the rim.
  const tentacles = 16;
  for (let i = 0; i < tentacles; i++) {
    const a = (i / tentacles) * Math.PI * 2;
    const rx = Math.cos(a) * 1.82;
    const rz = Math.sin(a) * 1.82;
    for (let j = 0; j < 17; j++) {
      const t = j / 16;
      const seg = new THREE.SphereGeometry(0.095 - t * 0.035, 7, 6);
      const sway = Math.sin(t * Math.PI * 3.4 + i * 1.1) * (0.26 + t * 0.78);
      const flare = 1 + t * 0.42;
      seg.translate(rx * flare + Math.cos(a + Math.PI / 2) * sway, bellY - 0.18 - t * 6.1, rz * flare + Math.sin(a + Math.PI / 2) * sway);
      parts.push(seg);
    }
  }
  return mergeParts(parts);
}

const SCULPTURE_SHAPES = {
  dolphin: makeDolphinGeometry,
  coralReef: makeCoralReefGeometry,
  turtle: makeTurtleGeometry,
  clam: makeClamGeometry,
  jellyfish: makeJellyfishGeometry,
  arch: makeArchwayGeometry,
  tree: makeTreeGeometry,
  flower: makeFlowerGeometry,
  rabbit: makeRabbitGeometry,
  unicorn: makeUnicornGeometry,
  deer: makeDeerGeometry,
  willow: makeWeepingWillowGeometry,
  wings: makeRealisticWingsGeometry,
};
