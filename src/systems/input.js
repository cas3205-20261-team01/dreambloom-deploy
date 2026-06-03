import * as THREE from "three";
import { PointerLockControls } from "three/addons/controls/PointerLockControls.js";

const forward = new THREE.Vector3();

export class FirstPersonInput {
  constructor(camera, domElement) {
    this.camera = camera;
    this.controls = new PointerLockControls(camera, domElement);
    this.keys = new Map();
    this.handleKeyDown = (event) => this.keys.set(event.code, true);
    this.handleKeyUp = (event) => this.keys.set(event.code, false);
    window.addEventListener("keydown", this.handleKeyDown);
    window.addEventListener("keyup", this.handleKeyUp);
  }

  get isLocked() {
    return this.controls.isLocked;
  }

  lock() {
    this.controls.lock();
  }

  onLock(callback) {
    this.controls.addEventListener("lock", callback);
  }

  onUnlock(callback) {
    this.controls.addEventListener("unlock", callback);
  }

  pressed(...codes) {
    return codes.some((code) => this.keys.get(code));
  }

  getAxis(positiveCodes, negativeCodes) {
    return (this.pressed(...positiveCodes) ? 1 : 0) - (this.pressed(...negativeCodes) ? 1 : 0);
  }

  getCameraForward() {
    this.camera.getWorldDirection(forward);
    forward.y = 0;
    if (forward.lengthSq() === 0) forward.set(0, 0, -1);
    return forward.normalize();
  }

  getCameraDirection() {
    this.camera.getWorldDirection(forward);
    if (forward.lengthSq() === 0) forward.set(0, 0, -1);
    return forward.normalize();
  }

  moveWalk(distanceForward) {
    this.controls.moveForward(distanceForward);
  }

  dispose() {
    this.controls.dispose();
    window.removeEventListener("keydown", this.handleKeyDown);
    window.removeEventListener("keyup", this.handleKeyUp);
  }
}
