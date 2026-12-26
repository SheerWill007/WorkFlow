import * as THREE from "three";

/**
 * Layout of the story's world, in metres. The road is one smooth curve from the
 * yard (west) to the depot (east). The truck's position along it comes from
 * timeline.truckAlongRoad (0 → 1), mapped onto the part of the road it drives.
 */

export const ROAD_WIDTH = 9;
export const GIRDER_Y = 10.4; // underside of the crane's bar

export const road = new THREE.CatmullRomCurve3(
  [
    [-70, 0, 0],
    [0, 0, 0],
    [45, 0, 0],
    [85, 0, -6],
    [112, 0, -30],
    [124, 0, -70],
    [140, 0, -104],
    [175, 0, -120],
    [215, 0, -122],
    [250, 0, -122],
  ].map(([x, y, z]) => new THREE.Vector3(x, y, z)),
  false,
  "centripetal"
);

export const ROAD_LENGTH = road.getLength();
export const DRIVE_START = 70; // metres along the road where the truck waits under the crane
export const DRIVE_END = ROAD_LENGTH - 9; // where it stops, just short of the depot door

/** Tractor + trailer geometry (front bumper is the reference point). */
export const TRACTOR_LENGTH = 6.4;
export const FIFTH_WHEEL_BEHIND_FRONT = 4.8;
export const TRAILER_LENGTH = 12.6;
export const KINGPIN_FROM_TRAILER_FRONT = 1.0;
export const TRAILER_CENTER_BEHIND_FRONT = FIFTH_WHEEL_BEHIND_FRONT + TRAILER_LENGTH / 2 - KINGPIN_FROM_TRAILER_FRONT;

/** Road distance (m) of the tractor's front bumper for timeline position u. */
export const frontDistance = (u) => DRIVE_START + u * (DRIVE_END - DRIVE_START);

/** Point and unit tangent on the road at a distance in metres (clamped to the road). */
export function roadAt(distance, out = new THREE.Vector3()) {
  const t = THREE.MathUtils.clamp(distance / ROAD_LENGTH, 0, 1);
  return road.getPointAt(t, out);
}
export function tangentAt(distance, out = new THREE.Vector3()) {
  const t = THREE.MathUtils.clamp(distance / ROAD_LENGTH, 0, 1);
  return road.getTangentAt(t, out).normalize();
}
/** Unit vector pointing to the right of travel, flat on the ground (+z when heading +x). */
export function rightOf(tangent, out = new THREE.Vector3()) {
  return out.set(-tangent.z, 0, tangent.x).normalize();
}
/** Heading angle (rotation about Y) for a direction vector. */
export const headingOf = (dir) => Math.atan2(-dir.z, dir.x);

/** Where the crane stands: over the trailer while the truck waits. */
export const CRANE_POSITION = roadAt(DRIVE_START - TRAILER_CENTER_BEHIND_FRONT).clone();

/** Depot: just past the end of the road, facing back along it. */
const endPoint = roadAt(ROAD_LENGTH);
const endDir = tangentAt(ROAD_LENGTH - 1);
export const DEPOT_POSITION = endPoint.clone().addScaledVector(endDir, 4);
export const DEPOT_HEADING = headingOf(endDir);

/** Centre of the whole route, for the closing plan view. */
export const ROUTE_CENTER = new THREE.Vector3(96, 0, -62);

/** Road distance of a milestone gate (just ahead of where the truck's front is at gate.u). */
export const gateDistance = (gate) => frontDistance(gate.u) + 3;
