import * as THREE from "three";

function createBeamMaterial(color, opacity) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
      uTime: { value: 0 },
    },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthTest: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vUv;

      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;

      varying vec2 vUv;

      void main() {
        float axisT = clamp(vUv.y, 0.0, 1.0);
        float radialT = abs(vUv.x - 0.5) * 2.0;
        float nearFade = smoothstep(0.0, 0.055, axisT);
        float farFade = 1.0 - smoothstep(0.76, 1.0, axisT);
        float edgeFade = pow(1.0 - smoothstep(0.04, 1.0, radialT), 2.35);
        float coreGlow = pow(1.0 - smoothstep(0.0, 0.56, radialT), 1.45);
        float haze =
          0.84 +
          sin(axisT * 21.0 + uTime * 0.65) * 0.07 +
          sin((vUv.x + axisT) * 37.0 - uTime * 0.4) * 0.05;
        float alpha = uOpacity * nearFade * farFade * haze * (edgeFade * 0.62 + coreGlow * 0.38);

        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}

function createSoftBeamGeometry(nearRadius, farRadius, length, startOffset = 0) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array([
    -nearRadius, 0, -startOffset,
    nearRadius, 0, -startOffset,
    -farRadius, 0, -length,
    farRadius, 0, -length,
  ]), 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(new Float32Array([
    0, 0,
    1, 0,
    0, 1,
    1, 1,
  ]), 2));
  geometry.setIndex([0, 2, 1, 1, 2, 3]);
  geometry.computeVertexNormals();
  return geometry;
}

export function createLighthouse() {
  const lighthouse = new THREE.Group();

  const stoneMaterial = new THREE.MeshStandardMaterial({
    color: 0xd8d4c8,
    roughness: 0.88,
    metalness: 0.02,
  });
  const redMaterial = new THREE.MeshStandardMaterial({
    color: 0x9f2f2f,
    roughness: 0.72,
    metalness: 0.03,
  });
  const darkMaterial = new THREE.MeshStandardMaterial({
    color: 0x252a30,
    roughness: 0.68,
    metalness: 0.12,
  });
  const glassMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xffe3a2,
    emissive: 0xffb84d,
    emissiveIntensity: 0.18,
    roughness: 0.06,
    metalness: 0,
    transmission: 0.45,
    transparent: true,
    opacity: 0.5,
  });
  const lightMaterial = new THREE.MeshBasicMaterial({ color: 0xffd76a });
  const beaconGlowMaterial = new THREE.MeshBasicMaterial({
    color: 0xffc765,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const rockMaterial = new THREE.MeshStandardMaterial({
    color: 0x3d4247,
    roughness: 0.96,
    metalness: 0,
  });

  const baseRock = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 6.6, 1.1, 18), rockMaterial);
  baseRock.position.y = -0.2;
  lighthouse.add(baseRock);

  const foundation = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 4.2, 0.9, 32), stoneMaterial);
  foundation.position.y = 0.65;
  lighthouse.add(foundation);

  const tower = new THREE.Mesh(new THREE.LatheGeometry([
    new THREE.Vector2(2.42, -4.6),
    new THREE.Vector2(2.34, -4.35),
    new THREE.Vector2(2.2, -3.2),
    new THREE.Vector2(2.02, -1.1),
    new THREE.Vector2(1.78, 1.65),
    new THREE.Vector2(1.58, 3.8),
    new THREE.Vector2(1.48, 4.42),
    new THREE.Vector2(1.38, 4.6),
  ], 64), stoneMaterial);
  tower.position.y = 5.55;
  lighthouse.add(tower);

  for (let i = 0; i < 3; i++) {
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(1.52 - i * 0.14, 2.28 - i * 0.14, 0.48, 64),
      redMaterial,
    );
    band.position.y = 2.85 + i * 2.35;
    lighthouse.add(band);
  }

  const door = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.9, 0.08), darkMaterial);
  door.position.set(0, 1.25, 2.08);
  lighthouse.add(door);

  const windowMaterial = new THREE.MeshBasicMaterial({ color: 0xf6d99c });
  for (let i = 0; i < 3; i++) {
    const window = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.72, 0.08), windowMaterial);
    window.position.set(0, 3.5 + i * 2, 1.58 - i * 0.12);
    lighthouse.add(window);
  }

  const balcony = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 0.22, 64), darkMaterial);
  balcony.position.y = 10.35;
  lighthouse.add(balcony);

  const railMaterial = new THREE.MeshStandardMaterial({
    color: 0x14191f,
    roughness: 0.55,
    metalness: 0.35,
  });
  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 2;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.72, 8), railMaterial);
    post.position.set(Math.cos(angle) * 2.05, 10.78, Math.sin(angle) * 2.05);
    lighthouse.add(post);
  }

  const lanternRoom = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 1.45, 24), glassMaterial);
  lanternRoom.position.y = 11.25;
  lighthouse.add(lanternRoom);

  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.34, 18, 18), lightMaterial);
  beacon.position.y = 11.25;
  lighthouse.add(beacon);

  const beaconGlow = new THREE.Mesh(new THREE.SphereGeometry(0.82, 32, 24), beaconGlowMaterial);
  beaconGlow.position.y = 11.25;
  lighthouse.add(beaconGlow);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.68, 1.05, 48), redMaterial);
  roof.position.y = 12.55;
  lighthouse.add(roof);

  const roofCap = new THREE.Mesh(new THREE.SphereGeometry(0.18, 18, 12), redMaterial);
  roofCap.position.y = 13.08;
  lighthouse.add(roofCap);

  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.65, 12), darkMaterial);
  tip.position.y = 13.45;
  lighthouse.add(tip);

  const beamMaterial = createBeamMaterial(0xffd15f, 0.065);
  const beamGeometry = createSoftBeamGeometry(0.34, 5.8, 66, 0.45);
  const beam = new THREE.Group();
  const beamLayerCount = 32;
  for (let i = 0; i < beamLayerCount; i++) {
    const beamLayer = new THREE.Mesh(beamGeometry, beamMaterial);
    beamLayer.rotation.z = (Math.PI / beamLayerCount) * i;
    beam.add(beamLayer);
  }
  beam.position.y = 11.25;
  beam.rotation.x = -0.08;
  lighthouse.add(beam);

  const pointLight = new THREE.PointLight(0xffbd55, 2.2, 28, 2);
  pointLight.position.y = 11.25;
  lighthouse.add(pointLight);

  const spotLight = new THREE.SpotLight(0xffca65, 18, 170, 0.5, 0.78, 1.12);
  spotLight.position.set(0, 0, 0);
  spotLight.target.position.set(0, -2.2, -70);
  spotLight.userData.baseIntensity = 18;
  beam.add(spotLight, spotLight.target);

  const spillLight = new THREE.SpotLight(0xffd989, 4.4, 110, 0.86, 1, 1.5);
  spillLight.position.set(0, 0, 0);
  spillLight.target.position.set(0, -3.8, -48);
  spillLight.userData.baseIntensity = 4.4;
  beam.add(spillLight, spillLight.target);

  lighthouse.userData.beam = beam;
  lighthouse.userData.beamMaterial = beamMaterial;
  lighthouse.userData.beacon = beacon;
  lighthouse.userData.beaconGlow = beaconGlow;
  lighthouse.userData.spotLight = spotLight;
  lighthouse.userData.spillLight = spillLight;

  lighthouse.traverse((object) => {
    if (object.isMesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });

  lighthouse.userData.update = (time) => {
    const sweep = time * 0.42;
    beam.rotation.y = sweep;
    beamMaterial.uniforms.uTime.value = time;
    beamMaterial.uniforms.uOpacity.value = 0.06 + Math.sin(time * 1.1) * 0.01;
    beacon.scale.setScalar(1 + Math.sin(time * 1.4) * 0.05);
    beaconGlow.scale.setScalar(1.0 + Math.sin(time * 1.25) * 0.08);
    beaconGlow.material.opacity = 0.3 + Math.sin(time * 1.1 + 0.4) * 0.06;
    spotLight.intensity = spotLight.userData.baseIntensity * (0.88 + Math.sin(time * 1.4) * 0.08);
    spillLight.intensity = spillLight.userData.baseIntensity * (0.82 + Math.sin(time * 1.1 + 0.6) * 0.1);
  };

  return lighthouse;
}
