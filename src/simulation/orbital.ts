import {
  D2R,
  DAY_SEC,
  GMST0,
  GROUND_STATION,
  H_ORBIT,
  INC_RAD,
  J2_EARTH,
  MU_EARTH,
  R2D,
  R_EARTH,
  R_EQ_EARTH,
  R_ORBIT,
  RA0_SUN,
  RAAN0,
  SANGRUR,
  SAT_ELEV_MIN_DEG,
  SEASON_DAYS,
  SUN_ELEV_MIN_DEG,
  SUN_RATE,
  TargetDistrictId,
  W_EARTH,
  getTargetDistrict,
} from './constants';

export type Vec3 = [number, number, number];

export function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function norm(a: Vec3): number {
  return Math.hypot(a[0], a[1], a[2]);
}

export function latLonToEcef(latDeg: number, lonDeg: number, radius = R_EARTH): Vec3 {
  const la = latDeg * D2R;
  const lo = lonDeg * D2R;
  return [
    radius * Math.cos(la) * Math.cos(lo),
    radius * Math.cos(la) * Math.sin(lo),
    radius * Math.sin(la),
  ];
}

export const SANGRUR_ECEF = latLonToEcef(SANGRUR.lat, SANGRUR.lon);
export const SANGRUR_UNIT: Vec3 = [
  SANGRUR_ECEF[0] / R_EARTH,
  SANGRUR_ECEF[1] / R_EARTH,
  SANGRUR_ECEF[2] / R_EARTH,
];
export const GS_ECEF = latLonToEcef(GROUND_STATION.lat, GROUND_STATION.lon);

export interface OrbitMechanics {
  altitudeKm: number;
  orbitalRadiusKm: number;
  speedKmS: number;
  groundSpeedMS: number;
  meanMotionRadS: number;
  periodSec: number;
  periodMin: number;
  orbitsPerDay: number;
  eclipseHalfAngleDeg: number;
  maxEclipseSec: number;
  maxEclipseMin: number;
  sunlitPerOrbitSec: number;
  sunlitPerOrbitMin: number;
  j2PrecessionDegDay: number;
}

export function getOrbitMechanics(altitudeKm = H_ORBIT / 1000): OrbitMechanics {
  const h = altitudeKm * 1000;
  const r = R_EARTH + h;
  const n = Math.sqrt(MU_EARTH / r ** 3);
  const v = Math.sqrt(MU_EARTH / r);
  const T = (2 * Math.PI) / n;
  const rho = Math.asin(R_EARTH / r);
  const eclMax = (2 * rho) / (2 * Math.PI) * T;
  const sunlit = T - eclMax;
  // J2 nodal precession: -1.5 * n * J2 * (R_eq/r)^2 * cos(i)
  const j2RadS = -1.5 * n * J2_EARTH * (R_EQ_EARTH / r) ** 2 * Math.cos(INC_RAD);

  return {
    altitudeKm,
    orbitalRadiusKm: r / 1000,
    speedKmS: v / 1000,
    groundSpeedMS: (v * R_EARTH) / r,
    meanMotionRadS: n,
    periodSec: T,
    periodMin: T / 60,
    orbitsPerDay: DAY_SEC / T,
    eclipseHalfAngleDeg: rho * R2D,
    maxEclipseSec: eclMax,
    maxEclipseMin: eclMax / 60,
    sunlitPerOrbitSec: sunlit,
    sunlitPerOrbitMin: sunlit / 60,
    j2PrecessionDegDay: j2RadS * R2D * DAY_SEC,
  };
}

const DEFAULT_ORBIT = getOrbitMechanics();
const N_MEAN = DEFAULT_ORBIT.meanMotionRadS;

export function sunDeclinationRad(tSec: number): number {
  const frac = Math.min(Math.max(tSec, 0), SEASON_DAYS * DAY_SEC) / (SEASON_DAYS * DAY_SEC);
  return (-8.9 - 12.6 * frac) * D2R;
}

export function sunVectorEci(tSec: number): Vec3 {
  const a = RA0_SUN + SUN_RATE * tSec;
  const d = sunDeclinationRad(tSec);
  return [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)];
}

export function satEci(tSec: number, u0Rad = 0): Vec3 {
  const u = u0Rad + N_MEAN * tSec;
  const om = RAAN0 + SUN_RATE * tSec;
  const cosO = Math.cos(om);
  const sinO = Math.sin(om);
  const cosU = Math.cos(u);
  const sinU = Math.sin(u);
  const cosI = Math.cos(INC_RAD);
  const sinI = Math.sin(INC_RAD);

  return [
    R_ORBIT * (cosO * cosU - sinO * sinU * cosI),
    R_ORBIT * (sinO * cosU + cosO * sinU * cosI),
    R_ORBIT * (sinU * sinI),
  ];
}

export function satEcef(tSec: number, u0Rad = 0): Vec3 {
  const p = satEci(tSec, u0Rad);
  const g = GMST0 + W_EARTH * tSec;
  const c = Math.cos(g);
  const s = Math.sin(g);
  return [p[0] * c + p[1] * s, -p[0] * s + p[1] * c, p[2]];
}

export function isInEclipse(tSec: number, u0Rad = 0): boolean {
  const p = satEci(tSec, u0Rad);
  const s = sunVectorEci(tSec);
  const proj = dot(p, s);
  if (proj >= 0) return false;
  const perp = Math.hypot(p[0] - proj * s[0], p[1] - proj * s[1], p[2] - proj * s[2]);
  return perp < R_EARTH;
}

export function betaAngleDeg(tSec: number): number {
  const om = RAAN0 + SUN_RATE * tSec;
  // Orbit plane normal h_hat = [sin(i)*sin(Om), -sin(i)*cos(Om), cos(i)]
  const hx = Math.sin(INC_RAD) * Math.sin(om);
  const hy = -Math.sin(INC_RAD) * Math.cos(om);
  const hz = Math.cos(INC_RAD);
  const s = sunVectorEci(tSec);
  const sinBeta = Math.max(-1, Math.min(1, hx * s[0] + hy * s[1] + hz * s[2]));
  return Math.abs(Math.asin(sinBeta) * R2D);
}

export function sunElevationAtTargetDeg(tSec: number, targetUnit: Vec3): number {
  const s = sunVectorEci(tSec);
  const g = GMST0 + W_EARTH * tSec;
  const c = Math.cos(g);
  const sn = Math.sin(g);
  const se: Vec3 = [s[0] * c + s[1] * sn, -s[0] * sn + s[1] * c, s[2]];
  return Math.asin(Math.max(-1, Math.min(1, dot(se, targetUnit)))) * R2D;
}

export function sunElevationAtSangrurDeg(tSec: number): number {
  return sunElevationAtTargetDeg(tSec, SANGRUR_UNIT);
}

export function satGeometryToTarget(
  satPosEcef: Vec3,
  targetEcef: Vec3 = SANGRUR_ECEF
): { etaDeg: number; satElevDeg: number } {
  const los: Vec3 = [
    targetEcef[0] - satPosEcef[0],
    targetEcef[1] - satPosEcef[1],
    targetEcef[2] - satPosEcef[2],
  ];
  const d = norm(los);
  const cosEta = Math.max(-1, Math.min(1, -dot(los, satPosEcef) / (R_ORBIT * d)));
  const etaDeg = Math.acos(cosEta) * R2D;

  const q: Vec3 = [
    satPosEcef[0] - targetEcef[0],
    satPosEcef[1] - targetEcef[1],
    satPosEcef[2] - targetEcef[2],
  ];
  const satElevDeg = Math.asin(Math.max(-1, Math.min(1, dot(q, targetEcef) / (R_EARTH * norm(q))))) * R2D;
  return { etaDeg, satElevDeg };
}

export function hasTargetAccess(
  tSec: number,
  u0Rad: number,
  maxTiltDeg: number,
  districtId: TargetDistrictId = 'sangrur'
): boolean {
  const dist = getTargetDistrict(districtId);
  const targetEcef = latLonToEcef(dist.lat, dist.lon);
  const targetUnit: Vec3 = [
    targetEcef[0] / R_EARTH,
    targetEcef[1] / R_EARTH,
    targetEcef[2] / R_EARTH,
  ];
  if (sunElevationAtTargetDeg(tSec, targetUnit) < SUN_ELEV_MIN_DEG) return false;
  const p = satEcef(tSec, u0Rad);
  const { etaDeg, satElevDeg } = satGeometryToTarget(p, targetEcef);
  return etaDeg <= maxTiltDeg && satElevDeg >= SAT_ELEV_MIN_DEG;
}

export function hasSangrurAccess(tSec: number, u0Rad: number, maxTiltDeg: number): boolean {
  return hasTargetAccess(tSec, u0Rad, maxTiltDeg, 'sangrur');
}

export interface CoverageResult {
  events: number[]; // timestamps in seconds from season start
  count: number;
  meanGapDays: number | null;
  maxGapDays: number | null;
  dailyCounts: number[]; // length 47
  daysWithLook: number;
}

const STEP_ACCESS_SEC = 15;
const TOTAL_STEPS = Math.floor((SEASON_DAYS * DAY_SEC) / STEP_ACCESS_SEC);
const cachedSunByDistrict = new Map<TargetDistrictId, Uint8Array>();
const etaCache = new Map<string, Float32Array[]>();
const coverageCache = new Map<string, CoverageResult>();

function getSunMask(districtId: TargetDistrictId): Uint8Array {
  const cached = cachedSunByDistrict.get(districtId);
  if (cached) return cached;
  const dist = getTargetDistrict(districtId);
  const targetEcef = latLonToEcef(dist.lat, dist.lon);
  const targetUnit: Vec3 = [
    targetEcef[0] / R_EARTH,
    targetEcef[1] / R_EARTH,
    targetEcef[2] / R_EARTH,
  ];
  const arr = new Uint8Array(TOTAL_STEPS);
  for (let i = 0; i < TOTAL_STEPS; i++) {
    arr[i] = sunElevationAtTargetDeg(i * STEP_ACCESS_SEC, targetUnit) >= SUN_ELEV_MIN_DEG ? 1 : 0;
  }
  cachedSunByDistrict.set(districtId, arr);
  return arr;
}

function getEtaArrays(numSatellites: number, districtId: TargetDistrictId): Float32Array[] {
  const cacheKey = `${districtId}_${numSatellites}`;
  const cached = etaCache.get(cacheKey);
  if (cached) return cached;

  const dist = getTargetDistrict(districtId);
  const targetEcef = latLonToEcef(dist.lat, dist.lon);
  const sunOk = getSunMask(districtId);
  const planes: Float32Array[] = [];
  for (let k = 0; k < numSatellites; k++) {
    const arr = new Float32Array(TOTAL_STEPS).fill(999);
    const u0 = (2 * Math.PI * k) / numSatellites;
    for (let i = 0; i < TOTAL_STEPS; i++) {
      if (!sunOk[i]) continue;
      const t = i * STEP_ACCESS_SEC;
      const p = satEcef(t, u0);
      const { etaDeg, satElevDeg } = satGeometryToTarget(p, targetEcef);
      if (satElevDeg >= SAT_ELEV_MIN_DEG) {
        arr[i] = etaDeg;
      }
    }
    planes.push(arr);
  }
  etaCache.set(cacheKey, planes);
  return planes;
}

export function computeCoverage(
  maxTiltDeg: number,
  numSatellites: number,
  districtId: TargetDistrictId = 'sangrur'
): CoverageResult {
  const nSats = Math.max(1, Math.min(6, Math.round(numSatellites)));
  const key = `${districtId}_${maxTiltDeg.toFixed(1)}_${nSats}`;
  const existing = coverageCache.get(key);
  if (existing) return existing;

  const arrays = getEtaArrays(nSats, districtId);
  const events: number[] = [];

  for (const arr of arrays) {
    let st = -1;
    let last = -1e9;
    for (let i = 0; i < TOTAL_STEPS; i++) {
      const t = i * STEP_ACCESS_SEC;
      if (arr[i] <= maxTiltDeg) {
        if (st < 0) st = t;
        else if (t - last > 120) {
          events.push((st + last) / 2);
          st = t;
        }
        last = t;
      } else if (st >= 0 && t - last > 120) {
        events.push((st + last) / 2);
        st = -1;
      }
    }
    if (st >= 0) events.push((st + last) / 2);
  }

  events.sort((a, b) => a - b);
  const gaps: number[] = [];
  for (let i = 1; i < events.length; i++) {
    gaps.push((events[i] - events[i - 1]) / DAY_SEC);
  }

  const dailyCounts = new Array<number>(SEASON_DAYS).fill(0);
  for (const ev of events) {
    const dayIdx = Math.min(SEASON_DAYS - 1, Math.floor(ev / DAY_SEC));
    dailyCounts[dayIdx]++;
  }

  const res: CoverageResult = {
    events,
    count: events.length,
    meanGapDays: gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : null,
    maxGapDays: gaps.length ? Math.max(...gaps) : null,
    dailyCounts,
    daysWithLook: dailyCounts.filter((c) => c > 0).length,
  };
  coverageCache.set(key, res);
  return res;
}

export interface EclipseSeasonPoint {
  day: number;
  eclipseMin: number;
  betaDeg: number;
}

let cachedEclipseSeason: EclipseSeasonPoint[] | null = null;

export function computeEclipseSeason(): EclipseSeasonPoint[] {
  if (cachedEclipseSeason) return cachedEclipseSeason;
  const pts: EclipseSeasonPoint[] = [];
  const stepSec = 30;
  // Sample 2 orbits per day across the 47-day season for crisp plot
  for (let d = 0; d < SEASON_DAYS; d++) {
    const startT = d * DAY_SEC;
    const endT = startT + DEFAULT_ORBIT.periodSec;
    let eclCount = 0;
    for (let t = startT; t < endT; t += stepSec) {
      if (isInEclipse(t, 0)) eclCount++;
    }
    pts.push({
      day: d,
      eclipseMin: (eclCount * stepSec) / 60,
      betaDeg: betaAngleDeg(startT + DAY_SEC / 2),
    });
  }
  cachedEclipseSeason = pts;
  return pts;
}

export interface GroundTrackPoint {
  lat: number;
  lon: number;
  inReach: boolean;
}

export function computeDayDescendingTracks(
  day: number,
  maxTiltDeg: number,
  numSatellites: number,
  districtId: TargetDistrictId = 'sangrur'
): GroundTrackPoint[][] {
  const tStart = day * DAY_SEC;
  const tEnd = tStart + DAY_SEC;
  const tracks: GroundTrackPoint[][] = [];

  for (let k = 0; k < numSatellites; k++) {
    const u0 = (2 * Math.PI * k) / numSatellites;
    let prevLat: number | null = null;
    let currentSegment: GroundTrackPoint[] = [];

    for (let t = tStart; t < tEnd; t += 15) {
      const p = satEcef(t, u0);
      const lat = Math.asin(p[2] / R_ORBIT) * R2D;
      const lon = Math.atan2(p[1], p[0]) * R2D;
      const dl = prevLat === null ? -1 : lat - prevLat;
      prevLat = lat;

      if (dl < 0 && lat > 8 && lat < 46 && lon > 54 && lon < 101) {
        currentSegment.push({
          lat,
          lon,
          inReach: hasTargetAccess(t, u0, maxTiltDeg, districtId),
        });
      } else if (currentSegment.length > 0) {
        tracks.push(currentSegment);
        currentSegment = [];
      }
    }
    if (currentSegment.length > 0) tracks.push(currentSegment);
  }
  return tracks;
}

export interface GroundPassDetail {
  satIndex: number;
  startSec: number;
  endSec: number;
  startIst: string;
  endIst: string;
  durationMin: number;
  usableSec: number;
  maxElevDeg: number;
  capacityMB: number;
  sunlit: boolean;
}

export function computeDetailedPassesForDay(
  day: number,
  numSatellites: number,
  maskDeg: 0 | 5 | 10
): GroundPassDetail[] {
  const all: GroundPassDetail[] = [];
  const tStart = day * DAY_SEC;
  const tEnd = tStart + DAY_SEC;

  for (let k = 0; k < numSatellites; k++) {
    const u0 = (2 * Math.PI * k) / numSatellites;
    const raw: Array<{ start: number; end: number; maxElev: number }> = [];
    let st: number | null = null;
    let last = 0;
    let maxEl = 0;

    for (let t = tStart; t < tEnd; t += 10) {
      const p = satEcef(t, u0);
      const q: Vec3 = [p[0] - GS_ECEF[0], p[1] - GS_ECEF[1], p[2] - GS_ECEF[2]];
      const elDeg = Math.asin(Math.max(-1, Math.min(1, dot(q, GS_ECEF) / (R_EARTH * norm(q))))) * R2D;
      if (elDeg >= maskDeg) {
        if (st === null) {
          st = t;
          maxEl = elDeg;
        } else {
          maxEl = Math.max(maxEl, elDeg);
        }
        last = t;
      } else if (st !== null) {
        raw.push({ start: st, end: last + 10, maxElev: maxEl });
        st = null;
      }
    }
    if (st !== null) raw.push({ start: st, end: last + 10, maxElev: maxEl });

    let capped = raw.map((w) => {
      const c = (w.start + w.end) / 2;
      const dur = Math.min(w.end - w.start, 480);
      const a = c - dur / 2;
      const b = c + dur / 2;
      const usableSec = dur * 0.75;
      return {
        satIndex: k + 1,
        startSec: a,
        endSec: b,
        startIst: formatIstClock(a),
        endIst: formatIstClock(b),
        durationMin: dur / 60,
        usableSec,
        maxElevDeg: w.maxElev,
        capacityMB: usableSec * 0.25,
        sunlit: !isInEclipse(c, u0),
      };
    });

    if (maskDeg === 0) {
      capped = capped
        .sort((x, y) => (y.endSec - y.startSec) - (x.endSec - x.startSec))
        .slice(0, 4)
        .sort((x, y) => x.startSec - y.startSec);
    }
    all.push(...capped);
  }

  return all.sort((a, b) => a.startSec - b.startSec);
}

export function computeGroundPassesForDay(
  day: number,
  numSatellites: number,
  maskDeg: 0 | 5 | 10
): Array<[number, number]> {
  return computeDetailedPassesForDay(day, numSatellites, maskDeg).map((p) => [p.startSec, p.endSec]);
}

export function formatIstClock(tSec: number): string {
  const ist = ((tSec + 19800) % DAY_SEC + DAY_SEC) % DAY_SEC;
  const hh = Math.floor(ist / 3600);
  const mm = Math.floor((ist % 3600) / 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} IST`;
}

export function getDayCoverageMatrix(
  districtId: TargetDistrictId = 'sangrur'
): Array<{
  tilt: number;
  cols: Array<{ sats: number; looks: number; meanDays: number; maxDays: number }>;
}> {
  const tilts = [10, 25, 35];
  const satsList = [1, 2, 3, 6];
  return tilts.map((tilt) => ({
    tilt,
    cols: satsList.map((sats) => {
      const cv = computeCoverage(tilt, sats, districtId);
      return {
        sats,
        looks: cv.count,
        meanDays: cv.meanGapDays ?? 0,
        maxDays: cv.maxGapDays ?? 0,
      };
    }),
  }));
}
