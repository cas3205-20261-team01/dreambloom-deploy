import * as THREE from "three";
import {
  FIREWORK_BURST_RADIUS,
  FIREWORK_COUNT,
  FIREWORK_GROUND_Y,
  FIREWORK_PARTICLES,
  FIREWORK_SKY_Y_MAX,
  FIREWORK_SKY_Y_MIN,
  FIREWORK_SPAWN_RADIUS,
  FIREWORK_TRAIL_PARTICLES,
} from "../data/world.js";
import { rand } from "../utils/random.js";

const color = new THREE.Color();
const tmpLaunch = new THREE.Vector3();
const tmpBurst = new THREE.Vector3();
const tmpDirection = new THREE.Vector3();

function createSparkTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const glow = ctx.createRadialGradient(64, 64, 0, 64, 64, 62);

  glow.addColorStop(0, "rgba(255, 255, 255, 1)");
  glow.addColorStop(0.08, "rgba(255, 246, 214, 0.96)");
  glow.addColorStop(0.22, "rgba(255, 210, 126, 0.36)");
  glow.addColorStop(0.5, "rgba(120, 190, 255, 0.08)");
  glow.addColorStop(1, "rgba(120, 190, 255, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = "rgba(255, 255, 255, 0.7)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(64, 38);
  ctx.lineTo(64, 90);
  ctx.moveTo(38, 64);
  ctx.lineTo(90, 64);
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function randomDirection(target) {
  const z = rand(-1, 1);
  const theta = rand(0, Math.PI * 2);
  const radius = Math.sqrt(Math.max(0, 1 - z * z));
  return target.set(Math.cos(theta) * radius, z, Math.sin(theta) * radius);
}

function chooseLaunchAndBurst(playerPosition) {
  const angle = rand(0, Math.PI * 2);
  const radius = rand(28, FIREWORK_SPAWN_RADIUS);
  const x = playerPosition.x + Math.cos(angle) * radius;
  const z = playerPosition.z + Math.sin(angle) * radius;
  tmpLaunch.set(
    x + rand(-8, 8),
    FIREWORK_GROUND_Y,
    z + rand(-8, 8),
  );
  tmpBurst.set(
    playerPosition.x + Math.cos(angle) * radius,
    rand(FIREWORK_SKY_Y_MIN, FIREWORK_SKY_Y_MAX),
    playerPosition.z + Math.sin(angle) * radius,
  );
  return { launch: tmpLaunch, burst: tmpBurst };
}

function createBurst(index, positions, colors, alphas, sizes) {
  const sparkCount = FIREWORK_PARTICLES - FIREWORK_TRAIL_PARTICLES;
  const launch = new THREE.Vector3();
  const burst = new THREE.Vector3();
  const directions = [];
  const speeds = [];
  const raySteps = [];
  const twinkles = [];
  const offset = index * FIREWORK_PARTICLES;

  for (let i = 0; i < sparkCount; i++) {
    if (i % 5 === 0 || directions.length === 0) {
      directions.push(randomDirection(new THREE.Vector3()).clone());
    } else {
      const previousDirection = directions[directions.length - 1];
      const nextDirection = previousDirection
        .clone()
        .add(randomDirection(new THREE.Vector3()).multiplyScalar(0.08))
        .normalize();
      directions.push(nextDirection);
    }
    speeds.push(rand(0.45, 1));
    raySteps.push(0.28 + (i % 5) * 0.18 + rand(-0.03, 0.05));
    twinkles.push(rand(0, Math.PI * 2));
  }

  return {
    age: 0,
    launchDuration: rand(0.95, 1.35),
    burstDuration: rand(1.8, 2.5),
    delay: rand(0.2, 4.6),
    launch,
    burst,
    directions,
    speeds,
    raySteps,
    twinkles,
    hue: 0,
    reset(playerPosition, delay = rand(0.6, 2.8)) {
      this.age = 0;
      this.launchDuration = rand(0.95, 1.35);
      this.burstDuration = rand(1.8, 2.5);
      this.delay = delay;
      this.hue = rand(0, 1);
      const points = chooseLaunchAndBurst(playerPosition);
      this.launch.copy(points.launch);
      this.burst.copy(points.burst);
      for (let i = 0; i < sparkCount; i++) {
        if (i % 5 === 0) {
          randomDirection(this.directions[i]);
        } else {
          this.directions[i]
            .copy(this.directions[i - 1])
            .add(randomDirection(tmpDirection).multiplyScalar(0.08))
            .normalize();
        }
        this.speeds[i] = rand(0.45, 1);
        this.raySteps[i] = 0.28 + (i % 5) * 0.18 + rand(-0.03, 0.05);
        this.twinkles[i] = rand(0, Math.PI * 2);
      }
    },
    hide() {
      for (let i = 0; i < FIREWORK_PARTICLES; i++) {
        alphas[offset + i] = 0;
        sizes[offset + i] = 0;
      }
    },
    updateLaunch(time) {
      const t = THREE.MathUtils.clamp(this.age / this.launchDuration, 0, 1);
      const lift = 1 - Math.pow(1 - t, 2.4);
      const wobbleX = Math.sin(time * 8 + this.hue * 11) * 0.8 * t;
      const wobbleZ = Math.cos(time * 7 + this.hue * 13) * 0.8 * t;
      const headX = THREE.MathUtils.lerp(this.launch.x, this.burst.x, lift) + wobbleX;
      const headY = THREE.MathUtils.lerp(this.launch.y, this.burst.y, lift);
      const headZ = THREE.MathUtils.lerp(this.launch.z, this.burst.z, lift) + wobbleZ;

      this.hide();

      for (let i = 0; i < FIREWORK_TRAIL_PARTICLES; i++) {
        const particleIndex = offset + i;
        const tailT = i / Math.max(1, FIREWORK_TRAIL_PARTICLES - 1);
        const falloff = 1 - tailT;
        const lag = tailT * (10 + t * 28);
        positions[particleIndex * 3] = headX + Math.sin(time * 10 + i) * tailT * 0.65;
        positions[particleIndex * 3 + 1] = headY - lag;
        positions[particleIndex * 3 + 2] = headZ + Math.cos(time * 9 + i) * tailT * 0.65;
        color.setHSL(0.09 + tailT * 0.04, 0.9, 0.58);
        color.multiplyScalar(2.2 * falloff);
        colors[particleIndex * 3] = color.r;
        colors[particleIndex * 3 + 1] = color.g;
        colors[particleIndex * 3 + 2] = color.b;
        alphas[particleIndex] = falloff * (0.55 + Math.sin(time * 18 + i) * 0.18);
        sizes[particleIndex] = 8 + falloff * 12;
      }
    },
    updateBurst(time) {
      const burstAge = this.age - this.launchDuration;
      const t = THREE.MathUtils.clamp(burstAge / this.burstDuration, 0, 1);
      const expansion = FIREWORK_BURST_RADIUS * (1 - Math.pow(1 - t, 3.1));
      const gravity = -32 * t * t;
      const fade = Math.pow(1 - t, 1.4);

      for (let i = 0; i < FIREWORK_TRAIL_PARTICLES; i++) {
        const particleIndex = offset + i;
        const coreFade = Math.max(0, 1 - t * 5);
        positions[particleIndex * 3] = this.burst.x;
        positions[particleIndex * 3 + 1] = this.burst.y;
        positions[particleIndex * 3 + 2] = this.burst.z;
        color.setHSL(0.1, 0.92, 0.72).multiplyScalar(2.4);
        colors[particleIndex * 3] = color.r;
        colors[particleIndex * 3 + 1] = color.g;
        colors[particleIndex * 3 + 2] = color.b;
        alphas[particleIndex] = coreFade;
        sizes[particleIndex] = 28 * coreFade;
      }

      for (let i = 0; i < sparkCount; i++) {
        const particleIndex = offset + FIREWORK_TRAIL_PARTICLES + i;
        const direction = this.directions[i];
        const speed = this.speeds[i];
        const step = this.raySteps[i];
        const sparkle = 0.72 + Math.sin(time * 24 + this.twinkles[i]) * 0.28;
        const spread = expansion * speed * step;

        positions[particleIndex * 3] = this.burst.x + direction.x * spread;
        positions[particleIndex * 3 + 1] = this.burst.y + direction.y * spread + gravity * (0.3 + step * 0.7);
        positions[particleIndex * 3 + 2] = this.burst.z + direction.z * spread;

        color.setHSL((this.hue + speed * 0.16) % 1, 0.92, 0.62);
        color.multiplyScalar(2.1);
        colors[particleIndex * 3] = color.r;
        colors[particleIndex * 3 + 1] = color.g;
        colors[particleIndex * 3 + 2] = color.b;
        alphas[particleIndex] = fade * sparkle * (1.08 - step * 0.32);
        sizes[particleIndex] = 4.2 + (1 - t) * 5.5 + speed * 2.4;
      }
    },
    update(delta, time, playerPosition, active) {
      if (!active) {
        this.age = 0;
        this.delay = Math.max(this.delay, rand(0.4, 2.2));
        this.hide();
        return;
      }

      if (this.burst.lengthSq() === 0) this.reset(playerPosition, rand(0.1, 2.4));

      this.delay -= delta;
      if (this.delay > 0) {
        this.hide();
        return;
      }

      this.age += delta;
      if (this.age >= this.launchDuration + this.burstDuration) this.reset(playerPosition);
      if (this.age < this.launchDuration) this.updateLaunch(time);
      else this.updateBurst(time);
    },
  };
}

function createFireworkMaterial(texture) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTexture: { value: texture },
      uOpacity: { value: 1 },
    },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
    vertexColors: true,
    vertexShader: `
      attribute float alpha;
      attribute float size;

      varying float vAlpha;
      varying vec3 vColor;

      void main() {
        vAlpha = alpha;
        vColor = color;

        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = size * (280.0 / max(80.0, -mvPosition.z));
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform sampler2D uTexture;
      uniform float uOpacity;

      varying float vAlpha;
      varying vec3 vColor;

      void main() {
        vec4 spark = texture2D(uTexture, gl_PointCoord);
        float alpha = spark.a * vAlpha * uOpacity;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(vColor * spark.rgb, alpha);
      }
    `,
  });
}

export function createFireworks(scene) {
  const particleCount = FIREWORK_COUNT * FIREWORK_PARTICLES;
  const positions = new Float32Array(particleCount * 3);
  const colors = new Float32Array(particleCount * 3);
  const alphas = new Float32Array(particleCount);
  const sizes = new Float32Array(particleCount);
  const geometry = new THREE.BufferGeometry();
  const texture = createSparkTexture();
  const material = createFireworkMaterial(texture);
  const bursts = [];

  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute("alpha", new THREE.BufferAttribute(alphas, 1));
  geometry.setAttribute("size", new THREE.BufferAttribute(sizes, 1));

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.visible = false;
  scene.add(points);

  for (let i = 0; i < FIREWORK_COUNT; i++) {
    bursts.push(createBurst(i, positions, colors, alphas, sizes));
  }

  return {
    points,
    update(delta, time, playerPosition, active) {
      points.visible = active;
      for (const burst of bursts) {
        burst.update(delta, time, playerPosition, active);
      }
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.color.needsUpdate = true;
      geometry.attributes.alpha.needsUpdate = true;
      geometry.attributes.size.needsUpdate = true;
    },
    dispose() {
      scene.remove(points);
      geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}
