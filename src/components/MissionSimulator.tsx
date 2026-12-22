import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Pause, SkipForward, RotateCcw, Sun, Moon } from 'lucide-react';
import {
  DAY_SEC,
  DEFAULT_MISSION_PARAMS,
  GROUND_MASK_CAPACITY_MB,
  MissionParams,
  SCENARIO_PRESETS,
  SEASON_DAYS,
  TARGET_DISTRICTS,
  TargetDistrictId,
  getTargetDistrict,
} from '../simulation/constants';
import {
  computeCoverage,
  computeDetailedPassesForDay,
  computeEclipseSeason,
  formatIstClock,
  getDayCoverageMatrix,
  getOrbitMechanics,
  isInEclipse,
} from '../simulation/orbital';
import {
  computeCameraMetrics,
  computeLinkBudget,
  evaluateRequirementsAndAdvice,
  simulateDayDataBuffer,
  simulateDayPowerAndBattery,
} from '../simulation/budgets';
import {
  BatteryProfileCanvas,
  CameraTradeoffCanvas,
  ConstellationRevisitCanvas,
  DataBufferCanvas,
  EclipseSeasonCanvas,
  EnergyBreakdownCanvas,
  GroundTracksCanvas,
  ImagingGeometryCanvas,
  LinkBudgetCanvas,
  LiveOrbitCanvas,
  SeasonLooksCanvas,
} from './CanvasCharts';
import { MISSION_MEDIA } from '../assets/media';
import { SafeImage } from './SafeImage';
import { Orbit3DSimulator } from './Orbit3DSimulator';

interface MissionSimulatorProps {
  params: MissionParams;
  onChangeParams: (next: MissionParams) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  detectionSummary: { recallPct: number; precisionPct: number };
}

export const MissionSimulator: React.FC<MissionSimulatorProps> = ({
  params,
  onChangeParams,
  isDark,
  onToggleTheme,
  detectionSummary,
}) => {
  const orbit = useMemo(() => getOrbitMechanics(500), []);
  const activeDistrict = useMemo(
    () => getTargetDistrict(params.targetDistrictId),
    [params.targetDistrictId]
  );
  const coverage = useMemo(
    () => computeCoverage(params.maxTiltDeg, params.numSatellites, params.targetDistrictId),
    [params.maxTiltDeg, params.numSatellites, params.targetDistrictId]
  );

  // Start on the day of first district look
  const [selectedDay, setSelectedDay] = useState<number>(() => {
    const first = computeCoverage(25, 1, params.targetDistrictId).events[0];
    return first !== undefined ? Math.floor(first / DAY_SEC) : 0;
  });

  const [timeOfDaySec, setTimeOfDaySec] = useState<number>(() => {
    const first = computeCoverage(25, 1, params.targetDistrictId).events[0];
    return first !== undefined ? Math.max(0, (first % DAY_SEC) - 600) : 19000;
  });

  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<300 | 600 | 1800>(600);
  const [playbackView, setPlaybackView] = useState<'2d' | '3d'>('2d');
  const lastFrameRef = useRef<number>(0);

  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    const step = (ts: number) => {
      if (lastFrameRef.current > 0) {
        const dtSec = (ts - lastFrameRef.current) / 1000;
        setTimeOfDaySec((prev) => (prev + dtSec * playbackSpeed) % DAY_SEC);
      }
      lastFrameRef.current = ts;
      rafId = requestAnimationFrame(step);
    };
    lastFrameRef.current = 0;
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, playbackSpeed]);

  const power = useMemo(
    () => simulateDayPowerAndBattery(selectedDay, params),
    [selectedDay, params]
  );
  const buffer = useMemo(
    () => simulateDayDataBuffer(selectedDay, params),
    [selectedDay, params]
  );
  const dayPasses = useMemo(
    () => computeDetailedPassesForDay(selectedDay, params.numSatellites, params.groundMaskDeg),
    [selectedDay, params.numSatellites, params.groundMaskDeg]
  );
  const camera = useMemo(
    () => computeCameraMetrics(params.focalLengthMm, params.pixelPitchUm, params.maxTiltDeg),
    [params.focalLengthMm, params.pixelPitchUm, params.maxTiltDeg]
  );
  const link = useMemo(
    () => computeLinkBudget(params.sbandPowerW, params.groundGainDbi),
    [params.sbandPowerW, params.groundGainDbi]
  );
  const eclipseSeason = useMemo(() => computeEclipseSeason(), []);
  const revisitMatrix = useMemo(
    () => getDayCoverageMatrix(params.targetDistrictId),
    [params.targetDistrictId]
  );

  const { rows: reqRows, advice } = useMemo(
    () =>
      evaluateRequirementsAndAdvice(
        params,
        coverage,
        power,
        camera,
        buffer,
        detectionSummary.recallPct,
        detectionSummary.precisionPct
      ),
    [params, coverage, power, camera, buffer, detectionSummary]
  );

  const jumpToNextLook = () => {
    const cur = selectedDay * DAY_SEC + timeOfDaySec;
    const next = coverage.events.find((t) => t > cur + 60) ?? coverage.events[0];
    if (next === undefined) return;
    setSelectedDay(Math.min(SEASON_DAYS - 1, Math.floor(next / DAY_SEC)));
    setTimeOfDaySec(Math.max(0, (next % DAY_SEC) - 180));
  };

  // Live instant telemetry at current scrubber time
  const curAbsTime = selectedDay * DAY_SEC + timeOfDaySec;
  const curIdx = Math.min(power.nominalSoc.length - 1, Math.floor(timeOfDaySec / 10));
  const curSunlit = !isInEclipse(curAbsTime, 0);
  const curInPass = power.passes.some(([a, b]) => curAbsTime >= a && curAbsTime <= b);
  const curImaging = power.imagingEvents.some(
    (ev) => Math.abs(curAbsTime - ev) < (params.framesPerDay * 30) / Math.max(1, power.imagingEvents.length)
  );
  const curBatteryWh = power.nominalSoc[curIdx] ?? 40;
  const curBufferMB = buffer.activeBufferMB[curIdx] ?? 0;

  const updateField = <K extends keyof MissionParams>(key: K, val: MissionParams[K]) => {
    onChangeParams({ ...params, [key]: val });
  };

  const reqMetCount = reqRows.filter((r) => r.met).length;

  const activePresetId = SCENARIO_PRESETS.find((preset) =>
    (Object.keys(preset.params) as Array<keyof MissionParams>).every(
      (key) => params[key] === preset.params[key]
    )
  )?.id;

  return (
    <div className="grid gap-6 lg:grid-cols-[320px_1fr] lg:items-start">
      {/* Left Parameter Control Rail */}
      <aside className="rounded-lg border border-slate-200 bg-white p-5 space-y-5 lg:sticky lg:top-20 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Mission Parameters
          </h2>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span>{isDark ? 'Light' : 'Dark'}</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeParams(DEFAULT_MISSION_PARAMS)}
              aria-label="Reset baseline parameters"
              className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Scenario Presets */}
        <div>
          <div className="flex items-baseline justify-between text-xs">
            <span className="font-medium text-slate-500 dark:text-slate-400">Scenario Presets</span>
            <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500">
              {activePresetId ? activePresetId : 'custom'}
            </span>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            {SCENARIO_PRESETS.map((preset) => {
              const isActive = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  title={preset.summary}
                  aria-pressed={isActive}
                  onClick={() => onChangeParams({ ...params, ...preset.params })}
                  className={`rounded border px-2.5 py-2 text-center text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'border-blue-700 bg-blue-700 text-white dark:border-sky-500 dark:bg-sky-600'
                      : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-blue-600 hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-400 dark:hover:bg-sky-950/50'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Orbit & Constellation Controls */}
        <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Constellation &amp; Operations
          </div>

          <div>
            <label htmlFor="ctl-district" className="block text-xs text-slate-600 dark:text-slate-400">
              Target district (Section 3.5 portability)
            </label>
            <select
              id="ctl-district"
              data-testid="district-select"
              value={params.targetDistrictId}
              onChange={(e) => updateField('targetDistrictId', e.target.value as TargetDistrictId)}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {TARGET_DISTRICTS.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.lat.toFixed(2)}° N, {d.lon.toFixed(2)}° E)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="ctl-tilt" className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
              <span>Max off-nadir tilt (η)</span>
              <b className="font-mono text-slate-900 dark:text-white">±{params.maxTiltDeg}°</b>
            </label>
            <input
              id="ctl-tilt"
              type="range"
              min={0}
              max={40}
              step={1}
              value={params.maxTiltDeg}
              onChange={(e) => updateField('maxTiltDeg', Number(e.target.value))}
              className="mt-1 w-full"
            />
          </div>

          <div>
            <label htmlFor="ctl-sats" className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
              <span>Satellites in plane (N)</span>
              <b className="font-mono text-slate-900 dark:text-white">{params.numSatellites}</b>
            </label>
            <input
              id="ctl-sats"
              type="range"
              min={1}
              max={6}
              step={1}
              value={params.numSatellites}
              onChange={(e) => updateField('numSatellites', Number(e.target.value))}
              className="mt-1 w-full"
            />
          </div>

          <div>
            <label htmlFor="ctl-frames" className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
              <span>Frames per imaging day</span>
              <b className="font-mono text-slate-900 dark:text-white">{params.framesPerDay} ({params.framesPerDay * 10} MB)</b>
            </label>
            <input
              id="ctl-frames"
              type="range"
              min={1}
              max={36}
              step={1}
              value={params.framesPerDay}
              onChange={(e) => updateField('framesPerDay', Number(e.target.value))}
              className="mt-1 w-full"
            />
          </div>

          <div>
            <label htmlFor="ctl-solar" className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
              <span>Solar output factor</span>
              <b className="font-mono text-slate-900 dark:text-white">{params.solarFactor.toFixed(2)}×</b>
            </label>
            <input
              id="ctl-solar"
              type="range"
              min={0.5}
              max={1.0}
              step={0.05}
              value={params.solarFactor}
              onChange={(e) => updateField('solarFactor', Number(e.target.value))}
              className="mt-1 w-full"
            />
          </div>

          <div>
            <label htmlFor="ctl-cloud" className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
              <span>Cloud/smoke-free probability</span>
              <b className="font-mono text-slate-900 dark:text-white">{params.cloudFreePct}%</b>
            </label>
            <input
              id="ctl-cloud"
              type="range"
              min={10}
              max={100}
              step={5}
              value={params.cloudFreePct}
              onChange={(e) => updateField('cloudFreePct', Number(e.target.value))}
              className="mt-1 w-full"
            />
          </div>

          <div>
            <label htmlFor="ctl-mask" className="block text-xs text-slate-600 dark:text-slate-400">
              Ground station elevation mask
            </label>
            <select
              id="ctl-mask"
              value={params.groundMaskDeg}
              onChange={(e) => updateField('groundMaskDeg', Number(e.target.value) as 0 | 5 | 10)}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {([0, 5, 10] as const).map((m) => (
                <option key={m} value={m}>
                  {GROUND_MASK_CAPACITY_MB[m].label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Camera & RF Controls */}
        <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Payload Optics &amp; S-Band Link
          </div>

          <div>
            <label htmlFor="ctl-fl" className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
              <span>Focal length</span>
              <b className="font-mono text-slate-900 dark:text-white">{params.focalLengthMm} mm</b>
            </label>
            <input
              id="ctl-fl"
              type="range"
              min={50}
              max={300}
              step={10}
              value={params.focalLengthMm}
              onChange={(e) => updateField('focalLengthMm', Number(e.target.value))}
              className="mt-1 w-full"
            />
          </div>

          <div>
            <label htmlFor="ctl-px" className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
              <span>Pixel pitch</span>
              <b className="font-mono text-slate-900 dark:text-white">{params.pixelPitchUm.toFixed(1)} µm</b>
            </label>
            <input
              id="ctl-px"
              type="range"
              min={3}
              max={10}
              step={0.5}
              value={params.pixelPitchUm}
              onChange={(e) => updateField('pixelPitchUm', Number(e.target.value))}
              className="mt-1 w-full"
            />
          </div>

          <div>
            <label htmlFor="ctl-rf" className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
              <span>Satellite S-band RF power</span>
              <b className="font-mono text-slate-900 dark:text-white">{params.sbandPowerW.toFixed(1)} W</b>
            </label>
            <input
              id="ctl-rf"
              type="range"
              min={0.5}
              max={5.0}
              step={0.5}
              value={params.sbandPowerW}
              onChange={(e) => updateField('sbandPowerW', Number(e.target.value))}
              className="mt-1 w-full"
            />
          </div>

          <div>
            <label htmlFor="ctl-gain" className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
              <span>Ground antenna gain</span>
              <b className="font-mono text-slate-900 dark:text-white">{params.groundGainDbi} dBi</b>
            </label>
            <input
              id="ctl-gain"
              type="range"
              min={20}
              max={38}
              step={1}
              value={params.groundGainDbi}
              onChange={(e) => updateField('groundGainDbi', Number(e.target.value))}
              className="mt-1 w-full"
            />
          </div>
        </div>
      </aside>

      {/* Main Visualization Stage */}
      <div className="space-y-6">
        {/* Live Mission Readiness Ribbon */}
        <section
          aria-label="Live mission readiness summary"
          className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="grid grid-cols-2 divide-y divide-slate-200 sm:grid-cols-3 lg:grid-cols-6 lg:divide-y-0 lg:divide-x dark:divide-slate-800">
            <div className="px-4 py-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Target District</div>
              <div className="mt-0.5 truncate text-sm font-semibold text-slate-900 dark:text-white">
                {activeDistrict.shortName}
              </div>
            </div>
            <div className="px-4 py-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Mean Revisit</div>
              <div
                className={`mt-0.5 font-mono text-sm font-semibold ${
                  coverage.meanGapDays !== null && coverage.meanGapDays <= 5
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {coverage.meanGapDays === null ? 'n/a' : `${coverage.meanGapDays.toFixed(1)} d`}
              </div>
            </div>
            <div className="px-4 py-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Power Margin</div>
              <div
                className={`mt-0.5 font-mono text-sm font-semibold ${
                  power.generatedWh >= power.usedWithMarginWh
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-red-700 dark:text-red-400'
                }`}
              >
                {(power.generatedWh / Math.max(0.1, power.usedWithMarginWh)).toFixed(2)}×
              </div>
            </div>
            <div className="px-4 py-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">S-Band Load</div>
              <div
                className={`mt-0.5 font-mono text-sm font-semibold ${
                  buffer.utilizationPct <= 100
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-red-700 dark:text-red-400'
                }`}
              >
                {buffer.utilizationPct.toFixed(0)}%
              </div>
            </div>
            <div className="px-4 py-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Camera GSD</div>
              <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900 dark:text-white">
                {camera.gsdMeters.toFixed(1)} m
              </div>
            </div>
            <div className="px-4 py-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Requirements</div>
              <div
                className={`mt-0.5 font-mono text-sm font-semibold ${
                  reqMetCount === reqRows.length
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {reqMetCount} / {reqRows.length} Met
              </div>
            </div>
          </div>
        </section>

        {/* Design Assistant Diagnostics */}
        <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Design Assistant &amp; Orbital Summary
            </h2>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              500 km SSO · 97.4° · J2 {orbit.j2PrecessionDegDay.toFixed(3)}°/day
            </span>
          </div>

          <ul className="mt-3 space-y-1.5" data-testid="design-advice-list">
            {advice.map((item, idx) => (
              <li
                key={idx}
                className={`text-sm ${
                  item.severity === 'fail'
                    ? 'text-red-700 dark:text-red-400'
                    : item.severity === 'warn'
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                <span className="font-mono mr-2">
                  {item.severity === 'ok' ? '● Nominal:' : item.severity === 'warn' ? '▲ Bottleneck:' : '✖ Limit:'}
                </span>
                <span className="text-slate-700 dark:text-slate-300">{item.text}</span>
              </li>
            ))}
          </ul>

          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3 lg:grid-cols-6 dark:border-slate-800">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Orbital Speed</div>
              <div className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                {orbit.speedKmS.toFixed(2)} km/s
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Period</div>
              <div className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                {orbit.periodMin.toFixed(1)} min
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Orbits / Day</div>
              <div className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                {orbit.orbitsPerDay.toFixed(2)}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Max Eclipse (β=0)</div>
              <div className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                {orbit.maxEclipseMin.toFixed(1)} min
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Ground Speed</div>
              <div className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                {(orbit.groundSpeedMS / 1000).toFixed(2)} km/s
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Camera GSD</div>
              <div className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                {camera.gsdMeters.toFixed(1)} m
              </div>
            </div>
          </div>
        </section>

        {/* Live 24h Day Playback */}
        <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Live 24-Hour Orbital Playback (Day {selectedDay} from 15 Oct 2026)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Night terminator shaded; circle marks ±{params.maxTiltDeg}° off-nadir reach over {activeDistrict.shortName}. Runs at {playbackSpeed}× real time.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-md border border-slate-300 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800" role="group" aria-label="Orbital view mode">
                {(['2d', '3d'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setPlaybackView(mode)}
                    aria-pressed={playbackView === mode}
                    className={`rounded px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      playbackView === mode
                        ? 'bg-blue-700 text-white dark:bg-sky-600'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    {mode === '2d' ? '2D Map' : '3D Globe'}
                  </button>
                ))}
              </div>
              <div className="inline-flex rounded-md border border-slate-300 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800" role="group" aria-label="Playback speed">
                {([300, 600, 1800] as const).map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => setPlaybackSpeed(spd)}
                    className={`rounded px-2 py-1 text-[11px] font-mono font-medium transition-colors whitespace-nowrap shrink-0 ${
                      playbackSpeed === spd
                        ? 'bg-slate-900 text-white dark:bg-sky-600'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    {spd}×
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0 dark:bg-sky-600 dark:hover:bg-sky-500"
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>
              <button
                type="button"
                onClick={jumpToNextLook}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <SkipForward className="h-3.5 w-3.5" />
                <span>Next look</span>
              </button>
            </div>
          </div>

          <div className="mt-3">
            {playbackView === '2d' ? (
              <LiveOrbitCanvas
                day={selectedDay}
                timeOfDaySec={timeOfDaySec}
                maxTiltDeg={params.maxTiltDeg}
                numSatellites={params.numSatellites}
                districtId={params.targetDistrictId}
                isDark={isDark}
              />
            ) : (
              <Orbit3DSimulator
                params={params}
                day={selectedDay}
                timeOfDaySec={timeOfDaySec}
                onChangeTimeOfDaySec={setTimeOfDaySec}
                isPlaying={isPlaying}
                onTogglePlaying={() => setIsPlaying((p) => !p)}
                compact
                isDark={isDark}
              />
            )}
          </div>

          <div className="mt-3 flex items-center gap-3">
            <label htmlFor="ctl-time" className="text-xs font-mono text-slate-500 whitespace-nowrap dark:text-slate-400">
              {formatIstClock(curAbsTime)}
            </label>
            <input
              id="ctl-time"
              type="range"
              min={0}
              max={86399}
              step={30}
              value={Math.floor(timeOfDaySec)}
              onChange={(e) => setTimeOfDaySec(Number(e.target.value))}
              className="flex-1"
            />
          </div>

          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded bg-slate-50 p-2.5 dark:bg-slate-950/60">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Time (IST)</div>
              <div className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                {formatIstClock(curAbsTime)}
              </div>
            </div>
            <div className="rounded bg-slate-50 p-2.5 dark:bg-slate-950/60">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Illumination</div>
              <div className={`font-mono text-sm font-semibold ${curSunlit ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-300'}`}>
                {curSunlit ? 'Sunlight' : 'Eclipse'}
              </div>
            </div>
            <div className="rounded bg-slate-50 p-2.5 dark:bg-slate-950/60">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Ground Link</div>
              <div className={`font-mono text-sm font-semibold ${curInPass ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-300'}`}>
                {curInPass ? 'In Pass' : 'No Contact'}
              </div>
            </div>
            <div className="rounded bg-slate-50 p-2.5 dark:bg-slate-950/60">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Camera</div>
              <div className={`font-mono text-sm font-semibold ${curImaging ? 'text-blue-700 dark:text-sky-400' : 'text-slate-600 dark:text-slate-300'}`}>
                {curImaging ? 'Imaging' : 'Standby'}
              </div>
            </div>
            <div className="rounded bg-slate-50 p-2.5 dark:bg-slate-950/60">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Battery SoC</div>
              <div className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                {curBatteryWh.toFixed(2)} Wh
              </div>
            </div>
            <div className="rounded bg-slate-50 p-2.5 dark:bg-slate-950/60">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Onboard Buffer</div>
              <div className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                {curBufferMB.toFixed(0)} MB
              </div>
            </div>
          </div>
        </section>

        {/* Coverage & Revisit Section */}
        <div className="grid gap-6 xl:grid-cols-2">
          <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                North India Descending Tracks (Day {selectedDay})
              </h2>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                Red = {activeDistrict.shortName} in ±{params.maxTiltDeg}° reach
              </span>
            </div>
            <div className="mt-3">
              <GroundTracksCanvas
                day={selectedDay}
                maxTiltDeg={params.maxTiltDeg}
                numSatellites={params.numSatellites}
                districtId={params.targetDistrictId}
                isDark={isDark}
              />
            </div>
            <div className="mt-3 flex items-center gap-3">
              <label htmlFor="ctl-day" className="text-xs text-slate-600 whitespace-nowrap dark:text-slate-400">
                Day of season: <b className="font-mono text-slate-900 dark:text-white">{selectedDay}</b> / 46
              </label>
              <input
                id="ctl-day"
                type="range"
                min={0}
                max={46}
                step={1}
                value={selectedDay}
                onChange={(e) => setSelectedDay(Number(e.target.value))}
                className="flex-1"
              />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded bg-slate-50 p-2.5 dark:bg-slate-950/60">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Looks (47 d)</div>
                <div className="font-mono text-base font-semibold text-slate-900 dark:text-white" data-testid="coverage-looks">
                  {coverage.count}
                </div>
              </div>
              <div className="rounded bg-slate-50 p-2.5 dark:bg-slate-950/60">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Mean Gap</div>
                <div className="font-mono text-base font-semibold text-slate-900 dark:text-white" data-testid="coverage-mean-gap">
                  {coverage.meanGapDays === null ? 'n/a' : `${coverage.meanGapDays.toFixed(1)} d`}
                </div>
              </div>
              <div className="rounded bg-slate-50 p-2.5 dark:bg-slate-950/60">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Longest Gap</div>
                <div className="font-mono text-base font-semibold text-slate-900 dark:text-white">
                  {coverage.maxGapDays === null ? 'n/a' : `${coverage.maxGapDays.toFixed(1)} d`}
                </div>
              </div>
              <div className="rounded bg-slate-50 p-2.5 dark:bg-slate-950/60">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Cloud-Free Gap</div>
                <div className="font-mono text-base font-semibold text-slate-900 dark:text-white">
                  {coverage.meanGapDays === null
                    ? 'n/a'
                    : `${((coverage.meanGapDays * 100) / params.cloudFreePct).toFixed(1)} d`}
                </div>
              </div>
            </div>

            <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Off-Nadir Imaging Geometry &amp; Access Corridor
                </h3>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">Figure 6.1</span>
              </div>
              <ImagingGeometryCanvas
                maxTiltDeg={params.maxTiltDeg}
                frameWidthKm={camera.frameWidthKm}
                corridorSphericalKm={camera.corridorSphericalKm}
                isDark={isDark}
              />
            </div>
          </section>

          {/* Revisit Matrix Table 8.2 + 47-Day Histogram + Figure 8.3 */}
          <section className="rounded-lg border border-slate-200 bg-white p-5 flex flex-col justify-between dark:border-slate-800 dark:bg-slate-900">
            <div>
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  47-Day Season Looks &amp; Constellation Revisit
                </h2>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">Fig 8.3 · Table 8.2</span>
              </div>
              <div className="mt-3">
                <SeasonLooksCanvas coverage={coverage} selectedDay={selectedDay} isDark={isDark} />
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                  {coverage.daysWithLook} of 47 days (15 Oct – 30 Nov 2026) have a {activeDistrict.shortName} look with sun ≥ 30°.
                </p>
              </div>
              <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
                <ConstellationRevisitCanvas
                  matrix={revisitMatrix}
                  activeTilt={params.maxTiltDeg}
                  activeSats={params.numSatellites}
                  isDark={isDark}
                />
              </div>
            </div>

            <div className="mt-4 overflow-x-auto border-t border-slate-100 pt-3 dark:border-slate-800">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="py-1.5 pr-2 font-medium">Slew Limit</th>
                    <th className="py-1.5 pr-2 font-medium">1 Sat</th>
                    <th className="py-1.5 pr-2 font-medium">2 Sats</th>
                    <th className="py-1.5 pr-2 font-medium">3 Sats</th>
                    <th className="py-1.5 font-medium">6 Sats</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono dark:divide-slate-800/70">
                  {revisitMatrix.map((row) => (
                    <tr key={row.tilt}>
                      <td className="py-2 pr-2 font-semibold text-slate-900 dark:text-slate-100">±{row.tilt}°</td>
                      {row.cols.map((col) => {
                        const isCur = params.maxTiltDeg === row.tilt && params.numSatellites === col.sats;
                        return (
                          <td
                            key={col.sats}
                            className={`py-2 pr-2 ${
                              isCur ? 'text-blue-700 font-semibold dark:text-sky-400' : 'text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {col.looks} · {col.meanDays.toFixed(1)}d
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* Power, Battery & Data Buffer */}
        <div className="grid gap-6 xl:grid-cols-2">
          <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                24h Battery Energy (Nominal, Derated &amp; Stress)
              </h2>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">Figure 8.5 · Table 8.4</span>
            </div>
            <div className="mt-3">
              <BatteryProfileCanvas power={power} isDark={isDark} />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded bg-slate-50 p-2.5 dark:bg-slate-950/60">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Used / Day</div>
                <div className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                  {power.usedWh.toFixed(2)} Wh
                </div>
              </div>
              <div className="rounded bg-slate-50 p-2.5 dark:bg-slate-950/60">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">With 20% Margin</div>
                <div className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                  {power.usedWithMarginWh.toFixed(2)} Wh
                </div>
              </div>
              <div className="rounded bg-slate-50 p-2.5 dark:bg-slate-950/60">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Generated</div>
                <div className="font-mono text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                  {power.generatedWh.toFixed(1)} Wh
                </div>
              </div>
              <div className="rounded bg-slate-50 p-2.5 dark:bg-slate-950/60">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Stress Max Drop</div>
                <div className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                  {power.stressMaxDischargeWh.toFixed(2)} Wh
                </div>
              </div>
            </div>
            <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Daily Energy Breakdown (Used vs Margin vs Generated)
                </h3>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">Figure 8.4</span>
              </div>
              <EnergyBreakdownCanvas power={power} isDark={isDark} />
            </div>
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Onboard Payload Buffer &amp; Downlink Window
              </h2>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">Figure 8.6 · Table 8.6</span>
            </div>
            <div className="mt-3">
              <DataBufferCanvas buffer={buffer} isDark={isDark} />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded bg-slate-50 p-2.5 dark:bg-slate-950/60">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Produced / Day</div>
                <div className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                  {buffer.producedMB} MB
                </div>
              </div>
              <div className="rounded bg-slate-50 p-2.5 dark:bg-slate-950/60">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Link Capacity</div>
                <div className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                  {buffer.capacityMB} MB
                </div>
              </div>
              <div className="rounded bg-slate-50 p-2.5 dark:bg-slate-950/60">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Utilization</div>
                <div className={`font-mono text-sm font-semibold ${buffer.utilizationPct <= 100 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}>
                  {buffer.utilizationPct.toFixed(0)}%
                </div>
              </div>
              <div className="rounded bg-slate-50 p-2.5 dark:bg-slate-950/60">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Empty Latency</div>
                <div className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                  {buffer.timeToEmptyHours !== null ? `${buffer.timeToEmptyHours.toFixed(1)} h` : '> 24 h'}
                </div>
              </div>
            </div>

            <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Ground-Station Pass Schedule (Day {selectedDay} · {params.groundMaskDeg}° Mask)
                </h3>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  {dayPasses.length} passes · SRM NCR
                </span>
              </div>
              <div className="max-h-44 overflow-y-auto overflow-x-auto">
                <table className="w-full text-left text-[11px]" data-testid="pass-schedule-table">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <th className="py-1 pr-2 font-medium">Sat</th>
                      <th className="py-1 pr-2 font-medium">Window (IST)</th>
                      <th className="py-1 pr-2 font-medium">Dur</th>
                      <th className="py-1 pr-2 font-medium">Max El</th>
                      <th className="py-1 pr-2 font-medium">Arc</th>
                      <th className="py-1 font-medium text-right">Cap</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono dark:divide-slate-800/70">
                    {dayPasses.map((p, idx) => (
                      <tr key={`${p.satIndex}-${idx}`}>
                        <td className="py-1.5 pr-2 font-semibold text-slate-900 dark:text-slate-100">S{p.satIndex}</td>
                        <td className="py-1.5 pr-2 text-slate-700 dark:text-slate-300">
                          {p.startIst.replace(' IST', '')}–{p.endIst.replace(' IST', '')}
                        </td>
                        <td className="py-1.5 pr-2 text-slate-600 dark:text-slate-300">{p.durationMin.toFixed(1)}m</td>
                        <td className="py-1.5 pr-2 text-slate-600 dark:text-slate-300">{p.maxElevDeg.toFixed(0)}°</td>
                        <td className={`py-1.5 pr-2 ${p.sunlit ? 'text-amber-700 dark:text-amber-400' : 'text-slate-500 dark:text-slate-400'}`}>
                          {p.sunlit ? 'Sunlit' : 'Eclipse'}
                        </td>
                        <td className="py-1.5 text-right font-semibold text-slate-900 dark:text-slate-100">
                          {p.capacityMB.toFixed(0)} MB
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </div>

        {/* Camera Trade-off, S-Band Link & Seasonal Eclipse */}
        <div className="grid gap-6 lg:grid-cols-3">
          <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-3">
              <SafeImage
                src={MISSION_MEDIA.opticsLab.src}
                alt={MISSION_MEDIA.opticsLab.alt}
                className="h-10 w-14 shrink-0 rounded"
                fallbackLabel="Camera"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                    Camera Trade-Off
                  </h2>
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400">Fig 8.10</span>
                </div>
                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  GSD vs Focal · 5.5 µm pixels
                </p>
              </div>
            </div>
            <div className="mt-3">
              <CameraTradeoffCanvas
                focalLengthMm={params.focalLengthMm}
                pixelPitchUm={params.pixelPitchUm}
                isDark={isDark}
              />
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Frame Swath</dt>
                <dd className="font-mono font-semibold text-slate-900 dark:text-white">
                  {camera.frameWidthKm.toFixed(0)} × {camera.frameHeightKm.toFixed(0)} km
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Smallest Scar (3×3)</dt>
                <dd className="font-mono font-semibold text-slate-900 dark:text-white">
                  {camera.smallestScarHa.toFixed(2)} ha ({camera.pixelsPerHectare.toFixed(0)} px/ha)
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Max Exposure (&lt;0.5 px)</dt>
                <dd className="font-mono font-semibold text-slate-900 dark:text-white">
                  {camera.maxExposureMs.toFixed(2)} ms
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Corridor (Spherical)</dt>
                <dd className="font-mono font-semibold text-slate-900 dark:text-white">
                  {camera.corridorSphericalKm.toFixed(0)} km
                </dd>
              </div>
            </dl>
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-3">
              <SafeImage
                src={MISSION_MEDIA.groundStation.src}
                alt={MISSION_MEDIA.groundStation.alt}
                className="h-10 w-14 shrink-0 rounded"
                fallbackLabel="Ground Station"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                    S-Band Link Margin
                  </h2>
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400">2 Mbit/s</span>
                </div>
                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  2.2 GHz · SRM Delhi-NCR
                </p>
              </div>
            </div>
            <div className="mt-3">
              <LinkBudgetCanvas link={link} isDark={isDark} />
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Slant Range (10°)</dt>
                <dd className="font-mono font-semibold text-slate-900 dark:text-white">
                  {link.at10Deg.slantRangeKm.toFixed(0)} km
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">FSPL (10° / 90°)</dt>
                <dd className="font-mono font-semibold text-slate-900 dark:text-white">
                  {link.at10Deg.fsplDb.toFixed(1)} / {link.at90Deg.fsplDb.toFixed(1)} dB
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Margin at 10° Mask</dt>
                <dd className={`font-mono font-semibold ${link.at10Deg.marginDb >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}>
                  {link.at10Deg.marginDb.toFixed(1)} dB
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Margin at 0° Horizon</dt>
                <dd className={`font-mono font-semibold ${link.at0Deg.marginDb >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}>
                  {link.at0Deg.marginDb.toFixed(1)} dB
                </dd>
              </div>
            </dl>
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Seasonal Eclipse &amp; β Angle
              </h2>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">Fig 8.1</span>
            </div>
            <div className="mt-3">
              <EclipseSeasonCanvas season={eclipseSeason} isDark={isDark} />
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              In the 10:30 SSO over Oct–Nov, β stays between 23° and 24° (green curve), keeping real
              eclipse duration between 34.5 and 35.0 min — slightly below the 35.7 min β=0 worst case.
            </p>
          </section>
        </div>

        {/* Live Requirement Verification Matrix */}
        <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Live Requirements Verification Matrix (R1–R8)
            </h2>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">Table 4.2 &amp; 8.9</span>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs" data-testid="requirements-table">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2 pr-3 font-medium">ID</th>
                  <th className="py-2 pr-3 font-medium">Requirement</th>
                  <th className="py-2 pr-3 font-medium">Target</th>
                  <th className="py-2 pr-3 font-medium">Simulated Value</th>
                  <th className="py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {reqRows.map((row) => (
                  <tr key={row.id}>
                    <td className="py-2 pr-3 font-mono font-semibold text-slate-900 dark:text-slate-100">{row.id}</td>
                    <td className="py-2 pr-3 text-slate-700 dark:text-slate-300">{row.label}</td>
                    <td className="py-2 pr-3 font-mono text-slate-500 dark:text-slate-400">{row.target}</td>
                    <td className="py-2 pr-3 font-mono text-slate-900 dark:text-slate-100">{row.measured}</td>
                    <td className="py-2 font-mono font-semibold">
                      {row.met ? (
                        <span className="text-emerald-700 dark:text-emerald-400">● Met</span>
                      ) : (
                        <span className="text-red-700 dark:text-red-400">✖ Not met</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};
