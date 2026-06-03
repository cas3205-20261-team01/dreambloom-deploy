import * as THREE from "three";
import {
  BOAT_CAMERA_OFFSET,
  DEFAULT_PARAMS,
  DOCK_Z,
  FLIGHT_FOG_FAR,
  FLIGHT_FOG_NEAR,
  FLIGHT_SKY_RAYLEIGH,
  FLIGHT_SKY_RAYLEIGH_DURATION,
  FLIGHT_SKY_TURBIDITY,
  FLIGHT_UNLOCK_RADIUS,
  FOG_FAR,
  FOG_NEAR,
  ISLAND_CENTER,
  ISLAND_GROUND_Y,
  ISLAND_LAND_RADIUS,
  PLAYER_HEIGHT,
  SKY_RAYLEIGH,
  SKY_TURBIDITY,
} from "./data/world.js";
import { createHud } from "./systems/hud.js";
import { FirstPersonInput } from "./systems/input.js";
import { createComposer, createRenderer, resizeRenderer } from "./systems/rendering.js";
import { createSculptureSystem } from "./systems/sculptures.js";
import { createOceanWorld, createNightSky, updateNightSky } from "./world/environment.js";
import { createBoat, syncBoatToCamera } from "./world/boat.js";
import { createFireworks } from "./world/fireworks.js";
import { createIsland } from "./world/island.js";
import { createLighthouse } from "./world/lighthouse.js";
import { createOceanRoute } from "./world/paths.js";

const tmpForward = new THREE.Vector3();
const tmpVelocity = new THREE.Vector3();
const tmpDesiredVelocity = new THREE.Vector3();
const tmpToCenter = new THREE.Vector3();

function yawFromVector(vector) {
  return -Math.atan2(vector.x, -vector.z);
}

function lerpAngle(from, to, alpha) {
  const delta = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + delta * alpha;
}

export class App {
  constructor(container) {
    this.container = container;
    this.params = { ...DEFAULT_PARAMS };
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.params.fogColor);
    this.scene.fog = new THREE.Fog(this.params.fogColor, FOG_NEAR, FOG_FAR);
    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.mode = "boat";
    this.boatVisualYaw = 0;
    this.boatVelocity = new THREE.Vector3();
    this.playerPosition = new THREE.Vector3(0, PLAYER_HEIGHT, 150);
    this.sculptureZones = [];
    this.sculptureSystem = null;
    this.finalWingZone = null;
    this.archZone = null;
    this.guideKey = "";
    this.guideUntil = 0;
    this.hasMovedBoat = false;
    this.hasShownIslandGuide = false;
    this.hasShownFirstCompletionGuide = false;
    this.hasShownFlightGuide = false;
    this.flightSkyStartTime = null;

    this.renderer = createRenderer(this.container, this.params);

    this.camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.1, 20000);
    this.camera.position.copy(this.playerPosition);

    this.input = new FirstPersonInput(this.camera, this.renderer.domElement);
    this.hud = createHud({ onEnter: () => this.input.lock() });
    this.input.onLock(() => {
      this.hud.setOverlayVisible(false);
      this.hud.setGuideVisible(true);
      this.updateGuide();
    });
    this.input.onUnlock(() => {
      this.hud.setOverlayVisible(true);
      this.hideGuide();
    });

    this.composer = createComposer(this.renderer, this.scene, this.camera, this.params);
    this.buildWorld();

    this.handleResize = this.handleResize.bind(this);
    this.render = this.render.bind(this);
    window.addEventListener("resize", this.handleResize);
  }

  buildWorld() {
    this.ocean = createOceanWorld({
      scene: this.scene,
      renderer: this.renderer,
      params: this.params,
    });

    this.boat = createBoat();
    this.boat.scale.setScalar(0.82);
    this.scene.add(this.boat);

    this.lighthouse = createLighthouse();
    this.lighthouse.position.set(-32, 1.0, -142);
    this.lighthouse.rotation.y = -0.28;
    this.lighthouse.scale.setScalar(1.85);
    this.scene.add(this.lighthouse);

    this.island = createIsland();
    this.scene.add(this.island);

    this.nightSky = createNightSky();
    this.scene.add(this.nightSky.group);
    this.fireworks = createFireworks(this.scene);

    this.oceanRoute = createOceanRoute();
    this.scene.add(this.oceanRoute);
    this.sculptureSystem = createSculptureSystem(this.scene);
    this.sculptureZones = this.sculptureSystem.zones;
    this.finalWingZone = this.sculptureZones.find((zone) => zone.isWings) ?? null;
    // Match by shape, not display name — the name is localized and can change.
    this.archZone = this.sculptureZones.find((zone) => zone.shape === "arch") ?? null;
  }

  start() {
    this.renderer.setAnimationLoop(this.render);
  }

  render() {
    const delta = Math.min(this.clock.getDelta(), 0.033);
    this.elapsed += delta;
    this.update(delta);
    this.composer.render();
  }

  update(delta) {
    if (this.input.isLocked) {
      if (this.mode === "boat") this.updateBoat(delta);
      else if (this.mode === "island") this.updateWalk(delta);
      else this.updateFly(delta);
    } else {
      this.camera.position.copy(this.playerPosition);
      if (this.mode === "boat") this.syncBoat();
    }

    const speedAmount = Math.min(this.boatVelocity.length() / this.params.boatForwardSpeed, 1);
    this.ocean.syncSkyObjects(this.camera);
    this.ocean.update(delta, this.mode === "boat" ? speedAmount : 0);
    this.updateFlightSky();
    updateNightSky(this.nightSky, this.camera, this.elapsed);
    this.fireworks.update(delta, this.elapsed, this.playerPosition, this.mode === "fly");

    for (const zone of this.sculptureZones) {
      zone.update(delta, this.elapsed, this.playerPosition);
    }
    this.island.userData.update?.(this.elapsed, this.archZone?.gatherFactor() ?? 0);
    this.lighthouse.userData.update?.(this.elapsed);

    this.updateHud();
    this.updateGuide();
  }

  updateBoat(delta) {
    const forwardInput = this.input.getAxis(["KeyW", "ArrowUp"], ["KeyS", "ArrowDown"]);
    tmpForward.copy(this.input.getCameraForward());

    tmpDesiredVelocity.set(0, 0, 0);
    tmpDesiredVelocity.addScaledVector(tmpForward, forwardInput * this.params.boatForwardSpeed);

    const blend = 1 - Math.exp(-this.params.boatInertia * delta);
    this.boatVelocity.lerp(tmpDesiredVelocity, blend);
    this.playerPosition.addScaledVector(this.boatVelocity, delta);
    this.playerPosition.x = THREE.MathUtils.clamp(this.playerPosition.x, -42, 42);
    this.playerPosition.z = THREE.MathUtils.clamp(this.playerPosition.z, DOCK_Z, 170);
    this.playerPosition.y = PLAYER_HEIGHT + Math.sin(this.elapsed * 3) * 0.06;
    this.camera.position.copy(this.playerPosition);

    const headingVector = tmpVelocity.copy(this.boatVelocity);
    if (headingVector.lengthSq() < 0.05) headingVector.copy(tmpForward);
    headingVector.y = 0;
    headingVector.normalize();
    const targetYaw = yawFromVector(tmpForward);
    const headingYaw = yawFromVector(headingVector);
    this.boatVisualYaw = lerpAngle(this.boatVisualYaw, headingYaw, 1 - Math.exp(-2.8 * delta));
    this.syncBoat(targetYaw);

    if (this.playerPosition.z <= DOCK_Z + 4 && Math.abs(this.playerPosition.x) < 11) {
      this.enterIsland();
    }
  }

  syncBoat(targetYaw = this.boatVisualYaw) {
    const speedAmount = Math.min(this.boatVelocity.length() / this.params.boatForwardSpeed, 1);
    syncBoatToCamera({
      boat: this.boat,
      playerPosition: this.playerPosition,
      headingYaw: this.boatVisualYaw,
      targetYaw,
      time: this.elapsed,
      cameraOffset: BOAT_CAMERA_OFFSET,
      speedAmount,
    });
  }

  enterIsland() {
    this.mode = "island";
    this.boatVelocity.set(0, 0, 0);
    this.playerPosition.set(0, PLAYER_HEIGHT + ISLAND_GROUND_Y + 0.12, -183);
    this.camera.position.copy(this.playerPosition);
    this.boat.position.set(0, 0.72, -168);
    this.boat.rotation.set(0.02, Math.PI, 0);
    this.hud.setText("섬: 중심을 향해 길을 걸어보세요");
  }

  updateWalk(delta) {
    const forwardInput = this.input.getAxis(["KeyW", "ArrowUp"], ["KeyS", "ArrowDown"]);
    const speed = this.params.walkSpeed * (this.input.pressed("ShiftLeft", "ShiftRight") ? 1.45 : 1);

    if (forwardInput) {
      this.input.moveWalk(forwardInput * speed * delta);
    }

    const toCenter = tmpToCenter.copy(this.camera.position).sub(ISLAND_CENTER);
    const distance = Math.hypot(toCenter.x, toCenter.z);
    // Keep the player on solid ground — clamp inside the circular coastline
    // (~ISLAND_LAND_RADIUS) so they can't walk out over the water.
    const walkLimit = ISLAND_LAND_RADIUS + 8;
    if (distance > walkLimit) {
      const scale = walkLimit / distance;
      this.camera.position.x = ISLAND_CENTER.x + toCenter.x * scale;
      this.camera.position.z = ISLAND_CENTER.z + toCenter.z * scale;
    }
    this.camera.position.z = Math.min(this.camera.position.z, -181);
    this.camera.position.y = PLAYER_HEIGHT + ISLAND_GROUND_Y + 0.12;
    this.playerPosition.copy(this.camera.position);

    this.boat.rotation.z *= 0.98;
    this.boat.rotation.x *= 0.98;

    if (
      this.finalWingZone?.completed &&
      this.playerPosition.distanceTo(this.finalWingZone.position) < FLIGHT_UNLOCK_RADIUS
    ) {
      this.enterFlight();
    }
  }

  enterFlight() {
    this.mode = "fly";
    this.playerPosition.copy(this.camera.position);
    this.playerPosition.y = Math.max(this.playerPosition.y, this.params.minFlightY + 2);
    this.camera.position.copy(this.playerPosition);
    this.scene.fog.near = FLIGHT_FOG_NEAR;
    this.scene.fog.far = FLIGHT_FOG_FAR;
    this.flightSkyStartTime = this.elapsed;
    this.hud.setText("비행: 마우스로 방향을 보고 W/S로 날아보세요");
  }

  updateFlightSky() {
    if (this.flightSkyStartTime === null) return;

    const t = THREE.MathUtils.clamp(
      (this.elapsed - this.flightSkyStartTime) / FLIGHT_SKY_RAYLEIGH_DURATION,
      0,
      1,
    );
    const eased = t * t * (3 - 2 * t);
    this.ocean.setRayleigh(THREE.MathUtils.lerp(SKY_RAYLEIGH, FLIGHT_SKY_RAYLEIGH, eased));
    this.ocean.setTurbidity(THREE.MathUtils.lerp(SKY_TURBIDITY, FLIGHT_SKY_TURBIDITY, eased));
  }

  updateFly(delta) {
    const forwardInput = this.input.getAxis(["KeyW", "ArrowUp"], ["KeyS", "ArrowDown"]);

    if (forwardInput) {
      tmpForward.copy(this.input.getCameraDirection());
      this.playerPosition.addScaledVector(tmpForward, forwardInput * this.params.flySpeed * delta);
    }

    this.playerPosition.x = THREE.MathUtils.clamp(
      this.playerPosition.x,
      -this.params.flightBoundsX,
      this.params.flightBoundsX,
    );
    this.playerPosition.y = THREE.MathUtils.clamp(
      this.playerPosition.y,
      this.params.minFlightY,
      this.params.maxFlightY,
    );
    this.playerPosition.z = THREE.MathUtils.clamp(
      this.playerPosition.z,
      this.params.flightBoundsZMin,
      this.params.flightBoundsZMax,
    );
    this.camera.position.copy(this.playerPosition);
  }

  updateHud() {
    let nearest = null;
    let nearestDistance = Infinity;

    for (const zone of this.sculptureZones) {
      const status = zone.getStatusFor();
      if (status.distance < nearestDistance) {
        nearest = status;
        nearestDistance = status.distance;
      }
    }

    if (!nearest) return;
    if (nearestDistance < nearest.exitRadius * 1.45) {
      this.hud.setText(nearest.name);
    } else if (this.mode === "boat") {
      this.hud.setText("배: 마우스로 방향을 보고 W/S로 움직여요");
    } else if (this.mode === "fly") {
      this.hud.setText("비행: 마우스로 방향을 보고 W/S로 날아보세요");
    } else {
      this.hud.setText("섬: 중심의 빛으로 가보세요");
    }
  }

  showGuide(key, text, duration = 0) {
    if (this.guideKey === key) return;
    this.guideKey = key;
    this.guideUntil = duration > 0 ? this.elapsed + duration : 0;
    this.hud.setGuide(text);
  }

  hideGuide(key = this.guideKey) {
    if (key && this.guideKey !== key) return;
    this.guideKey = "";
    this.guideUntil = 0;
    this.hud.setGuide("");
  }

  updateGuide() {
    if (!this.input.isLocked) return;

    if (this.guideUntil > 0 && this.elapsed > this.guideUntil) {
      this.hideGuide();
    }

    const firstCompletedZone = this.sculptureZones.find((zone) => zone.completed && !zone.isWings);
    if (firstCompletedZone && !this.hasShownFirstCompletionGuide) {
      this.hasShownFirstCompletionGuide = true;
      this.showGuide(
        "first-complete",
        "이곳은 당신의 꿈이에요.\n흩어진 꽃잎은 당신이 바라보고 머무는 만큼 모습을 갖춰요.\n당신의 상상으로 이 꿈을 완성해 보세요.",
        9,
      );
      return;
    }

    if (this.mode === "boat") {
      if (!this.hasMovedBoat && this.boatVelocity.lengthSq() > 0.4) {
        this.hasMovedBoat = true;
        this.showGuide(
          "boat-route",
          "좋아요. 반짝이는 길을 따라 섬으로 향해보세요.",
          6,
        );
      } else if (!this.hasMovedBoat && !this.guideKey) {
        this.showGuide(
          "boat-start",
          "마우스로 물길을 바라보고\nW를 눌러 앞으로 나아가 보세요.",
        );
      }
      return;
    }

    if (this.mode === "fly" && !this.hasShownFlightGuide) {
      this.hasShownFlightGuide = true;
      this.showGuide(
        "flight-start",
        "이제 당신의 꿈 위로 날아오를 수 있어요.\n하늘에서 완성한 세계를 둘러보세요.",
        8,
      );
      return;
    }

    if (this.mode === "island" && !this.hasShownIslandGuide) {
      this.hasShownIslandGuide = true;
      this.showGuide(
        "island-start",
        "섬에 닿았어요.\n이제 걸으며 이 꿈 안에 숨어 있는 조각들을 찾아보세요.",
        7,
      );
      return;
    }

  }

  handleResize() {
    resizeRenderer({
      camera: this.camera,
      renderer: this.renderer,
      composer: this.composer,
    });
  }

  dispose() {
    this.renderer.setAnimationLoop(null);
    window.removeEventListener("resize", this.handleResize);
    this.input.dispose();
    this.hud.dispose();
    this.ocean.dispose();
    this.fireworks.dispose();
    this.boat.userData.dispose?.();
    this.island.userData.dispose?.();
    this.nightSky.dispose?.();
    this.oceanRoute.userData.dispose?.();
    this.composer.dispose();
    this.sculptureSystem?.dispose();
    this.scene.traverse((object) => {
      object.geometry?.dispose?.();
      object.material?.dispose?.();
    });
    this.renderer.dispose();
  }
}

export { App as DreamerApp };
