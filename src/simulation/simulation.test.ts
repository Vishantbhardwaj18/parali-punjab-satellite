import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_MISSION_PARAMS } from './constants';
import {
  betaAngleDeg,
  computeCoverage,
  computeDetailedPassesForDay,
  computeEclipseSeason,
  getOrbitMechanics,
} from './orbital';
import {
  computeCameraMetrics,
  computeLinkBudget,
  evaluateRequirementsAndAdvice,
  simulateDayDataBuffer,
  simulateDayPowerAndBattery,
} from './budgets';
import {
  DEFAULT_DETECTION_PARAMS,
  computeNoiseAndHazeSensitivity,
  computeThresholdSweep,
  evaluateBurnDetection,
  formatVillageReportCsv,
  generateSyntheticScene,
} from './detection';

test('orbital mechanics match PARALI-Sat report Chapter 6 & Table 8.1', () => {
  const orb = getOrbitMechanics(500);
  assert.ok(Math.abs(orb.speedKmS - 7.617) < 0.01, `speed ${orb.speedKmS}`);
  assert.ok(Math.abs(orb.periodMin - 94.5) < 0.1, `period ${orb.periodMin}`);
  assert.ok(Math.abs(orb.orbitsPerDay - 15.24) < 0.02, `orbits/day ${orb.orbitsPerDay}`);
  assert.ok(Math.abs(orb.maxEclipseMin - 35.7) < 0.1, `eclipse ${orb.maxEclipseMin}`);
  assert.ok(Math.abs(orb.groundSpeedMS - 7062) < 5, `groundSpeed ${orb.groundSpeedMS}`);
  assert.ok(Math.abs(orb.j2PrecessionDegDay - 0.989) < 0.02, `J2 ${orb.j2PrecessionDegDay}`);
});

test('seasonal eclipse & beta angle remain around 23-24 deg and 34-35 min', () => {
  const beta0 = betaAngleDeg(0);
  assert.ok(beta0 > 20 && beta0 < 27, `beta0=${beta0}`);
  const season = computeEclipseSeason();
  assert.equal(season.length, 47);
  const meanEcl = season.reduce((a, b) => a + b.eclipseMin, 0) / season.length;
  assert.ok(meanEcl >= 33.5 && meanEcl <= 35.7, `meanEcl=${meanEcl}`);
});

test('coverage revisit improves from 1 satellite (~4.5 d) to 6 satellites (<1 d)', () => {
  const cov0 = computeCoverage(0, 1);
  assert.equal(cov0.count, 0, 'zero tilt should have 0 direct hits in 47d');

  const cov1 = computeCoverage(25, 1);
  assert.ok(cov1.count >= 9 && cov1.count <= 13, `1-sat looks=${cov1.count}`);
  assert.ok(cov1.meanGapDays !== null && cov1.meanGapDays > 3.5 && cov1.meanGapDays < 5.5);

  const cov6 = computeCoverage(25, 6);
  assert.ok(cov6.count >= 50, `6-sat looks=${cov6.count}`);
  assert.ok(cov6.meanGapDays !== null && cov6.meanGapDays < 1.0);
  assert.ok(cov6.maxGapDays !== null && cov6.maxGapDays <= 1.5);
});

test('regional districts compute valid coverage and detailed ground passes carry elevation & capacity', () => {
  const covBathinda = computeCoverage(25, 1, 'bathinda');
  assert.ok(covBathinda.count >= 8 && covBathinda.count <= 15, `Bathinda looks=${covBathinda.count}`);

  const passes0 = computeDetailedPassesForDay(0, 1, 0);
  assert.ok(passes0.length >= 2 && passes0.length <= 4, `passes0=${passes0.length}`);
  for (const p of passes0) {
    assert.ok(p.maxElevDeg >= 0 && p.maxElevDeg <= 90);
    assert.ok(p.capacityMB > 0 && p.durationMin <= 8.01);
  }
});

test('power and battery budgets close with large margin on nominal, derated, and stress cases', () => {
  const power = simulateDayPowerAndBattery(0, DEFAULT_MISSION_PARAMS);
  assert.ok(Math.abs(power.usedWh - 52.02) < 1.0, `used=${power.usedWh}`);
  assert.ok(power.generatedWh > 200 && power.generatedWh < 220, `gen=${power.generatedWh}`);
  assert.ok(power.nominalMaxDischargeWh < 3.0, `nomDoD=${power.nominalMaxDischargeWh}`);
  assert.ok(power.deratedMaxDischargeWh < 4.0, `derDoD=${power.deratedMaxDischargeWh}`);
  assert.ok(power.stressMaxDischargeWh < 8.0, `stressDoD=${power.stressMaxDischargeWh}`);
});

test('data buffer empties within 24h for both 0 deg brief and 10 deg practical mask', () => {
  const buf0 = simulateDayDataBuffer(0, { ...DEFAULT_MISSION_PARAMS, groundMaskDeg: 0 });
  assert.equal(buf0.producedMB, 100);
  assert.equal(buf0.capacityMB, 360);
  assert.ok(buf0.timeToEmptyHours !== null && buf0.timeToEmptyHours < 24);

  const buf10 = simulateDayDataBuffer(0, { ...DEFAULT_MISSION_PARAMS, groundMaskDeg: 10 });
  assert.equal(buf10.capacityMB, 181);
  assert.ok(buf10.timeToEmptyHours !== null && buf10.timeToEmptyHours < 24);
});

test('camera sharpness and S-band link budget match Section 6.7', () => {
  const cam = computeCameraMetrics(150, 5.5, 25);
  assert.ok(Math.abs(cam.gsdMeters - 18.33) < 0.1);
  assert.ok(Math.abs(cam.frameWidthKm - 75.1) < 0.5);
  assert.ok(Math.abs(cam.smallestScarHa - 0.3) < 0.05);
  assert.ok(Math.abs(cam.maxExposureMs - 1.3) < 0.05);

  const link = computeLinkBudget(2.0, 30);
  assert.ok(Math.abs(link.at90Deg.fsplDb - 153.3) < 0.5);
  assert.ok(Math.abs(link.at10Deg.fsplDb - 163.9) < 0.5);
  assert.ok(link.at10Deg.marginDb > 0, 'link closes at 10 deg elevation');
});

test('synthetic burn-scar detection responds properly to zero-change, baseline, heavy haze, and mitigation', () => {
  const scene = generateSyntheticScene(4242);
  assert.ok(scene.fields.length > 150, `fields=${scene.fields.length}`);

  const baseline = evaluateBurnDetection(scene, DEFAULT_DETECTION_PARAMS);
  assert.ok(baseline.recallPct >= 65 && baseline.recallPct <= 95, `recall=${baseline.recallPct}`);
  assert.ok(baseline.precisionPct >= 80, `precision=${baseline.precisionPct}`);
  assert.equal(baseline.villageReport.length, 4);

  const mitigated = evaluateBurnDetection(scene, {
    ...DEFAULT_DETECTION_PARAMS,
    mitigationMode: 'second_look_or_thermal',
  });
  assert.ok(mitigated.precisionPct >= baseline.precisionPct, `mitigated precision ${mitigated.precisionPct} >= ${baseline.precisionPct}`);
  assert.ok(mitigated.falsePositives <= baseline.falsePositives);

  const heavyHaze = evaluateBurnDetection(scene, {
    ...DEFAULT_DETECTION_PARAMS,
    hazeDiff: 2.0,
  });
  assert.ok(
    heavyHaze.recallPct < baseline.recallPct - 20,
    `haze collapse ${heavyHaze.recallPct} vs ${baseline.recallPct}`
  );

  const sweep = computeThresholdSweep(scene, 0.02, 0.5);
  assert.ok(sweep.length >= 6);
  assert.ok(sweep[0].recallPct >= sweep[sweep.length - 1].recallPct);

  const sens = computeNoiseAndHazeSensitivity(scene, 0.05, 0.02, 0.5);
  assert.equal(sens.noisePoints.length, 6);
  assert.equal(sens.hazePoints.length, 5);
  assert.ok(sens.hazePoints[0].recallPct > sens.hazePoints[sens.hazePoints.length - 1].recallPct);

  const csv = formatVillageReportCsv(baseline, DEFAULT_DETECTION_PARAMS, 'Sangrur District, Punjab');
  assert.ok(csv.includes('Bhawanigarh') && csv.includes('Detected_Burned_Ha'));
});

test('requirements evaluator flags R6 failure in stress case', () => {
  const stressParams = {
    ...DEFAULT_MISSION_PARAMS,
    maxTiltDeg: 10,
    framesPerDay: 36,
    solarFactor: 0.5,
    groundMaskDeg: 10 as const,
  };
  const cov = computeCoverage(stressParams.maxTiltDeg, stressParams.numSatellites, stressParams.targetDistrictId);
  const pwr = simulateDayPowerAndBattery(0, stressParams);
  const cam = computeCameraMetrics(stressParams.focalLengthMm, stressParams.pixelPitchUm, stressParams.maxTiltDeg);
  const buf = simulateDayDataBuffer(0, stressParams);
  const { rows } = evaluateRequirementsAndAdvice(stressParams, cov, pwr, cam, buf);
  const r6 = rows.find((r) => r.id === 'R6');
  assert.ok(r6 && !r6.met, 'R6 should fail when 360 MB produced vs 181 MB 10-deg capacity');
});
