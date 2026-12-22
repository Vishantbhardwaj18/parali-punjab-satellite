import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Moon, RefreshCw, RotateCcw, Sun } from 'lucide-react';
import { TargetDistrictId, getTargetDistrict } from '../simulation/constants';
import {
  DEFAULT_DETECTION_PARAMS,
  DetectionEvaluation,
  DetectionParams,
  SyntheticScene,
  computeNoiseAndHazeSensitivity,
  computeThresholdSweep,
  formatVillageReportCsv,
} from '../simulation/detection';
import { DetectionSensitivityCanvas, ThresholdSweepCanvas } from './CanvasCharts';
import { MISSION_MEDIA } from '../assets/media';
import { SafeImage } from './SafeImage';

interface BurnScarLabProps {
  scene: SyntheticScene;
  onNewScene: () => void;
  params: DetectionParams;
  onChangeParams: (next: DetectionParams) => void;
  evaluation: DetectionEvaluation;
  districtId: TargetDistrictId;
  isDark: boolean;
  onToggleTheme: () => void;
}

export const BurnScarLab: React.FC<BurnScarLabProps> = ({
  scene,
  onNewScene,
  params,
  onChangeParams,
  evaluation,
  districtId,
  isDark,
  onToggleTheme,
}) => {
  const c1Ref = useRef<HTMLCanvasElement>(null);
  const c2Ref = useRef<HTMLCanvasElement>(null);
  const c3Ref = useRef<HTMLCanvasElement>(null);
  const c4Ref = useRef<HTMLCanvasElement>(null);

  const [hoverPixel, setHoverPixel] = useState<{
    px: number;
    py: number;
    fieldId: number;
    village: string;
    category: string;
    areaHa: number;
    nir1: number;
    nir2: number;
    red1: number;
    red2: number;
    flagged: boolean;
  } | null>(null);

  const activeDistrict = useMemo(() => getTargetDistrict(districtId), [districtId]);
  const mitigationMode = params.mitigationMode ?? 'none';

  const sweep = useMemo(
    () => computeThresholdSweep(scene, params.noiseSigma, params.hazeDiff, mitigationMode),
    [scene, params.noiseSigma, params.hazeDiff, mitigationMode]
  );

  const sensitivity = useMemo(
    () =>
      computeNoiseAndHazeSensitivity(
        scene,
        params.nirThresholdTd,
        params.noiseSigma,
        params.hazeDiff,
        mitigationMode
      ),
    [scene, params.nirThresholdTd, params.noiseSigma, params.hazeDiff, mitigationMode]
  );

  const handleDownloadCsv = () => {
    const csv = formatVillageReportCsv(evaluation, params, activeDistrict.shortName);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `parali-sat-${activeDistrict.id}-village-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    const refs = [c1Ref.current, c2Ref.current, c3Ref.current, c4Ref.current];
    if (refs.some((r) => !r)) return;
    const ctxs = refs.map((r) => r!.getContext('2d')!);
    const N = evaluation.size;
    const imgs = ctxs.map((c) => c.createImageData(N, N));

    for (let i = 0; i < N * N; i++) {
      const g1 = Math.max(0, Math.min(255, Math.round(evaluation.nir1[i] * 510)));
      const g2 = Math.max(0, Math.min(255, Math.round(evaluation.nir2[i] * 510)));

      imgs[0].data.set([g1, g1, g1, 255], i * 4);
      imgs[1].data.set([g2, g2, g2, 255], i * 4);

      // Ground truth panel
      const fid = scene.pixelFieldId[i];
      if (fid < 0) {
        imgs[2].data.set([71, 85, 105, 255], i * 4); // bunds
      } else {
        const cat = scene.fields[fid].category;
        if (cat === 'burned') imgs[2].data.set([220, 38, 38, 255], i * 4);
        else if (cat === 'wet_ploughed') imgs[2].data.set([217, 119, 6, 255], i * 4);
        else if (cat === 'green_crop') imgs[2].data.set([22, 163, 74, 255], i * 4);
        else imgs[2].data.set([203, 213, 225, 255], i * 4);
      }

      // Detection output panel
      if (evaluation.flaggedPixels[i]) {
        imgs[3].data.set([220, 38, 38, 255], i * 4);
      } else {
        const bg = Math.round(g2 * 0.55);
        imgs[3].data.set([bg, bg, bg, 255], i * 4);
      }
    }

    ctxs.forEach((c, idx) => c.putImageData(imgs[idx], 0, 0));

    // Overlay true burned field outlines on detection panel
    const c4 = ctxs[3];
    c4.strokeStyle = '#22c55e';
    c4.lineWidth = 1;
    scene.fields.forEach((f) => {
      if (f.category === 'burned') {
        c4.strokeRect(f.x + 0.5, f.y + 0.5, Math.max(1, f.w - 1), Math.max(1, f.h - 1));
      }
    });
  }, [evaluation, scene]);

  const handleHover = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = Math.min(scene.size - 1, Math.max(0, Math.floor(((e.clientX - rect.left) / rect.width) * scene.size)));
    const py = Math.min(scene.size - 1, Math.max(0, Math.floor(((e.clientY - rect.top) / rect.height) * scene.size)));
    const idx = py * scene.size + px;
    const fid = scene.pixelFieldId[idx];
    const f = fid >= 0 ? scene.fields[fid] : null;
    setHoverPixel({
      px,
      py,
      fieldId: fid,
      village: f ? activeDistrict.villages[f.villageIndex] ?? f.village : 'Bund / Boundary',
      category: f ? f.category.replace('_', ' ') : 'bund',
      areaHa: f ? f.areaHa : 0,
      nir1: evaluation.nir1[idx],
      nir2: evaluation.nir2[idx],
      red1: evaluation.red1[idx],
      red2: evaluation.red2[idx],
      flagged: evaluation.flaggedPixels[idx] === 1,
    });
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[320px_1fr] lg:items-start">
      {/* Control Rail */}
      <aside className="rounded-lg border border-slate-200 bg-white p-5 space-y-5 lg:sticky lg:top-20 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Synthetic Scene Controls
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
              onClick={() => onChangeParams(DEFAULT_DETECTION_PARAMS)}
              aria-label="Reset detection parameters"
              className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-xs text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={onNewScene}
          className="w-full inline-flex items-center justify-center gap-1.5 rounded-md bg-blue-700 px-3 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap dark:bg-sky-600 dark:hover:bg-sky-500"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Generate New Scene</span>
        </button>

        <div>
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Atmosphere Presets (Haze Δh)
          </div>
          <div className="mt-1.5 grid grid-cols-3 gap-1.5">
            {[
              { label: 'Clear 0.0', val: 0.0 },
              { label: 'Autumn 0.5', val: 0.5 },
              { label: 'Haze 2.0', val: 2.0 },
            ].map((p) => {
              const active = Math.abs(params.hazeDiff - p.val) < 0.05;
              return (
                <button
                  key={p.label}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChangeParams({ ...params, hazeDiff: p.val })}
                  className={`rounded border px-2 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-blue-700 bg-blue-700 text-white dark:border-sky-500 dark:bg-sky-600'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-4 border-t border-slate-200 pt-4 dark:border-slate-800">
          <div>
            <label htmlFor="det-noise" className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
              <span>Sensor noise (σ)</span>
              <b className="font-mono text-slate-900 dark:text-white">{params.noiseSigma.toFixed(3)}</b>
            </label>
            <input
              id="det-noise"
              type="range"
              min={0}
              max={0.08}
              step={0.005}
              value={params.noiseSigma}
              onChange={(e) => onChangeParams({ ...params, noiseSigma: Number(e.target.value) })}
              className="mt-1 w-full"
            />
          </div>

          <div>
            <label htmlFor="det-haze" className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
              <span>Haze difference between dates</span>
              <b className="font-mono text-slate-900 dark:text-white">{params.hazeDiff.toFixed(1)}</b>
            </label>
            <input
              id="det-haze"
              type="range"
              min={0}
              max={2.0}
              step={0.1}
              value={params.hazeDiff}
              onChange={(e) => onChangeParams({ ...params, hazeDiff: Number(e.target.value) })}
              className="mt-1 w-full"
            />
          </div>

          <div>
            <label htmlFor="det-td" className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
              <span>NIR-drop threshold (Td)</span>
              <b className="font-mono text-slate-900 dark:text-white">{params.nirThresholdTd.toFixed(2)}</b>
            </label>
            <input
              id="det-td"
              type="range"
              min={0.02}
              max={0.2}
              step={0.01}
              value={params.nirThresholdTd}
              onChange={(e) => onChangeParams({ ...params, nirThresholdTd: Number(e.target.value) })}
              className="mt-1 w-full"
            />
          </div>

          <div className="rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                data-testid="mitigation-toggle"
                checked={mitigationMode === 'second_look_or_thermal'}
                onChange={(e) =>
                  onChangeParams({
                    ...params,
                    mitigationMode: e.target.checked ? 'second_look_or_thermal' : 'none',
                  })
                }
                className="mt-0.5 rounded border-slate-300 dark:border-slate-700"
              />
              <span className="text-xs leading-snug">
                <span className="block font-semibold text-slate-900 dark:text-white">
                  2nd-Look / Thermal Filter
                </span>
                <span className="mt-0.5 block text-[11px] text-slate-500 dark:text-slate-400">
                  Section 9.3 fix: separates transient wet ploughed soil from persistent char scars.
                </span>
              </span>
            </label>
          </div>
        </div>

        {/* Rule Spec */}
        <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950/60">
          <div className="font-semibold text-slate-900 dark:text-white">
            Explainable Change-Detection Rule
          </div>
          <code className="mt-2 block font-mono text-[11px] leading-relaxed text-slate-700 dark:text-slate-300">
            flag = (NIR2 − NIR1 &lt; −{params.nirThresholdTd.toFixed(2)}) &amp;&amp; (NIR2 &lt; 0.20) &amp;&amp; (RED2 − RED1 &lt; −0.06)
          </code>
          <p className="mt-2 text-slate-500 dark:text-slate-400">
            A field is declared burned if ≥ 50% of its pure interior pixels flag. Scene area: 2.16 × 2.16 km (18.3 m pixels).
          </p>
        </div>

        {/* Pixel Probe */}
        <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950/60">
          <div className="font-semibold text-slate-900 dark:text-white">Crosshair Pixel Probe</div>
          {hoverPixel ? (
            <dl className="mt-2 grid grid-cols-2 gap-1.5 font-mono text-[11px]">
              <dt className="text-slate-500">Coord / Field</dt>
              <dd className="text-slate-900 dark:text-white">({hoverPixel.px},{hoverPixel.py}) · #{hoverPixel.fieldId}</dd>
              <dt className="text-slate-500">Village</dt>
              <dd className="text-slate-900 dark:text-white">{hoverPixel.village}</dd>
              <dt className="text-slate-500">Truth Class</dt>
              <dd className="capitalize text-slate-900 dark:text-white">{hoverPixel.category}</dd>
              <dt className="text-slate-500">NIR (1 → 2)</dt>
              <dd className="text-slate-900 dark:text-white">{hoverPixel.nir1.toFixed(2)} → {hoverPixel.nir2.toFixed(2)}</dd>
              <dt className="text-slate-500">Red (1 → 2)</dt>
              <dd className="text-slate-900 dark:text-white">{hoverPixel.red1.toFixed(2)} → {hoverPixel.red2.toFixed(2)}</dd>
              <dt className="text-slate-500">Flagged</dt>
              <dd className={hoverPixel.flagged ? 'text-red-600 font-semibold' : 'text-slate-600 dark:text-slate-300'}>
                {hoverPixel.flagged ? 'Yes (Scar)' : 'No'}
              </dd>
            </dl>
          ) : (
            <p className="mt-1.5 text-slate-500 dark:text-slate-400">
              Hover over any image panel to inspect pixel reflectances, field ID, and truth class.
            </p>
          )}
        </div>
      </aside>

      {/* Main Detection Stage */}
      <div className="space-y-6">
        {/* Real-World Reference vs Optical Payload Context */}
        <section className="grid gap-4 md:grid-cols-[1.6fr_1fr]">
          <figure className="relative overflow-hidden rounded-lg border border-slate-200 bg-slate-950 dark:border-slate-800">
            <div className="aspect-[16/7] w-full sm:aspect-[16/6]">
              <SafeImage
                src={MISSION_MEDIA.punjabAerial.src}
                alt={MISSION_MEDIA.punjabAerial.alt}
                className="h-full w-full"
                imgClassName="h-full w-full object-cover"
                fallbackLabel="Punjab agricultural stubble reference"
              />
            </div>
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-slate-950/88 via-slate-950/30 to-transparent"
            />
            <figcaption className="absolute inset-x-0 bottom-0 p-4 text-white">
              <div className="text-[11px] font-mono text-slate-200/90">
                Visual Ground Reference · {activeDistrict.shortName} Field Morphology
              </div>
              <p className="mt-0.5 text-xs leading-snug text-slate-100">
                Dark charcoal scars contrast sharply against golden harvested stubble, while freshly ploughed wet soil mimics scars until verified.
              </p>
            </figcaption>
          </figure>

          <figure className="relative overflow-hidden rounded-lg border border-slate-200 bg-slate-950 dark:border-slate-800">
            <div className="aspect-[16/7] w-full md:aspect-auto md:h-full">
              <SafeImage
                src={MISSION_MEDIA.opticsLab.src}
                alt={MISSION_MEDIA.opticsLab.alt}
                className="h-full w-full"
                imgClassName="h-full w-full object-cover"
                fallbackLabel="4-band optical payload"
              />
            </div>
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-slate-950/88 via-slate-950/35 to-transparent"
            />
            <figcaption className="absolute inset-x-0 bottom-0 p-4 text-white">
              <div className="text-[11px] font-mono text-slate-200/90">
                4-Band Optics · 18.3 m GSD
              </div>
              <p className="mt-0.5 text-xs leading-snug text-slate-100">
                f = 150 mm, 5.5 µm pixels resolving a 1 ha field into ~30 interior pixels.
              </p>
            </figcaption>
          </figure>
        </section>

        {/* 4-Panel Imagery Comparison */}
        <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Synthetic 18.3 m Multi-Date Scene (Seed #{scene.seed})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Assumed reflectances (Section 7.5): dry stubble NIR 0.30, burned char 0.08–0.16, wet ploughed look-alike 0.14–0.22.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 text-xs font-mono text-slate-600 dark:text-slate-400">
              <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-red-600" /> Burned</span>
              <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-amber-600" /> Wet Ploughed</span>
              <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-emerald-600" /> Green Crop</span>
              <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-slate-300" /> Stubble</span>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[
              { ref: c1Ref, label: '1. NIR Reflectance (Date 1)', testid: 'scene-nir1' },
              { ref: c2Ref, label: '2. NIR Reflectance (Date 2)', testid: 'scene-nir2' },
              { ref: c3Ref, label: '3. Ground Truth Classes', testid: 'scene-truth' },
              { ref: c4Ref, label: '4. Detected (Red) vs Truth Box', testid: 'scene-detected' },
            ].map((item) => (
              <div key={item.testid} className="space-y-1.5">
                <canvas
                  ref={item.ref}
                  width={120}
                  height={120}
                  data-testid={item.testid}
                  onMouseMove={handleHover}
                  onMouseLeave={() => setHoverPixel(null)}
                  style={{ imageRendering: 'pixelated' }}
                  className="w-full aspect-square rounded-md border border-slate-200 cursor-crosshair dark:border-slate-800"
                />
                <div className="text-center text-xs font-medium text-slate-600 dark:text-slate-300">
                  {item.label}
                </div>
              </div>
            ))}
          </div>

          {/* Metrics Strip */}
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded bg-slate-50 p-3 dark:bg-slate-950/60">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Total Fields</div>
              <div className="font-mono text-lg font-semibold text-slate-900 dark:text-white">
                {evaluation.totalFields}
              </div>
            </div>
            <div className="rounded bg-slate-50 p-3 dark:bg-slate-950/60">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Truly Burned</div>
              <div className="font-mono text-lg font-semibold text-slate-900 dark:text-white">
                {evaluation.trulyBurnedFields}
              </div>
            </div>
            <div className="rounded bg-slate-50 p-3 dark:bg-slate-950/60">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Recall (R8 ≥70%)</div>
              <div
                data-testid="detection-recall"
                className={`font-mono text-lg font-semibold ${
                  evaluation.recallPct >= 70 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'
                }`}
              >
                {evaluation.recallPct.toFixed(0)}%
              </div>
            </div>
            <div className="rounded bg-slate-50 p-3 dark:bg-slate-950/60">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Precision (R8 ≥90%)</div>
              <div
                data-testid="detection-precision"
                className={`font-mono text-lg font-semibold ${
                  evaluation.precisionPct >= 90 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'
                }`}
              >
                {evaluation.precisionPct.toFixed(0)}%
              </div>
            </div>
            <div className="rounded bg-slate-50 p-3 dark:bg-slate-950/60">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">False Alarms</div>
              <div className="font-mono text-lg font-semibold text-slate-900 dark:text-white">
                {evaluation.falsePositives} ({evaluation.falseAlarmPct.toFixed(1)}%)
              </div>
            </div>
            <div className="rounded bg-slate-50 p-3 dark:bg-slate-950/60">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Area Underestimate</div>
              <div className="font-mono text-lg font-semibold text-slate-900 dark:text-white">
                {evaluation.areaUnderestimatePct.toFixed(0)}%
              </div>
            </div>
          </div>
        </section>

        {/* Threshold Sweep + Noise/Haze Sensitivity (Fig 8.8 & Fig 8.9) */}
        <div className="grid gap-6 xl:grid-cols-2">
          <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Field Size &amp; Noise/Haze Recall Sensitivity
              </h2>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">Figure 8.8 · Table 8.8</span>
            </div>
            <div className="mt-3">
              <DetectionSensitivityCanvas
                sizeBrackets={evaluation.sizeBrackets}
                sensitivity={sensitivity}
                activeNoiseSigma={params.noiseSigma}
                activeHazeDiff={params.hazeDiff}
                isDark={isDark}
              />
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Fields ≥ 0.5 ha achieve high recall; recall drops sharply past σ = 0.04 or haze Δh = 1.0,
              showing atmospheric correction matters more than threshold placement.
            </p>
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Threshold Sweep (Td vs Recall, Precision, F1)
              </h2>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">Figure 8.9</span>
            </div>
            <div className="mt-3">
              <ThresholdSweepCanvas sweep={sweep} activeTd={params.nirThresholdTd} isDark={isDark} />
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              F1 remains flat up to Td ≈ 0.06, then falls steeply as the rule requires a larger NIR drop
              than partial burns provide. Atmospheric correction matters more than fine-tuning Td.
            </p>
          </section>
        </div>

        {/* Failure Modes Breakdown */}
        <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Failure Mode Breakdown &amp; Field Size Sensitivity
            </h2>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">Table 8.7</span>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3 text-xs">
            <div className="rounded border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="text-slate-500 dark:text-slate-400">80–100% Burned Recall</div>
              <div className="mt-1 font-mono text-base font-semibold text-emerald-700 dark:text-emerald-400">
                {evaluation.partialBurn80To100RecallPct !== null
                  ? `${evaluation.partialBurn80To100RecallPct.toFixed(0)}%`
                  : 'n/a'}
              </div>
            </div>
            <div className="rounded border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="text-slate-500 dark:text-slate-400">60–80% Partial Burn Recall</div>
              <div className="mt-1 font-mono text-base font-semibold text-amber-700 dark:text-amber-400">
                {evaluation.partialBurn60To80RecallPct !== null
                  ? `${evaluation.partialBurn60To80RecallPct.toFixed(0)}%`
                  : 'n/a'}
              </div>
            </div>
            <div className="rounded border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="text-slate-500 dark:text-slate-400">Wet Soil False Alarm</div>
              <div
                data-testid="wet-soil-false-alarm"
                className={`mt-1 font-mono text-base font-semibold ${
                  (evaluation.wetPloughedFalseAlarmPct ?? 0) <= 5
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-red-700 dark:text-red-400'
                }`}
              >
                {evaluation.wetPloughedFalseAlarmPct !== null
                  ? `${evaluation.wetPloughedFalseAlarmPct.toFixed(0)}%`
                  : 'n/a'}
              </div>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-1.5 pr-2 font-medium">Field Size</th>
                  <th className="py-1.5 pr-2 font-medium">Fields</th>
                  <th className="py-1.5 pr-2 font-medium">Burned</th>
                  <th className="py-1.5 pr-2 font-medium">Recall</th>
                  <th className="py-1.5 font-medium">False-Alarm</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono dark:divide-slate-800/70">
                {evaluation.sizeBrackets.map((b) => (
                  <tr key={b.label}>
                    <td className="py-2 pr-2 font-sans text-slate-900 dark:text-slate-100">{b.label}</td>
                    <td className="py-2 pr-2 text-slate-600 dark:text-slate-300">{b.fields}</td>
                    <td className="py-2 pr-2 text-slate-600 dark:text-slate-300">{b.burned}</td>
                    <td className="py-2 pr-2 text-slate-900 dark:text-white">
                      {b.recallPct !== null ? `${b.recallPct.toFixed(0)}%` : 'n/a'}
                    </td>
                    <td className="py-2 text-slate-600 dark:text-slate-300">
                      {b.falseAlarmPct !== null ? `${b.falseAlarmPct.toFixed(0)}%` : 'n/a'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* District Officer Village Deliverable */}
        <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {activeDistrict.shortName} District Officer Report: Hectares Burned per Village Sector
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Operational output product delivered within 24 hours of imaging · Haze index {params.hazeDiff.toFixed(1)} · Field verification advised before enforcement.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-mono text-xs text-slate-600 dark:text-slate-300">
                Detected {evaluation.detectedBurnedHa.toFixed(1)} ha / True {evaluation.trueBurnedHa.toFixed(1)} ha
              </span>
              <button
                type="button"
                data-testid="download-village-csv"
                onClick={handleDownloadCsv}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Download Village CSV</span>
              </button>
            </div>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2 pr-3 font-medium">Village Sector ({activeDistrict.shortName})</th>
                  <th className="py-2 pr-3 font-medium">Total Fields</th>
                  <th className="py-2 pr-3 font-medium">Detected Burned Fields</th>
                  <th className="py-2 pr-3 font-medium">Detected Area (ha)</th>
                  <th className="py-2 font-medium">Truth Area (ha)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono dark:divide-slate-800/70">
                {evaluation.villageReport.map((vr) => (
                  <tr key={vr.village}>
                    <td className="py-2 pr-3 font-sans font-medium text-slate-900 dark:text-white">{vr.village}</td>
                    <td className="py-2 pr-3 text-slate-600 dark:text-slate-300">{vr.totalFields}</td>
                    <td className="py-2 pr-3 text-slate-900 dark:text-slate-100">
                      {vr.detectedBurnedFields} (true {vr.trueBurnedFields})
                    </td>
                    <td className="py-2 pr-3 font-semibold text-red-700 dark:text-red-400">
                      {vr.detectedBurnedHa.toFixed(2)} ha
                    </td>
                    <td className="py-2 text-slate-600 dark:text-slate-300">
                      {vr.trueBurnedHa.toFixed(2)} ha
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
