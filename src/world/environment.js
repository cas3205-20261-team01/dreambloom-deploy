import * as THREE from "three";
import { Water } from "three/addons/objects/Water.js";
import { Sky } from "three/addons/objects/Sky.js";
import { SKY_RAYLEIGH, SKY_TURBIDITY } from "../data/world.js";
import { createCanvasTexture } from "../utils/canvasTexture.js";
import { rand } from "../utils/random.js";

const MOON_DISTANCE = 520;
const moonDirection = new THREE.Vector3();

function createStarTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const glow = ctx.createRadialGradient(64, 64, 0, 64, 64, 58);

  glow.addColorStop(0, "rgba(255, 255, 255, 1)");
  glow.addColorStop(0.18, "rgba(225, 238, 255, 0.92)");
  glow.addColorStop(0.45, "rgba(160, 190, 255, 0.34)");
  glow.addColorStop(1, "rgba(160, 190, 255, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createOceanWorld({ scene, renderer, params }) {
  const disposables = [];
  const hemiLight = new THREE.HemisphereLight(0xd8deea, 0x03101d, 0.82);
  const sunLight = new THREE.DirectionalLight(0xe8eefc, 0.42);
  sunLight.castShadow = true;
  scene.add(hemiLight, sunLight);

  const sky = new Sky();
  sky.scale.setScalar(10000);
  scene.add(sky);

  const waterNormals = new THREE.TextureLoader().load(
    new URL("../assets/textures/waternormals.jpg", import.meta.url).href,
    (texture) => {
      texture.wrapS = THREE.RepeatWrapping;
      texture.wrapT = THREE.RepeatWrapping;
    },
  );
  disposables.push(waterNormals);

  const water = new Water(new THREE.PlaneGeometry(10000, 10000), {
    textureWidth: 1024,
    textureHeight: 1024,
    waterNormals,
    sunDirection: new THREE.Vector3(),
    sunColor: 0xe8eefc,
    waterColor: new THREE.Color(params.waterColor),
    distortionScale: params.oceanPower,
    fog: true,
  });
  water.rotation.x = -Math.PI / 2;
  water.material.uniforms.size.value = 5.0;
  scene.add(water);

  const moonTexture = new THREE.TextureLoader().load(new URL("../assets/textures/moon.jpg", import.meta.url).href);
  moonTexture.colorSpace = THREE.SRGBColorSpace;
  disposables.push(moonTexture);

  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(8, 48, 48),
    new THREE.MeshBasicMaterial({ map: moonTexture, color: 0xf7f9ff, fog: false }),
  );
  scene.add(moon);

  const moonGlowTexture = createCanvasTexture((ctx) => {
    const glow = ctx.createRadialGradient(256, 256, 0, 256, 256, 256);
    glow.addColorStop(0, "rgba(245, 248, 255, 0.54)");
    glow.addColorStop(0.34, "rgba(210, 222, 245, 0.18)");
    glow.addColorStop(1, "rgba(210, 222, 245, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 512, 512);
  });
  disposables.push(moonGlowTexture);

  const moonGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: moonGlowTexture,
      color: 0xf2f6ff,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );
  moonGlow.scale.set(44, 44, 1);
  scene.add(moonGlow);

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  let renderTarget;

  function updateEnvironment() {
    sky.material.uniforms.turbidity.value = SKY_TURBIDITY;
    sky.material.uniforms.rayleigh.value = SKY_RAYLEIGH;
    sky.material.uniforms.mieCoefficient.value = 0.0012;
    sky.material.uniforms.mieDirectionalG.value = 0.72;
    scene.fog.color.set(params.fogColor);
    scene.background = new THREE.Color(params.fogColor);
    water.material.uniforms.waterColor.value.set(params.waterColor);

    const sunVector = moonDirection.setFromSphericalCoords(
      1,
      THREE.MathUtils.degToRad(50),
      THREE.MathUtils.degToRad(205),
    );
    sky.material.uniforms.sunPosition.value.copy(sunVector);
    water.material.uniforms.sunDirection.value.copy(sunVector).normalize();
    sunLight.position.copy(sunVector).multiplyScalar(120);
    moon.position.copy(sunVector).multiplyScalar(MOON_DISTANCE);
    moonGlow.position.copy(moon.position);

    renderer.toneMappingExposure = params.exposure;
    renderTarget?.dispose();
    const envScene = new THREE.Scene();
    envScene.add(sky);
    renderTarget = pmremGenerator.fromScene(envScene);
    scene.add(sky);
    scene.environment = renderTarget.texture;
  }

  updateEnvironment();

  return {
    water,
    syncSkyObjects(camera) {
      moon.position.copy(camera.position).addScaledVector(moonDirection, MOON_DISTANCE);
      moonGlow.position.copy(moon.position);
    },
    update(delta, speedAmount) {
      water.material.uniforms.time.value += delta * (0.42 + speedAmount * 0.7);
      water.material.uniforms.distortionScale.value = THREE.MathUtils.lerp(
        params.oceanPower * 0.76,
        params.oceanPower * 1.22,
        speedAmount,
      );
    },
    setRayleigh(value) {
      sky.material.uniforms.rayleigh.value = value;
    },
    setTurbidity(value) {
      sky.material.uniforms.turbidity.value = value;
    },
    dispose() {
      renderTarget?.dispose();
      pmremGenerator.dispose();
      for (const disposable of disposables) disposable.dispose?.();
    },
  };
}

function createStarField(count, size, opacity) {
  const positions = [];
  const colors = [];
  const phases = [];
  const color = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const radius = rand(520, 860);
    const azimuth = rand(0, Math.PI * 2);
    const elevationT = Math.pow(rand(0, 1), 0.72);
    const elevation = THREE.MathUtils.degToRad(14 + elevationT * 58);
    const horizontal = Math.cos(elevation) * radius;

    positions.push(Math.sin(azimuth) * horizontal, Math.sin(elevation) * radius, Math.cos(azimuth) * horizontal);
    phases.push(rand(0, Math.PI * 2));
    color.setHSL(rand(0.1, 0.61), rand(0.02, 0.25), rand(0.86, 1.0)).multiplyScalar(rand(1.45, 2.65));
    colors.push(color.r, color.g, color.b);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.userData.basePositions = new Float32Array(positions);
  geometry.userData.phases = new Float32Array(phases);

  const material = new THREE.PointsMaterial({
    size,
    map: createStarTexture(),
    vertexColors: true,
    transparent: true,
    opacity,
    alphaTest: 0.02,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
    sizeAttenuation: true,
  });

  const stars = new THREE.Points(geometry, material);
  stars.userData.baseOpacity = opacity;
  stars.userData.baseSize = size;
  return stars;
}

export function createNightSky() {
  const group = new THREE.Group();
  const stars = createStarField(950, 5.3, 1.0);
  const brightStars = createStarField(80, 8.4, 1.0);
  group.add(stars, brightStars);
  return {
    group,
    fields: [stars, brightStars],
    dispose() {
      for (const field of [stars, brightStars]) field.material.map?.dispose?.();
    },
  };
}

export function updateNightSky(nightSky, camera, time) {
  for (const field of nightSky.fields) {
    const positions = field.geometry.attributes.position.array;
    const base = field.geometry.userData.basePositions;
    const phases = field.geometry.userData.phases;

    for (let i = 0; i < positions.length; i += 3) {
      const phase = phases[i / 3];
      positions[i] = base[i] + Math.sin(time * 0.2 + phase) * 1.8;
      positions[i + 1] = base[i + 1] + Math.sin(time * 0.33 + phase) * 1.2;
      positions[i + 2] = base[i + 2] + Math.cos(time * 0.23 + phase) * 1.8;
    }

    field.geometry.attributes.position.needsUpdate = true;
    field.material.opacity = THREE.MathUtils.clamp(field.userData.baseOpacity + Math.sin(time * 1.7) * 0.08, 0.82, 1);
  }

  nightSky.group.position.x = camera.position.x;
  nightSky.group.position.z = camera.position.z;
}
