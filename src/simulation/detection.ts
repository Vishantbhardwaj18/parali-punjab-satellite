import { TargetDistrictId, getTargetDistrict } from './constants';

export type FieldCategory = 'green_crop' | 'dry_stubble' | 'burned' | 'wet_ploughed';
export type MitigationMode = 'none' | 'second_look_or_thermal';

export interface SyntheticField {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  areaHa: number;
  villageIndex: number;
  village: string;
  category: FieldCategory;
  burnedFraction: number; // 0 for unburned, 0.6..1.0 for burned
  variability: [number, number];
  burnNir: number;
  burnRed: number;
  ploughNir: number;
  ploughRed: number;
  persistsOnSecondLook: boolean;
}

export interface SyntheticScene {
  seed: number;
  size: number; // 120 pixels (2.16 km at 18.3 m)
  pixelFieldId: Int16Array;
  fields: SyntheticField[];
  noiseMatrix: Float32Array; // size*size*6
}

export interface DetectionParams {
  noiseSigma: number; // 0..0.08 (default 0.02)
  hazeDiff: number; // 0..2.0 (default 0.5)
  nirThresholdTd: number; // 0.02..0.20 (default 0.05)
  mitigationMode?: MitigationMode;
}

export const DEFAULT_DETECTION_PARAMS: DetectionParams = {
  noiseSigma: 0.02,
  hazeDiff: 0.5,
  nirThresholdTd: 0.05,
  mitigationMode: 'none',
};

const PIXEL_AREA_HA = (18.3 * 18.3) / 1e4; // ~0.033489 ha per pixel
const VILLAGES = ['Bhawanigarh', 'Sunam', 'Lehragaga', 'Dhuri'];

function createRng(seedInput: number) {
  let s = (seedInput >>> 0) || 1;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(6.2831853 * rnd());
  return { rnd, gauss };
}

export function generateSyntheticScene(seed = 1042): SyntheticScene {
  const { rnd, gauss } = createRng(seed);
  const size = 120;
  const pixelFieldId = new Int16Array(size * size).fill(-1);
  const rects: Array<[number, number, number, number]> = [];
  const stack: Array<[number, number, number, number]> = [[0, 0, size, size]];

  while (stack.length > 0) {
    const [x, y, w, h] = stack.pop()!;
    const areaHa = w * h * PIXEL_AREA_HA;
    const targetHa = Math.exp(Math.log(0.25) + rnd() * Math.log(16));
    if (areaHa <= targetHa * 1.6 || Math.min(w, h) < 4) {
      rects.push([x, y, w, h]);
      continue;
    }
    if (w >= h) {
      const k = Math.floor((0.35 + 0.3 * rnd()) * w);
      stack.push([x, y, k, h], [x + k, y, w - k, h]);
    } else {
      const k = Math.floor((0.35 + 0.3 * rnd()) * h);
      stack.push([x, y, w, k], [x, y + k, w, h - k]);
    }
  }

  const fields: SyntheticField[] = rects.map(([x, y, w, h], id) => {
    const isGreen = rnd() < 0.2;
    const isBurned = !isGreen && rnd() < 0.375;
    const isPloughed = !isGreen && !isBurned && rnd() < 0.125;
    const category: FieldCategory = isGreen
      ? 'green_crop'
      : isBurned
        ? 'burned'
        : isPloughed
          ? 'wet_ploughed'
          : 'dry_stubble';

    const burnedFraction = isBurned ? 0.6 + 0.4 * rnd() : 0;
    const qx = x + w / 2 < size / 2 ? 0 : 1;
    const qy = y + h / 2 < size / 2 ? 0 : 1;
    const villageIndex = qy * 2 + qx;
    const village = VILLAGES[villageIndex];
    // Burned scars persist on a 2nd look/thermal check; wet soil dries in ~92% of cases
    const persistsOnSecondLook = isBurned || (isPloughed && rnd() < 0.08);

    return {
      id,
      x,
      y,
      w,
      h,
      areaHa: w * h * PIXEL_AREA_HA,
      villageIndex,
      village,
      category,
      burnedFraction,
      variability: [1 + 0.08 * gauss(), 1 + 0.08 * gauss()],
      burnNir: 0.08 + 0.08 * rnd(),
      burnRed: 0.05 + 0.05 * rnd(),
      ploughNir: 0.14 + 0.08 * rnd(),
      ploughRed: 0.1 + 0.08 * rnd(),
      persistsOnSecondLook,
    };
  });

  for (const f of fields) {
    const startY = f.y + (f.y > 0 ? 1 : 0);
    const startX = f.x + (f.x > 0 ? 1 : 0);
    for (let j = startY; j < f.y + f.h; j++) {
      for (let k = startX; k < f.x + f.w; k++) {
        pixelFieldId[j * size + k] = f.id;
      }
    }
  }

  const noiseMatrix = new Float32Array(size * size * 6);
  for (let i = 0; i < noiseMatrix.length; i++) {
    noiseMatrix[i] = gauss();
  }

  return { seed, size, pixelFieldId, fields, noiseMatrix };
}

export interface SizeBracketResult {
  label: string;
  fields: number;
  burned: number;
  recallPct: number | null;
  falseAlarmPct: number | null;
}

export interface VillageReportRow {
  village: string;
  totalFields: number;
  detectedBurnedFields: number;
  trueBurnedFields: number;
  detectedBurnedHa: number;
  trueBurnedHa: number;
}

export interface DetectionEvaluation {
  size: number;
  red1: Float32Array;
  nir1: Float32Array;
  red2: Float32Array;
  nir2: Float32Array;
  flaggedPixels: Uint8Array;
  fieldDetected: Uint8Array;
  totalFields: number;
  trulyBurnedFields: number;
  truePositives: number;
  falsePositives: number;
  falseNegatives: number;
  recallPct: number;
  precisionPct: number;
  f1Score: number;
  falseAlarmPct: number;
  trueBurnedHa: number;
  detectedBurnedHa: number;
  areaUnderestimatePct: number;
  partialBurn80To100RecallPct: number | null;
  partialBurn60To80RecallPct: number | null;
  wetPloughedFalseAlarmPct: number | null;
  sizeBrackets: SizeBracketResult[];
  villageReport: VillageReportRow[];
}

export function evaluateBurnDetection(
  scene: SyntheticScene,
  params: DetectionParams,
  districtId: TargetDistrictId = 'sangrur'
): DetectionEvaluation {
  const { size, pixelFieldId, fields, noiseMatrix } = scene;
  const totalPx = size * size;
  const red1 = new Float32Array(totalPx);
  const nir1 = new Float32Array(totalPx);
  const red2 = new Float32Array(totalPx);
  const nir2 = new Float32Array(totalPx);
  const flaggedPixels = new Uint8Array(totalPx);

  const s = params.noiseSigma;
  const hz = params.hazeDiff;
  const td = params.nirThresholdTd;
  const applyMitigation = params.mitigationMode === 'second_look_or_thermal';

  for (let i = 0; i < totalPx; i++) {
    const fid = pixelFieldId[i];
    const f = fid >= 0 ? fields[fid] : null;
    let r1 = 0.18;
    let n1 = 0.22;
    let r2 = 0.18;
    let n2 = 0.22;

    if (f) {
      if (f.category === 'green_crop') {
        r1 = 0.05 * f.variability[0];
        n1 = 0.4 * f.variability[1];
        r2 = r1;
        n2 = n1;
      } else {
        r1 = 0.22 * f.variability[0];
        n1 = 0.3 * f.variability[1];
        r2 = r1;
        n2 = n1;
        if (f.category === 'burned') {
          r2 = (1 - f.burnedFraction) * r1 + f.burnedFraction * f.burnRed;
          n2 = (1 - f.burnedFraction) * n1 + f.burnedFraction * f.burnNir;
        } else if (f.category === 'wet_ploughed') {
          r2 = f.ploughRed;
          n2 = f.ploughNir;
        }
      }
    }

    const nIdx = i * 6;
    r1 += 0.012 * noiseMatrix[nIdx] + s * noiseMatrix[nIdx + 2];
    n1 += 0.012 * noiseMatrix[nIdx + 1] + s * noiseMatrix[nIdx + 3];
    r2 += 0.012 * noiseMatrix[nIdx + 1] + s * noiseMatrix[nIdx + 4] + 0.03 * hz;
    n2 += 0.012 * noiseMatrix[nIdx] + s * noiseMatrix[nIdx + 5] + 0.02 * hz;

    red1[i] = r1;
    nir1[i] = n1;
    red2[i] = r2;
    nir2[i] = n2;

    let rawFlag = n2 - n1 < -td && n2 < 0.2 && r2 - r1 < -0.06 ? 1 : 0;
    if (rawFlag && applyMitigation && f && !f.persistsOnSecondLook) {
      rawFlag = 0;
    }
    flaggedPixels[i] = rawFlag;
  }

  const fieldDetected = new Uint8Array(fields.length);
  const fieldFlaggedCount = new Int32Array(fields.length);
  const fieldPureCount = new Int32Array(fields.length);

  for (let i = 0; i < totalPx; i++) {
    const fid = pixelFieldId[i];
    if (fid >= 0) {
      fieldPureCount[fid]++;
      fieldFlaggedCount[fid] += flaggedPixels[i];
    }
  }

  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;
  let trulyBurned = 0;
  let trueBurnedHa = 0;
  let detectedBurnedHa = 0;

  let hiBurnTotal = 0;
  let hiBurnFound = 0;
  let loBurnTotal = 0;
  let loBurnFound = 0;
  let ploughedTotal = 0;
  let ploughedFlagged = 0;

  const brackets = [
    { label: '< 0.5 ha', min: 0, max: 0.5, fields: 0, burned: 0, tp: 0, unburned: 0, fp: 0 },
    { label: '0.5 to 1 ha', min: 0.5, max: 1.0, fields: 0, burned: 0, tp: 0, unburned: 0, fp: 0 },
    { label: '1 to 2 ha', min: 1.0, max: 2.0, fields: 0, burned: 0, tp: 0, unburned: 0, fp: 0 },
    { label: '2 to 5 ha', min: 2.0, max: 5.5, fields: 0, burned: 0, tp: 0, unburned: 0, fp: 0 },
  ];

  const districtVillages = getTargetDistrict(districtId).villages;
  const villageMap = new Map<string, VillageReportRow>();
  for (const v of districtVillages) {
    villageMap.set(v, {
      village: v,
      totalFields: 0,
      detectedBurnedFields: 0,
      trueBurnedFields: 0,
      detectedBurnedHa: 0,
      trueBurnedHa: 0,
    });
  }

  fields.forEach((f, idx) => {
    const pure = fieldPureCount[idx];
    const flagged = fieldFlaggedCount[idx];
    const det = pure > 0 && flagged / pure >= 0.5;
    fieldDetected[idx] = det ? 1 : 0;

    const br = brackets.find((b) => f.areaHa >= b.min && f.areaHa < b.max) ?? brackets[3];
    br.fields++;

    const vName = districtVillages[f.villageIndex] ?? districtVillages[0];
    const vr = villageMap.get(vName)!;
    vr.totalFields++;

    if (f.category === 'burned') {
      trulyBurned++;
      trueBurnedHa += f.areaHa * f.burnedFraction;
      vr.trueBurnedFields++;
      vr.trueBurnedHa += f.areaHa * f.burnedFraction;
      br.burned++;
      if (det) {
        tp++;
        br.tp++;
      } else {
        fn++;
      }

      if (f.burnedFraction >= 0.8) {
        hiBurnTotal++;
        if (det) hiBurnFound++;
      } else {
        loBurnTotal++;
        if (det) loBurnFound++;
      }
    } else {
      br.unburned++;
      if (det) {
        fp++;
        br.fp++;
      } else {
        tn++;
      }

      if (f.category === 'wet_ploughed') {
        ploughedTotal++;
        if (det) ploughedFlagged++;
      }
    }

    if (det) {
      const estHa = flagged * PIXEL_AREA_HA;
      detectedBurnedHa += estHa;
      vr.detectedBurnedFields++;
      vr.detectedBurnedHa += estHa;
    }
  });

  const recallPct = trulyBurned > 0 ? (tp / trulyBurned) * 100 : 0;
  const precisionPct = tp + fp > 0 ? (tp / (tp + fp)) * 100 : 100;
  const f1Score =
    recallPct + precisionPct > 0
      ? (2 * (recallPct / 100) * (precisionPct / 100)) / ((recallPct + precisionPct) / 100)
      : 0;
  const falseAlarmPct = fp + tn > 0 ? (fp / (fp + tn)) * 100 : 0;
  const areaUnderestimatePct =
    trueBurnedHa > 0 ? ((trueBurnedHa - detectedBurnedHa) / trueBurnedHa) * 100 : 0;

  return {
    size,
    red1,
    nir1,
    red2,
    nir2,
    flaggedPixels,
    fieldDetected,
    totalFields: fields.length,
    trulyBurnedFields: trulyBurned,
    truePositives: tp,
    falsePositives: fp,
    falseNegatives: fn,
    recallPct,
    precisionPct,
    f1Score,
    falseAlarmPct,
    trueBurnedHa,
    detectedBurnedHa,
    areaUnderestimatePct,
    partialBurn80To100RecallPct: hiBurnTotal > 0 ? (hiBurnFound / hiBurnTotal) * 100 : null,
    partialBurn60To80RecallPct: loBurnTotal > 0 ? (loBurnFound / loBurnTotal) * 100 : null,
    wetPloughedFalseAlarmPct: ploughedTotal > 0 ? (ploughedFlagged / ploughedTotal) * 100 : null,
    sizeBrackets: brackets.map((b) => ({
      label: b.label,
      fields: b.fields,
      burned: b.burned,
      recallPct: b.burned > 0 ? (b.tp / b.burned) * 100 : null,
      falseAlarmPct: b.unburned > 0 ? (b.fp / b.unburned) * 100 : null,
    })),
    villageReport: Array.from(villageMap.values()),
  };
}

export interface ThresholdSweepPoint {
  td: number;
  recallPct: number;
  precisionPct: number;
  f1Score: number;
}

export function computeThresholdSweep(
  scene: SyntheticScene,
  noiseSigma: number,
  hazeDiff: number,
  mitigationMode: MitigationMode = 'none'
): ThresholdSweepPoint[] {
  const out: ThresholdSweepPoint[] = [];
  for (let td = 0.02; td <= 0.165; td += 0.02) {
    const res = evaluateBurnDetection(scene, {
      noiseSigma,
      hazeDiff,
      nirThresholdTd: Number(td.toFixed(2)),
      mitigationMode,
    });
    out.push({
      td: Number(td.toFixed(2)),
      recallPct: res.recallPct,
      precisionPct: res.precisionPct,
      f1Score: res.f1Score * 100,
    });
  }
  return out;
}

export interface NoiseHazeSensitivityResult {
  noisePoints: Array<{ sigma: number; recallPct: number; precisionPct: number }>;
  hazePoints: Array<{ haze: number; recallPct: number; precisionPct: number }>;
}

export function computeNoiseAndHazeSensitivity(
  scene: SyntheticScene,
  nirThresholdTd: number,
  activeNoiseSigma: number,
  activeHazeDiff: number,
  mitigationMode: MitigationMode = 'none'
): NoiseHazeSensitivityResult {
  const noiseLevels = [0.0, 0.01, 0.02, 0.04, 0.06, 0.08];
  const hazeLevels = [0.0, 0.5, 1.0, 1.5, 2.0];

  const noisePoints = noiseLevels.map((sigma) => {
    const res = evaluateBurnDetection(scene, {
      noiseSigma: sigma,
      hazeDiff: activeHazeDiff,
      nirThresholdTd,
      mitigationMode,
    });
    return { sigma, recallPct: res.recallPct, precisionPct: res.precisionPct };
  });

  const hazePoints = hazeLevels.map((haze) => {
    const res = evaluateBurnDetection(scene, {
      noiseSigma: activeNoiseSigma,
      hazeDiff: haze,
      nirThresholdTd,
      mitigationMode,
    });
    return { haze, recallPct: res.recallPct, precisionPct: res.precisionPct };
  });

  return { noisePoints, hazePoints };
}

export function formatVillageReportCsv(
  evaluation: DetectionEvaluation,
  params: DetectionParams,
  districtName: string
): string {
  const header = [
    'District',
    'Village_Sector',
    'Total_Fields',
    'Detected_Burned_Fields',
    'True_Burned_Fields',
    'Detected_Burned_Ha',
    'True_Burned_Ha',
    'Haze_Index',
    'NIR_Threshold_Td',
    'Mitigation_Mode',
  ].join(',');

  const rows = evaluation.villageReport.map((vr) =>
    [
      `"${districtName}"`,
      `"${vr.village}"`,
      vr.totalFields,
      vr.detectedBurnedFields,
      vr.trueBurnedFields,
      vr.detectedBurnedHa.toFixed(2),
      vr.trueBurnedHa.toFixed(2),
      params.hazeDiff.toFixed(1),
      params.nirThresholdTd.toFixed(2),
      params.mitigationMode ?? 'none',
    ].join(',')
  );

  return [header, ...rows].join('\n');
}
