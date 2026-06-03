import * as THREE from "three";

export const PLAYER_HEIGHT = 2.15;
export const ISLAND_GROUND_Y = 2.6;
export const ISLAND_CENTER = new THREE.Vector3(0, ISLAND_GROUND_Y, -333);
export const ISLAND_RADIUS = 180;
export const ISLAND_LAND_RADIUS = 150;
export const DOCK_Z = -175;
export const FLIGHT_UNLOCK_RADIUS = 28;
export const ISLAND_PATH_WIDTH = 11;

export const PETAL_COUNT = 620;
export const PETAL_SIZE = 0.56;
export const PETAL_FAR_REF = 36;
export const PETAL_FAR_MAX = 2.65;
export const RAIN_AREA = 9;
export const RAIN_BOTTOM = 1.0;
export const RAIN_TOP = 16;
export const TORNADO_DURATION = 2.2;
export const SCULPTURE_DURATION = 1.9;
export const RESET_DURATION = 1.4;

export const PETAL_STATE = {
  RAIN: 0,
  TORNADO: 1,
  SCULPTURE: 2,
  RESET: 3,
};

export const FOG_NEAR = 42;
export const FOG_FAR = 390;
export const FLIGHT_FOG_NEAR = 130;
export const FLIGHT_FOG_FAR = 760;
export const SKY_RAYLEIGH = 0.012;
export const FLIGHT_SKY_RAYLEIGH = 0.052;
export const FLIGHT_SKY_RAYLEIGH_DURATION = 2;
export const SKY_TURBIDITY = 0.5;
export const FLIGHT_SKY_TURBIDITY = 0.8;

export const DEFAULT_PARAMS = {
  waterColor: "#07192a",
  fogColor: "#828ca0",
  oceanPower: 4.1,
  exposure: 0.22,
  bloomStrength: 0.44,
  bloomRadius: 0.52,
  bloomThreshold: 0.68,
  walkSpeed: 17,
  boatForwardSpeed: 24,
  boatInertia: 2.4,
  flySpeed: 28,
  minFlightY: 4,
  maxFlightY: 150,
  flightBoundsX: 220,
  flightBoundsZMin: -540,
  flightBoundsZMax: 170,
};

export const FIREWORK_COUNT = 7;
export const FIREWORK_PARTICLES = 128;
export const FIREWORK_TRAIL_PARTICLES = 18;
export const FIREWORK_GROUND_Y = 4.6;
export const FIREWORK_SKY_Y_MIN = 54;
export const FIREWORK_SKY_Y_MAX = 92;
export const FIREWORK_SPAWN_RADIUS = 135;
export const FIREWORK_BURST_RADIUS = 54;

export const BOAT_CAMERA_OFFSET = new THREE.Vector3(-1.15, 1.45, 4.95);

export const ROUTE_MARKER_Z = [124, 86, 48, 10, -30, -70, -110, -148];

export const ISLAND_PATH_CURVE = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0, 0, -150),
  new THREE.Vector3(22, 0, -75),
  new THREE.Vector3(-22, 0, 25),
  new THREE.Vector3(12, 0, 95),
  new THREE.Vector3(0, 0, 155),
]);

export function transformIslandPoint(point, y = ISLAND_GROUND_Y) {
  return new THREE.Vector3(point.x, y, DOCK_Z - 8 - (point.z + 150));
}

export function placeOnIslandPath(pathT, sideOffset, y = ISLAND_GROUND_Y) {
  const point = ISLAND_PATH_CURVE.getPointAt(pathT);
  const tangent = ISLAND_PATH_CURVE.getTangentAt(pathT).normalize();
  const perpRight = new THREE.Vector3(tangent.z, 0, -tangent.x).normalize();
  const localPosition = point.clone().add(perpRight.clone().multiplyScalar(sideOffset));
  const position = transformIslandPoint(localPosition, y);
  const worldTangent = new THREE.Vector3(tangent.x, 0, -tangent.z).normalize();
  const worldPerpRight = new THREE.Vector3(perpRight.x, 0, -perpRight.z).normalize();
  return { position, tangent: worldTangent, perpRight: worldPerpRight };
}
