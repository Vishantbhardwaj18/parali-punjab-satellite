import {
  D2R,
  GMST0,
  R_EARTH,
  R_ORBIT,
  W_EARTH,
} from '../simulation/constants';
import {
  Vec3,
  satEcef,
  sunVectorEci,
} from '../simulation/orbital';

/** Scene radius for Earth in Three.js world units. */
export const EARTH_RADIUS_SCENE = 5.0;
/** Exact scaled altitude radius matching 500 km LEO over 6,371 km Earth (exaggerated subtly so the 3U bus reads clearly). */
export const ORBIT_RADIUS_SCENE = EARTH_RADIUS_SCENE * (1 + (R_ORBIT - R_EARTH) / R_EARTH * 2.15);

/**
 * Converts geodetic latitude/longitude (degrees) to Three.js right-handed Y-up
 * coordinates matching Three.js SphereGeometry UV mapping:
 * - North Pole (lat +90) -> +Y
 * - Prime Meridian (0E, 0N) -> +X
 * - 90E, 0N -> -Z
 */
export function latLonToThree(
  latDeg: number,
  lonDeg: number,
  radius = EARTH_RADIUS_SCENE
): [number, number, number] {
  const la = latDeg * D2R;
  const lo = lonDeg * D2R;
  return [
    radius * Math.cos(la) * Math.cos(lo),
    radius * Math.sin(la),
    -radius * Math.cos(la) * Math.sin(lo),
  ];
}

/**
 * Converts an ECEF vector (meters, X=0E, Y=90E, Z=North) to Three.js Y-up space
 * (X=0E, Y=North, Z=-90E) at the given scene radius scale.
 */
export function ecefMetersToThree(
  ecef: Vec3,
  targetRadius?: number
): [number, number, number] {
  const len = Math.hypot(ecef[0], ecef[1], ecef[2]) || 1;
  const scale = targetRadius !== undefined ? targetRadius / len : EARTH_RADIUS_SCENE / R_EARTH;
  return [ecef[0] * scale, ecef[2] * scale, -ecef[1] * scale];
}

/** Computes satellite world position on the scaled orbital sphere. */
export function satPosThree(tSec: number, u0Rad = 0): [number, number, number] {
  return ecefMetersToThree(satEcef(tSec, u0Rad), ORBIT_RADIUS_SCENE);
}

/** Computes the Sun unit vector in the Earth-fixed Three.js frame. */
export function sunDirThreeEcef(tSec: number): [number, number, number] {
  const s = sunVectorEci(tSec);
  const g = GMST0 + W_EARTH * tSec;
  const c = Math.cos(g);
  const sn = Math.sin(g);
  // Rotate ECI -> ECEF
  const se: Vec3 = [s[0] * c + s[1] * sn, -s[0] * sn + s[1] * c, s[2]];
  return ecefMetersToThree(se, 1);
}

/**
 * Computes ground footprint arc radius on the sphere for a given off-nadir angle (deg).
 * Uses spherical-Earth law of sines with actual orbital ratio R_ORBIT / R_EARTH so the
 * displayed footprint matches the mathematical coverage corridor.
 */
export function offNadirGroundRadiusScene(tiltDeg: number): number {
  const eta = Math.max(0.5, Math.min(55, tiltDeg)) * D2R;
  const sinArg = Math.min(0.9999, (R_ORBIT / R_EARTH) * Math.sin(eta));
  const centralAngle = Math.asin(sinArg) - eta;
  return Math.max(0.08, Math.sin(centralAngle) * EARTH_RADIUS_SCENE);
}

/** Distance from sub-satellite surface cap center along Earth normal. */
export function offNadirCapHeightScene(tiltDeg: number): number {
  const eta = Math.max(0.5, Math.min(55, tiltDeg)) * D2R;
  const sinArg = Math.min(0.9999, (R_ORBIT / R_EARTH) * Math.sin(eta));
  const centralAngle = Math.asin(sinArg) - eta;
  return Math.cos(centralAngle) * EARTH_RADIUS_SCENE;
}
