export const D2R = Math.PI / 180;
export const R2D = 180 / Math.PI;

export const MU_EARTH = 3.986e14; // m^3 / s^2
export const R_EARTH = 6371e3; // m
export const H_ORBIT = 500e3; // m
export const R_ORBIT = R_EARTH + H_ORBIT; // 6,871 km
export const INC_DEG = 97.4;
export const INC_RAD = INC_DEG * D2R;
export const W_EARTH = 7.2921159e-5; // rad/s
export const SUN_RATE = (0.9856 * D2R) / 86400; // rad/s (mean Sun RA rate)
export const J2_EARTH = 1.08262668e-3;
export const R_EQ_EARTH = 6378.137e3;

// Season epoch: 15 Oct 2026 00:00 UTC -> 47 days to 30 Nov 2026
export const SEASON_DAYS = 47;
export const DAY_SEC = 86400;
export const IST_OFFSET_SEC = 19800; // +5h 30m
export const RA0_SUN = 200.8 * D2R;
export const GMST0 = RA0_SUN - Math.PI; // 10:30 descending node alignment
export const RAAN0 = RA0_SUN - 22.5 * D2R - Math.PI;

export type TargetDistrictId = 'sangrur' | 'bathinda' | 'patiala' | 'karnal';

export interface TargetDistrict {
  id: TargetDistrictId;
  name: string;
  shortName: string;
  lat: number;
  lon: number;
  villages: [string, string, string, string];
}

export const TARGET_DISTRICTS: TargetDistrict[] = [
  {
    id: 'sangrur',
    name: 'Sangrur District, Punjab',
    shortName: 'Sangrur',
    lat: 30.25,
    lon: 75.85,
    villages: ['Bhawanigarh', 'Sunam', 'Lehragaga', 'Dhuri'],
  },
  {
    id: 'bathinda',
    name: 'Bathinda District, Punjab',
    shortName: 'Bathinda',
    lat: 30.21,
    lon: 74.95,
    villages: ['Talwandi Sabo', 'Rampura Phul', 'Maur', 'Goniana'],
  },
  {
    id: 'patiala',
    name: 'Patiala District, Punjab',
    shortName: 'Patiala',
    lat: 30.34,
    lon: 76.39,
    villages: ['Nabha', 'Samana', 'Rajpura', 'Patran'],
  },
  {
    id: 'karnal',
    name: 'Karnal District, Haryana',
    shortName: 'Karnal',
    lat: 29.69,
    lon: 76.99,
    villages: ['Assandh', 'Gharaunda', 'Indri', 'Nilokheri'],
  },
];

export const SANGRUR = TARGET_DISTRICTS[0];

export function getTargetDistrict(id: TargetDistrictId = 'sangrur'): TargetDistrict {
  return TARGET_DISTRICTS.find((d) => d.id === id) ?? SANGRUR;
}

export const GROUND_STATION = {
  name: 'SRM Delhi-NCR Ground Station',
  lat: 28.83,
  lon: 77.57,
};

export const SUN_ELEV_MIN_DEG = 30;
export const SAT_ELEV_MIN_DEG = 45;

export const BATTERY_CAPACITY_WH = 40;
export const BATTERY_DOD_LIMIT_WH = 8; // 20% max DoD -> 32 Wh floor
export const BATTERY_MIN_WH = 32;

export const POWER_LOADS = {
  obcW: 0.4,
  epsW: 0.2,
  adcsW: 1.2,
  uhfListenW: 0.3,
  alwaysOnW: 2.1, // 0.4 + 0.2 + 1.2 + 0.3
  cameraW: 3.0,
  uhfTxW: 2.0,
  sbandTxW: 8.0,
  solarPeakW: 20.0,
  solarSunlitAvgW: 14.0, // 70% of 20W
};

export interface MissionParams {
  targetDistrictId: TargetDistrictId;
  maxTiltDeg: number; // 0..40
  numSatellites: number; // 1..6
  framesPerDay: number; // 1..36
  solarFactor: number; // 0.5..1.0
  cloudFreePct: number; // 10..100
  groundMaskDeg: 0 | 5 | 10; // 0 = brief (360 MB), 5 = 282 MB, 10 = 181 MB
  focalLengthMm: number; // 50..300
  pixelPitchUm: number; // 3..10
  sbandPowerW: number; // 0.5..5
  groundGainDbi: number; // 20..38
}

export const DEFAULT_MISSION_PARAMS: MissionParams = {
  targetDistrictId: 'sangrur',
  maxTiltDeg: 25,
  numSatellites: 1,
  framesPerDay: 10,
  solarFactor: 1.0,
  cloudFreePct: 60,
  groundMaskDeg: 0,
  focalLengthMm: 150,
  pixelPitchUm: 5.5,
  sbandPowerW: 2.0,
  groundGainDbi: 30,
};

export interface ScenarioPreset {
  id: string;
  label: string;
  summary: string;
  params: Partial<MissionParams>;
}

export const SCENARIO_PRESETS: ScenarioPreset[] = [
  {
    id: 'baseline',
    label: 'Baseline',
    summary: '1 sat, ±25° tilt, 10 frames/day, brief passes (360 MB)',
    params: {
      maxTiltDeg: 25,
      numSatellites: 1,
      framesPerDay: 10,
      solarFactor: 1.0,
      groundMaskDeg: 0,
      focalLengthMm: 150,
      pixelPitchUm: 5.5,
    },
  },
  {
    id: 'daily',
    label: '6-Sat Daily',
    summary: '6 phased CubeSats in one plane → 0.8 d mean revisit',
    params: {
      maxTiltDeg: 25,
      numSatellites: 6,
      framesPerDay: 10,
      solarFactor: 1.0,
      groundMaskDeg: 0,
    },
  },
  {
    id: 'practical',
    label: '10° GS Mask',
    summary: 'Realistic horizon mask (10°) + 0.8 solar derating',
    params: {
      maxTiltDeg: 25,
      numSatellites: 1,
      framesPerDay: 10,
      solarFactor: 0.8,
      groundMaskDeg: 10,
    },
  },
  {
    id: 'stress',
    label: 'Stress Case',
    summary: '10° tilt, 36 frames/day (360 MB), 0.5 solar, 10° GS mask',
    params: {
      maxTiltDeg: 10,
      numSatellites: 1,
      framesPerDay: 36,
      solarFactor: 0.5,
      groundMaskDeg: 10,
    },
  },
];

export const GROUND_MASK_CAPACITY_MB: Record<0 | 5 | 10, { label: string; capacityMB: number; passesLabel: string }> = {
  0: {
    label: 'Brief baseline (0° mask · 4 × 8 min, 75% usable)',
    capacityMB: 360,
    passesLabel: '4.5 passes/day · 39.8 min link',
  },
  5: {
    label: '5° elevation mask (moderate horizon clearance)',
    capacityMB: 282,
    passesLabel: '3.5 passes/day · 25.1 min link',
  },
  10: {
    label: '10° practical mask (trees/buildings/path loss)',
    capacityMB: 181,
    passesLabel: '2.8 passes/day · 16.1 min link',
  },
};

export interface SubsystemSpec {
  id: string;
  name: string;
  shortName: string;
  power: string;
  role: string;
  bus: 'power' | 'data' | 'both';
  detail: string;
}

export const SUBSYSTEMS: SubsystemSpec[] = [
  {
    id: 'solar',
    name: 'Body-mounted Solar Panels',
    shortName: 'Solar Panels',
    power: '20 W peak · 14 W avg sunlit',
    role: '70% sunlit average generation (209–210.4 Wh/day)',
    bus: 'power',
    detail: 'Feeds the EPS MPPT charge controller during the 58.8 min sunlit arc of each 94.5 min orbit.',
  },
  {
    id: 'eps',
    name: 'Electrical Power System (EPS)',
    shortName: 'EPS',
    power: '0.2 W always on',
    role: 'MPPT charge control, 3.3 V / 5 V / 12 V regulation, battery protection',
    bus: 'power',
    detail: 'Distributes regulated power across all spacecraft subsystems and prevents battery discharge below 32 Wh (20% DoD).',
  },
  {
    id: 'battery',
    name: 'Li-Ion Battery Pack',
    shortName: 'Battery 40 Wh',
    power: '40 Wh capacity · ≤ 8 Wh DoD',
    role: 'Sustains loads across 35.7 min worst-case eclipse',
    bus: 'power',
    detail: 'Maximum simulated discharge is 1.49 Wh nominal (3.7%) and 2.54 Wh under dual-radio stress (6.4%), well under the 8 Wh limit.',
  },
  {
    id: 'adcs',
    name: 'Attitude Determination & Control (ADCS)',
    shortName: 'ADCS',
    power: '1.2 W always on',
    role: '3-axis pointing to ±25° off-nadir, sun sensors, gyro, magnetometer, reaction wheels',
    bus: 'both',
    detail: 'Dominant power consumer (28.8 Wh/day of the 52.0 Wh total). Enables off-nadir slewing up to 233 km cross-track.',
  },
  {
    id: 'camera',
    name: '4-Band Multispectral Payload',
    shortName: '4-Band Camera',
    power: '3.0 W while imaging (600 s/day)',
    role: 'R, G, B, NIR · f = 150 mm · 5.5 µm · 4096 × 3000 px',
    bus: 'both',
    detail: 'Delivers 18.3 m GSD over a 75.1 × 55.0 km frame. Captures 10 compressed frames (100 MB) per imaging day.',
  },
  {
    id: 'obc',
    name: 'On-Board Computer (OBC)',
    shortName: 'OBC & Flash',
    power: '0.4 W always on',
    role: 'Commanding, scheduling, image compression, 32 GB flash buffer',
    bus: 'both',
    detail: 'Coordinates pass schedules over Sangrur (~10:52 IST), compresses frames to 10 MB each, and queues S-band downlink.',
  },
  {
    id: 'uhf',
    name: 'UHF Transceiver',
    shortName: 'UHF Radio',
    power: '0.3 W listen · 2.0 W TX',
    role: 'Commands uplink & 0.5 MB/day health telemetry at 9.6 kbit/s',
    bus: 'both',
    detail: 'Uses 417 s/day (29% of 1.73 MB/day capacity) to deliver health telemetry and receive tasking plans.',
  },
  {
    id: 'sband',
    name: 'S-Band Payload Downlink',
    shortName: 'S-Band Radio',
    power: '8.0 W transmitting',
    role: '2 Mbit/s payload downlink at 2.2 GHz via patch antenna',
    bus: 'both',
    detail: 'Transfers 100 MB in 400 s (28% of 360 MB brief capacity, or 52% of 191 MB under a 10° mask) within 1.6 to 12 hours.',
  },
];

export const MISSION_LOGIC_STEPS = [
  {
    step: '01. Question',
    line1: 'Which Sangrur fields burned since the last look, and how many hectares per village?',
    line2: 'The dated map must reach officers within 24 h so teams act while evidence is fresh.',
  },
  {
    step: '02. Measurement',
    line1: 'Reflectance change in red and near-infrared compared with the previous look at ≤ 20 m.',
    line2: 'A burn scar is a dark patch of at least 3 × 3 pixels (0.3 ha) with a sharp field boundary.',
  },
  {
    step: '03. Physics',
    line1: 'Ash and char reflect far less red and NIR light than dry golden stubble.',
    line2: 'A Sun-synchronous 10:30 descending orbit holds sun angles consistent (35°–47°).',
  },
  {
    step: '04. Instrument',
    line1: '4-band camera (R, G, B, NIR), f = 150 mm, 5.5 µm pixels, 4096 × 3000: 18.3 m GSD.',
    line2: 'Covers a 75 × 55 km frame; 3 W while imaging, 10 MB per compressed frame.',
  },
  {
    step: '05. Spacecraft',
    line1: '3U bus (10 × 10 × 34 cm, ≤ 6 kg), 3-axis pointing ±25° off-nadir (~233 km reach).',
    line2: '14 W sunlit average solar, 40 Wh battery, 2 Mbit/s S-band + 9.6 kbit/s UHF.',
  },
];

export const MISSION_COMPARISON = [
  {
    approach: 'VIIRS / MODIS active fire',
    pixelSize: '375 m / 1 km',
    revisit: 'Several per day',
    tasking: 'No',
    limit: 'Too coarse for single fields; counts active flames, not burned area',
  },
  {
    approach: 'Sentinel-2 imagery',
    pixelSize: '10 m (VIS/NIR)',
    revisit: 'About 5 days',
    tasking: 'No',
    limit: 'Free and fine, but fixed schedule and not tasked for one district',
  },
  {
    approach: 'Landsat 8/9',
    pixelSize: '30 m',
    revisit: '8 to 16 days',
    tasking: 'No',
    limit: 'Coarser resolution and slower revisit cadence',
  },
  {
    approach: 'Drone survey',
    pixelSize: 'Centimetres',
    revisit: 'On demand',
    tasking: 'Yes',
    limit: 'Small coverage area; requires pilots and airspace clearances',
  },
  {
    approach: 'PARALI-Sat (1 satellite)',
    pixelSize: '18.3 m',
    revisit: '4.5 d mean (9 d max)',
    tasking: 'Yes',
    limit: 'Revisit gaps up to 9 days; optical sensor blocked by cloud/smoke',
  },
  {
    approach: 'PARALI-Sat (6 satellites)',
    pixelSize: '18.3 m',
    revisit: '0.8 d mean (1 d max)',
    tasking: 'Yes',
    limit: 'Higher constellation cost & ground-station load; cloud limit remains',
  },
];

export const ROADMAP_STAGES = [
  {
    stage: 'Stage 0 · Concept & Simulation (Done)',
    setup: 'Orbit, eclipse, revisit, power, data and synthetic burn-scar rule verified in simulation.',
    goal: 'Baseline mission sizing and honest limit quantification.',
    done: true,
  },
  {
    stage: 'Stage 1 · Real Imagery Calibration',
    setup: 'Use free Sentinel-2 scenes of Sangrur (2024–26) resampled to 18.3 m as a camera stand-in.',
    goal: 'Tune Td and atmospheric correction on real scars; measure real false alarms.',
    done: false,
  },
  {
    stage: 'Stage 2 · Flight Hardware Selection',
    setup: 'Select commercial 4-band camera, ADCS, and radios from supplier datasheets.',
    goal: 'Replace assumed camera/link figures with measured datasheet values.',
    done: false,
  },
  {
    stage: 'Stage 3 · Bench Engineering Model',
    setup: 'OBC, EPS, UHF/S-band radios, and camera in hardware-in-the-loop orbit tests.',
    goal: 'Verify timing, compression throughput, power transients, and safe modes.',
    done: false,
  },
  {
    stage: 'Stage 4 · Licensing & Environmental Tests',
    setup: 'IN-SPACe authorization, frequency coordination, thermal/vibration qualification.',
    goal: 'Flight readiness and launch vehicle integration.',
    done: false,
  },
  {
    stage: 'Stage 5 · Burning Season Operations',
    setup: 'Tasking over Sangrur (15 Oct–30 Nov) with district team field verification.',
    goal: 'Validate village burned-hectare maps against ground truth.',
    done: false,
  },
];

export const ASSUMPTIONS_LIST = [
  { item: 'Camera payload', value: 'f = 150 mm, 5.5 µm, 4096 × 3000 px, R/G/B/NIR, 3 W, 10 MB/frame', rationale: 'Assumed optical payload per brief when no vendor datasheet is fixed.' },
  { item: 'Frames per imaging day', value: '10 frames (100 MB/day)', rationale: '2 tiles of Sangrur, 2 cloud retakes, 6 neighbouring district tiles.' },
  { item: 'Camera active time', value: '600 s per imaging day (60 s/frame)', rationale: 'Includes slew settling, exposure, readout, and warm-up.' },
  { item: 'Health telemetry', value: '0.5 MB/day (~6 B/s average)', rationale: 'Housekeeping frames downlinked via 9.6 kbit/s UHF.' },
  { item: 'S-band carrier', value: '2.2 GHz (λ = 0.136 m)', rationale: 'Standard CubeSat S-band downlink frequency for FSPL link modeling.' },
  { item: 'Ground station', value: '28.83° N, 77.57° E (near SRM Delhi-NCR)', rationale: 'Regional station close to Sangrur allowing rapid same-pass downlink.' },
  { item: 'Local descending node', value: '10:30 LTDN (target crossing ~10:46 IST)', rationale: 'Consistent sun illumination before afternoon convective clouds form.' },
  { item: 'Sun elevation limit', value: '≥ 30° at Sangrur target', rationale: 'Ensures sufficient SNR and consistent reflectance comparison.' },
  { item: 'Scene reflectances', value: 'Stubble NIR 0.30, char 0.08–0.16, wet soil 0.14–0.22', rationale: 'Typical synthetic ranges for logic validation, not measured ground truth.' },
  { item: 'Cloud cover', value: 'Excluded from geometric revisit; modelled via cloud-free slider', rationale: 'Geometric revisit represents clear-sky opportunities; slider shows effective cadence.' },
];

export const GLOSSARY_TERMS = [
  { term: 'CubeSat (3U)', meaning: 'Standardized nanosatellite built from three 10 cm units: 10 × 10 × 34 cm, ≤ 6 kg.' },
  { term: 'SSO', meaning: 'Sun-synchronous orbit: orbital plane precesses at 0.9856°/day via Earth J2 bulge so local solar time stays constant.' },
  { term: 'LTDN', meaning: 'Local Time of Descending Node (10:30 here), keeping shadows and illumination geometry repeatable.' },
  { term: 'GSD', meaning: 'Ground Sampling Distance: physical ground width covered by one sensor pixel (18.3 m at 500 km).' },
  { term: 'Off-nadir angle (η)', meaning: 'Tilt angle between straight-down (nadir) and line-of-sight to Sangrur (up to ±25°).' },
  { term: 'β angle', meaning: 'Angle between the Sun vector and the orbital plane (~23°–24° here), governing eclipse duration.' },
  { term: 'DoD', meaning: 'Battery Depth of Discharge (limited to 20% = 8 Wh of the 40 Wh pack).' },
  { term: 'NIR', meaning: 'Near-Infrared band (~750–900 nm); bright dry straw reflects strongly (~0.30) while char absorbs (~0.08–0.16).' },
  { term: 'Recall / Precision', meaning: 'Recall: fraction of truly burned fields detected; Precision: fraction of flagged fields truly burned.' },
  { term: 'ADCS / OBC / EPS', meaning: 'Attitude Determination & Control / On-Board Computer / Electrical Power System.' },
];
