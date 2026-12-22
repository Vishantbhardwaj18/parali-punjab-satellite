import {
  BATTERY_CAPACITY_WH,
  BATTERY_DOD_LIMIT_WH,
  D2R,
  DAY_SEC,
  GROUND_MASK_CAPACITY_MB,
  H_ORBIT,
  MissionParams,
  POWER_LOADS,
  R_EARTH,
} from './constants';
import {
  CoverageResult,
  computeCoverage,
  computeGroundPassesForDay,
  getOrbitMechanics,
  isInEclipse,
} from './orbital';

export interface PowerSimulationResult {
  nominalSoc: number[]; // 8640 points (10 s steps)
  deratedSoc: number[];
  stressSoc: number[];
  sunlitFlag: Uint8Array;
  loadWatts: Float32Array;
  generatedWh: number;
  usedWh: number;
  usedWithMarginWh: number;
  surplusWh: number;
  marginRatio: number;
  nominalMaxDischargeWh: number;
  deratedMaxDischargeWh: number;
  stressMaxDischargeWh: number;
  breakdown: {
    alwaysOnWh: number;
    cameraWh: number;
    sbandWh: number;
    uhfWh: number;
  };
  passes: Array<[number, number]>;
  imagingEvents: number[];
}

export function simulateDayPowerAndBattery(
  day: number,
  params: MissionParams
): PowerSimulationResult {
  const dt = 10;
  const steps = DAY_SEC / dt; // 8640
  const t0 = day * DAY_SEC;

  const cv = computeCoverage(params.maxTiltDeg, params.numSatellites, params.targetDistrictId);
  const dayEvents = cv.events.filter((t) => t >= t0 && t < t0 + DAY_SEC).slice(0, 3);
  const passes = computeGroundPassesForDay(day, params.numSatellites, params.groundMaskDeg);

  // If selected day has no imaging look, still simulate imaging load centered at 10:52 IST (19,362 s UTC offset)
  const effectiveImagingTimes = dayEvents.length > 0 ? dayEvents : [t0 + 19362];
  const ne = effectiveImagingTimes.length;
  const np = Math.max(1, passes.length);

  const camDurPerEvent = (params.framesPerDay / ne) * 60; // 60 s/frame
  const sbandDurPerPass = (params.framesPerDay * 10) / 0.25 / np; // 10 MB/frame @ 2 Mbit/s (0.25 MB/s)
  const uhfDurPerPass = 417 / np; // 0.5 MB @ 9.6 kbit/s

  const nominalSoc: number[] = new Array(steps);
  const deratedSoc: number[] = new Array(steps);
  const stressSoc: number[] = new Array(steps);
  const sunlitFlag = new Uint8Array(steps);
  const loadWatts = new Float32Array(steps);

  let socNom = BATTERY_CAPACITY_WH;
  let socDer = BATTERY_CAPACITY_WH;
  let socStr = BATTERY_CAPACITY_WH;

  let minNom = BATTERY_CAPACITY_WH;
  let minDer = BATTERY_CAPACITY_WH;
  let minStr = BATTERY_CAPACITY_WH;

  let genTotal = 0;
  let loadTotal = 0;
  let camWh = 0;
  let sbWh = 0;
  let uhfWh = 0;
  let alwaysWh = 0;

  for (let i = 0; i < steps; i++) {
    const t = t0 + i * dt;
    const lit = !isInEclipse(t, 0);
    sunlitFlag[i] = lit ? 1 : 0;

    let camLoad = 0;
    for (const ev of effectiveImagingTimes) {
      if (Math.abs(t - ev) < camDurPerEvent / 2) {
        camLoad = POWER_LOADS.cameraW;
        break;
      }
    }

    let sbLoad = 0;
    let uhfLoad = 0;
    let inAnyPass = false;

    for (const [pa, pb] of passes) {
      const c = (pa + pb) / 2;
      const usable = (pb - pa) * 0.75;
      if (t >= pa && t <= pb) inAnyPass = true;
      if (Math.abs(t - c) < Math.min(sbandDurPerPass, usable) / 2) {
        sbLoad = POWER_LOADS.sbandTxW;
      }
      if (Math.abs(t - c) < uhfDurPerPass / 2) {
        uhfLoad = POWER_LOADS.uhfTxW;
      }
    }

    const L = POWER_LOADS.alwaysOnW + camLoad + sbLoad + uhfLoad;
    const LStress = POWER_LOADS.alwaysOnW + camLoad + (inAnyPass ? POWER_LOADS.sbandTxW + POWER_LOADS.uhfTxW : 0);
    const G = lit ? POWER_LOADS.solarSunlitAvgW * params.solarFactor : 0;

    loadWatts[i] = L;
    const dtH = dt / 3600;
    genTotal += G * dtH;
    loadTotal += L * dtH;
    alwaysWh += POWER_LOADS.alwaysOnW * dtH;
    camWh += camLoad * dtH;
    sbWh += sbLoad * dtH;
    uhfWh += uhfLoad * dtH;

    socNom = Math.min(BATTERY_CAPACITY_WH, socNom + (G - L) * dtH);
    // Derated case from Table 8.5: gen * 0.8, load * 1.1, charge efficiency 0.9
    const netDer = G * 0.8 - L * 1.1;
    socDer = Math.min(BATTERY_CAPACITY_WH, socDer + (netDer > 0 ? netDer * 0.9 : netDer) * dtH);
    // Stress case: both radios transmit through all passes
    socStr = Math.min(BATTERY_CAPACITY_WH, socStr + (G - LStress) * dtH);

    minNom = Math.min(minNom, socNom);
    minDer = Math.min(minDer, socDer);
    minStr = Math.min(minStr, socStr);

    nominalSoc[i] = socNom;
    deratedSoc[i] = socDer;
    stressSoc[i] = socStr;
  }

  const usedWithMarginWh = loadTotal * 1.2;
  return {
    nominalSoc,
    deratedSoc,
    stressSoc,
    sunlitFlag,
    loadWatts,
    generatedWh: genTotal,
    usedWh: loadTotal,
    usedWithMarginWh,
    surplusWh: genTotal - usedWithMarginWh,
    marginRatio: loadTotal > 0 ? genTotal / loadTotal : 0,
    nominalMaxDischargeWh: BATTERY_CAPACITY_WH - minNom,
    deratedMaxDischargeWh: BATTERY_CAPACITY_WH - minDer,
    stressMaxDischargeWh: BATTERY_CAPACITY_WH - minStr,
    breakdown: {
      alwaysOnWh: alwaysWh,
      cameraWh: camWh,
      sbandWh: sbWh,
      uhfWh,
    },
    passes,
    imagingEvents: effectiveImagingTimes,
  };
}

export interface DataBufferResult {
  activeBufferMB: number[]; // 8640 points
  briefBufferMB: number[];
  practical10BufferMB: number[];
  producedMB: number;
  capacityMB: number;
  utilizationPct: number;
  timeToEmptyHours: number | null;
  briefTimeToEmptyHours: number | null;
  practical10TimeToEmptyHours: number | null;
}

function computeBufferCurve(
  day: number,
  imagingTimes: number[],
  framesPerDay: number,
  passes: Array<[number, number]>
): { curve: number[]; timeToEmptyHours: number | null } {
  const dt = 10;
  const steps = DAY_SEC / dt;
  const t0 = day * DAY_SEC;
  const curve = new Array<number>(steps);
  const perEventMB = (framesPerDay * 10) / imagingTimes.length;
  const done = new Set<number>();
  let buf = 0;
  let firstImagingT: number | null = null;
  let emptyT: number | null = null;

  for (let i = 0; i < steps; i++) {
    const t = t0 + i * dt;
    imagingTimes.forEach((ev, idx) => {
      if (!done.has(idx) && t >= ev) {
        buf += perEventMB;
        done.add(idx);
        if (firstImagingT === null) firstImagingT = t;
      }
    });

    for (const [pa, pb] of passes) {
      const c = (pa + pb) / 2;
      const usable = (pb - pa) * 0.75;
      if (t >= c - usable / 2 && t < c + usable / 2 && buf > 0) {
        buf = Math.max(0, buf - 0.25 * dt); // 2 Mbit/s = 0.25 MB/s
      }
    }

    if (firstImagingT !== null && buf === 0 && emptyT === null) {
      emptyT = (t - firstImagingT) / 3600;
    }
    curve[i] = buf;
  }

  return { curve, timeToEmptyHours: emptyT };
}

export function simulateDayDataBuffer(
  day: number,
  params: MissionParams
): DataBufferResult {
  const cv = computeCoverage(params.maxTiltDeg, params.numSatellites, params.targetDistrictId);
  const t0 = day * DAY_SEC;
  const dayEvents = cv.events.filter((t) => t >= t0 && t < t0 + DAY_SEC).slice(0, 3);
  const imagingTimes = dayEvents.length > 0 ? dayEvents : [t0 + 19362];

  const passesActive = computeGroundPassesForDay(day, params.numSatellites, params.groundMaskDeg);
  const passesBrief = computeGroundPassesForDay(day, params.numSatellites, 0);
  const passes10 = computeGroundPassesForDay(day, params.numSatellites, 10);

  const active = computeBufferCurve(day, imagingTimes, params.framesPerDay, passesActive);
  const brief = computeBufferCurve(day, imagingTimes, params.framesPerDay, passesBrief);
  const prac10 = computeBufferCurve(day, imagingTimes, params.framesPerDay, passes10);

  const producedMB = params.framesPerDay * 10;
  const capacityMB = GROUND_MASK_CAPACITY_MB[params.groundMaskDeg].capacityMB;

  return {
    activeBufferMB: active.curve,
    briefBufferMB: brief.curve,
    practical10BufferMB: prac10.curve,
    producedMB,
    capacityMB,
    utilizationPct: (producedMB / capacityMB) * 100,
    timeToEmptyHours: active.timeToEmptyHours,
    briefTimeToEmptyHours: brief.timeToEmptyHours,
    practical10TimeToEmptyHours: prac10.timeToEmptyHours,
  };
}

export interface CameraMetrics {
  gsdMeters: number;
  frameWidthKm: number;
  frameHeightKm: number;
  pixelsPerHectare: number;
  smallestScarHa: number;
  maxExposureMs: number;
  corridorFlatKm: number;
  corridorSphericalKm: number;
  ifovUrad: number;
  pointingShiftAt01DegM: number;
}

export function computeCameraMetrics(
  focalLengthMm: number,
  pixelPitchUm: number,
  maxTiltDeg: number,
  altitudeKm = H_ORBIT / 1000
): CameraMetrics {
  const h = altitudeKm * 1000;
  const orbit = getOrbitMechanics(altitudeKm);
  const gsdMeters = (h * (pixelPitchUm * 1e-6)) / (focalLengthMm / 1000);
  const frameWidthKm = (4096 * gsdMeters) / 1000;
  const frameHeightKm = (3000 * gsdMeters) / 1000;
  const pixelsPerHectare = 1e4 / (gsdMeters * gsdMeters);
  const smallestScarHa = (9 * gsdMeters * gsdMeters) / 1e4;
  const maxExposureMs = ((0.5 * gsdMeters) / orbit.groundSpeedMS) * 1000;
  const corridorFlatKm = 2 * altitudeKm * Math.tan(maxTiltDeg * D2R);

  // Spherical Earth horizon-checked reach
  const rOrbitKm = R_EARTH / 1000 + altitudeKm;
  const rEarthKm = R_EARTH / 1000;
  const sinArg = Math.min(1, (rOrbitKm / rEarthKm) * Math.sin(maxTiltDeg * D2R));
  const gammaRad = Math.asin(sinArg) - maxTiltDeg * D2R;
  const corridorSphericalKm = 2 * rEarthKm * gammaRad;

  const ifovUrad = (gsdMeters / h) * 1e6;
  const pointingShiftAt01DegM = h * Math.tan(0.1 * D2R);

  return {
    gsdMeters,
    frameWidthKm,
    frameHeightKm,
    pixelsPerHectare,
    smallestScarHa,
    maxExposureMs,
    corridorFlatKm,
    corridorSphericalKm,
    ifovUrad,
    pointingShiftAt01DegM,
  };
}

export function computeFocalLengthSweep(pixelPitchUm: number): Array<{
  focalMm: number;
  gsdMeters: number;
  swathKm: number;
}> {
  const out: Array<{ focalMm: number; gsdMeters: number; swathKm: number }> = [];
  for (let f = 50; f <= 300; f += 10) {
    const gsdMeters = (H_ORBIT * (pixelPitchUm * 1e-6)) / (f / 1000);
    out.push({
      focalMm: f,
      gsdMeters,
      swathKm: (4096 * gsdMeters) / 1000,
    });
  }
  return out;
}

export interface LinkPoint {
  elevationDeg: number;
  slantRangeKm: number;
  fsplDb: number;
  marginDb: number;
}

export interface LinkBudgetResult {
  curve: LinkPoint[];
  at0Deg: LinkPoint;
  at10Deg: LinkPoint;
  at90Deg: LinkPoint;
}

export function computeLinkBudget(sbandPowerW: number, groundGainDbi: number): LinkBudgetResult {
  const lam = 3e8 / 2.2e9; // 2.2 GHz
  const gtSat = 6; // dBi
  const tsK = 300; // K
  const rb = 2e6; // 2 Mbit/s
  const reqEbN0 = 9.6; // dB
  const implLoss = 3.0; // dB
  const eirp = 10 * Math.log10(sbandPowerW) + gtSat;
  const gOverT = groundGainDbi - 10 * Math.log10(tsK);

  const calc = (elDeg: number): LinkPoint => {
    const s = Math.sin(elDeg * D2R);
    const d = -R_EARTH * s + Math.sqrt((R_EARTH * s) ** 2 + 2 * R_EARTH * H_ORBIT + H_ORBIT * H_ORBIT);
    const fsplDb = 20 * Math.log10((4 * Math.PI * d) / lam);
    const ebN0 = eirp - fsplDb + gOverT + 228.6 - 10 * Math.log10(rb);
    return {
      elevationDeg: elDeg,
      slantRangeKm: d / 1000,
      fsplDb,
      marginDb: ebN0 - reqEbN0 - implLoss,
    };
  };

  const curve: LinkPoint[] = [];
  for (let e = 0; e <= 90; e += 2) {
    curve.push(calc(e));
  }

  return {
    curve,
    at0Deg: calc(0),
    at10Deg: calc(10),
    at90Deg: calc(90),
  };
}

export interface RequirementRow {
  id: string;
  label: string;
  target: string;
  measured: string;
  met: boolean;
  note?: string;
}

export interface DesignAdvice {
  severity: 'ok' | 'warn' | 'fail';
  text: string;
}

export function evaluateRequirementsAndAdvice(
  params: MissionParams,
  coverage: CoverageResult,
  power: PowerSimulationResult,
  camera: CameraMetrics,
  buffer: DataBufferResult,
  detectionRecallPct = 77,
  detectionPrecisionPct = 94
): { rows: RequirementRow[]; advice: DesignAdvice[] } {
  const effGap =
    coverage.meanGapDays === null ? null : coverage.meanGapDays / (params.cloudFreePct / 100);
  const maxDis = Math.max(power.nominalMaxDischargeWh, power.stressMaxDischargeWh);

  const rows: RequirementRow[] = [
    {
      id: 'R1',
      label: 'Mean gap between looks ≤ 5 days',
      target: '≤ 5.0 d',
      measured: coverage.meanGapDays === null ? 'No looks' : `${coverage.meanGapDays.toFixed(1)} d (max ${coverage.maxGapDays?.toFixed(1)} d)`,
      met: coverage.meanGapDays !== null && coverage.meanGapDays <= 5,
    },
    {
      id: 'R1b',
      label: 'Cloud-free usable gap ≤ 5 days',
      target: '≤ 5.0 d',
      measured: effGap === null ? 'No looks' : `${effGap.toFixed(1)} d at ${params.cloudFreePct}% clear`,
      met: effGap !== null && effGap <= 5,
    },
    {
      id: 'R2',
      label: 'Ground sampling distance ≤ 20 m',
      target: '≤ 20.0 m',
      measured: `${camera.gsdMeters.toFixed(1)} m`,
      met: camera.gsdMeters <= 20,
    },
    {
      id: 'R3',
      label: 'Sun elevation ≥ 30° at imaging',
      target: '≥ 30°',
      measured: '35° to 47° (10:30 SSO)',
      met: true,
    },
    {
      id: 'R4',
      label: 'Generated energy ≥ 1.2 × load',
      target: '≥ 1.20×',
      measured: `${power.marginRatio.toFixed(2)}× (${power.generatedWh.toFixed(1)} / ${power.usedWithMarginWh.toFixed(1)} Wh)`,
      met: power.generatedWh >= power.usedWithMarginWh,
    },
    {
      id: 'R5',
      label: 'Battery discharge ≤ 8 Wh (20% DoD)',
      target: '≤ 8.00 Wh',
      measured: `${maxDis.toFixed(2)} Wh (stress)`,
      met: maxDis <= BATTERY_DOD_LIMIT_WH,
    },
    {
      id: 'R6',
      label: 'Data produced ≤ downlink capacity',
      target: `≤ ${buffer.capacityMB} MB`,
      measured: `${buffer.producedMB} MB (${buffer.utilizationPct.toFixed(0)}%)`,
      met: buffer.producedMB <= buffer.capacityMB,
    },
    {
      id: 'R7',
      label: 'Image to last bit downlinked ≤ 24 h',
      target: '≤ 24.0 h',
      measured:
        buffer.timeToEmptyHours === null
          ? 'Exceeds 24 h'
          : `${buffer.timeToEmptyHours.toFixed(1)} h`,
      met: buffer.timeToEmptyHours !== null && buffer.timeToEmptyHours <= 24,
    },
    {
      id: 'R8',
      label: 'Synthetic detection ≥ 70% recall, ≥ 90% precision',
      target: '≥ 70% / ≥ 90%',
      measured: `${detectionRecallPct.toFixed(0)}% recall · ${detectionPrecisionPct.toFixed(0)}% precision`,
      met: detectionRecallPct >= 70 && detectionPrecisionPct >= 90,
    },
  ];

  const advice: DesignAdvice[] = [];
  if (effGap === null || effGap > 5) {
    advice.push({
      severity: 'warn',
      text: `Coverage bottleneck: usable cloud-free looks are ${
        effGap === null ? 'absent' : `${effGap.toFixed(1)} days apart`
      }. Add satellites (up to 6 for 0.8 d), increase tilt limit, or pair with thermal/radar.`,
    });
  }
  if (buffer.producedMB > buffer.capacityMB) {
    advice.push({
      severity: 'fail',
      text: `Downlink deficit: ${buffer.producedMB} MB/day exceeds ${buffer.capacityMB} MB/day capacity. Reduce frames/day, add a second ground station, or enable onboard cloud screening.`,
    });
  }
  if (maxDis > BATTERY_DOD_LIMIT_WH) {
    advice.push({
      severity: 'fail',
      text: `Battery DoD limit exceeded (${maxDis.toFixed(2)} Wh > 8.0 Wh). Reduce simultaneous TX passes or increase solar area.`,
    });
  }
  if (power.generatedWh < power.usedWithMarginWh) {
    advice.push({
      severity: 'fail',
      text: `Power margin below 20% (${power.generatedWh.toFixed(1)} Wh generated vs ${power.usedWithMarginWh.toFixed(1)} Wh needed). Raise solar output factor or reduce frames.`,
    });
  }
  if (camera.gsdMeters > 20) {
    advice.push({
      severity: 'fail',
      text: `GSD (${camera.gsdMeters.toFixed(1)} m) is coarser than 20 m. Increase focal length or use smaller sensor pixels.`,
    });
  }
  if (params.numSatellites >= 4 && params.groundMaskDeg === 10 && buffer.producedMB * params.numSatellites > buffer.capacityMB * 1.5) {
    advice.push({
      severity: 'warn',
      text: `Constellation ground-station load: ${params.numSatellites} satellites produce ${buffer.producedMB * params.numSatellites} MB/day fleet-wide; a single Delhi-NCR station under a 10° mask would require a second regional station or relay (Section 9.2).`,
    });
  }
  if (advice.length === 0) {
    advice.push({
      severity: 'ok',
      text: 'All engineering requirements close with margin for these parameters. Probe limits by tightening the 10° elevation mask or lowering cloud-free probability.',
    });
  }

  return { rows, advice };
}
