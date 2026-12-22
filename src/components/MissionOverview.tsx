import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, AlertTriangle, Sun, Moon } from 'lucide-react';
import {
  MISSION_COMPARISON,
  MISSION_LOGIC_STEPS,
  SUBSYSTEMS,
  SubsystemSpec,
} from '../simulation/constants';
import { MISSION_MEDIA } from '../assets/media';
import { SafeImage } from './SafeImage';

interface MissionOverviewProps {
  onNavigate: (tab: 'simulator' | 'orbit3d' | 'detection' | 'report') => void;
  isDark: boolean;
  onToggleTheme: () => void;
}

export const MissionOverview: React.FC<MissionOverviewProps> = ({
  onNavigate,
  isDark,
  onToggleTheme,
}) => {
  const [selectedSubsystem, setSelectedSubsystem] = useState<SubsystemSpec>(SUBSYSTEMS[3]); // ADCS default

  const blockButtonClass = (id: string) => {
    const active = selectedSubsystem.id === id;
    return `cursor-pointer transition-colors ${
      active
        ? 'fill-blue-50 stroke-blue-700 dark:fill-sky-950/60 dark:stroke-sky-400'
        : 'fill-slate-100 stroke-slate-300 hover:fill-slate-200 dark:fill-slate-800 dark:stroke-slate-700 dark:hover:fill-slate-700'
    }`;
  };

  const subsystemVisual = (() => {
    if (selectedSubsystem.id === 'camera') return MISSION_MEDIA.opticsLab;
    if (selectedSubsystem.id === 'sband' || selectedSubsystem.id === 'uhf') {
      return MISSION_MEDIA.groundStation;
    }
    return MISSION_MEDIA.cubesatCutaway;
  })();

  return (
    <div className="space-y-8">
      {/* Cinematic Aerospace Hero */}
      <section className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-950 dark:border-slate-800">
        <SafeImage
          src={MISSION_MEDIA.heroOrbit.src}
          alt={MISSION_MEDIA.heroOrbit.alt}
          loading="eager"
          className="absolute inset-0 h-full w-full"
          imgClassName="h-full w-full object-cover object-center"
          fallbackLabel={MISSION_MEDIA.heroOrbit.caption}
        />
        {/* Measured scrim ensuring WCAG AA+ contrast while letting the CubeSat & Punjab plains shine */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-slate-950/88 via-slate-950/46 to-slate-950/20"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-slate-950/82 via-slate-950/38 to-transparent"
        />

        <div className="relative z-10 flex min-h-[430px] flex-col justify-between p-6 sm:p-10 lg:min-h-[470px] lg:p-12">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-200/90">
              <span>India Space Lab</span>
              <span aria-hidden="true">·</span>
              <span>Winter Internship 2026–27</span>
              <span aria-hidden="true">·</span>
              <span>500 km SSO · 97.4°</span>
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/25 bg-slate-950/55 px-2.5 py-1.5 text-xs font-medium text-white backdrop-blur-xs transition-colors hover:bg-slate-900/80 whitespace-nowrap shrink-0"
            >
              {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span>{isDark ? 'Light' : 'Dark'}</span>
            </button>
          </div>

          <div className="mt-12 grid gap-8 lg:grid-cols-[1.4fr_1fr] lg:items-end">
            <div>
              <h1 className="max-w-2xl text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-5xl [text-wrap:balance] leading-[1.08]">
                PARALI-Sat: 3U CubeSat for Stubble-Burn Scar Mapping
              </h1>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-200 sm:text-base">
                Answers one operational question for Sangrur district officers in Punjab: which
                fields have burned since the last look, with hectares burned per village, delivered
                within 24 hours of imaging.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('simulator')}
                  className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 whitespace-nowrap shrink-0"
                >
                  Open Mission Simulator
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('orbit3d')}
                  className="inline-flex items-center gap-2 rounded-md border border-sky-300/45 bg-sky-500/20 px-4 py-2.5 text-sm font-medium text-white backdrop-blur-xs transition-colors hover:bg-sky-500/35 whitespace-nowrap shrink-0"
                >
                  3D Orbit Simulation
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('detection')}
                  className="inline-flex items-center gap-2 rounded-md border border-white/30 bg-white/10 px-4 py-2.5 text-sm font-medium text-white backdrop-blur-xs transition-colors hover:bg-white/20 whitespace-nowrap shrink-0"
                >
                  Launch Burn-Scar Lab
                </button>
              </div>
              <p className="mt-4 text-xs text-slate-300/85">
                Mission design by Vishant Bhardwaj · SRM Institute of Science and Technology, Delhi-NCR Campus
              </p>
            </div>

            {/* Quiet Unboxed Mission Envelope Specs over scrim */}
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-white/20 pt-5 text-sm lg:border-t-0 lg:border-l lg:pl-8 lg:pt-0">
              <div>
                <dt className="text-xs text-slate-300/80">Bus Form Factor</dt>
                <dd className="mt-0.5 font-mono text-sm font-semibold text-white">3U (10×10×34 cm)</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-300/80">Local Node</dt>
                <dd className="mt-0.5 font-mono text-sm font-semibold text-white">10:30 LTDN</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-300/80">Primary Target</dt>
                <dd className="mt-0.5 font-mono text-sm font-semibold text-white">30.25°N, 75.85°E</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-300/80">Burning Season</dt>
                <dd className="mt-0.5 font-mono text-sm font-semibold text-white">15 Oct – 30 Nov</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-300/80">Off-Nadir Agility</dt>
                <dd className="mt-0.5 font-mono text-sm font-semibold text-white">±25° (233 km)</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-300/80">Ground Resolution</dt>
                <dd className="mt-0.5 font-mono text-sm font-semibold text-white">18.3 m GSD</dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      {/* 6-Metric Hairline Proof Strip (Single Elevation, Zero Nested Boxes) */}
      <section
        aria-label="Key baseline mission metrics"
        className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="grid grid-cols-2 divide-y divide-slate-200 sm:grid-cols-3 lg:grid-cols-6 lg:divide-y-0 lg:divide-x dark:divide-slate-800">
          {[
            { label: 'Ground Pixel', value: '18.3 m', sub: '75.1 × 55.0 km frame' },
            { label: 'Orbit Period', value: '94.5 min', sub: '7.62 km/s · 15.24/day' },
            { label: 'Longest Eclipse', value: '35.7 min', sub: '34.6 min seasonal avg' },
            { label: 'Power Margin', value: '52 / 209 Wh', sub: '3.35× with 20% margin' },
            { label: 'Downlink Cap', value: '100 / 360 MB', sub: '191 MB at 10° mask' },
            { label: 'Revisit (1→6 Sat)', value: '4.5 → 0.8 d', sub: 'Max 9.0 d → 1.0 d' },
          ].map((item) => (
            <div key={item.label} className="p-4 sm:p-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">{item.label}</div>
              <div className="mt-1 font-mono text-lg font-semibold text-slate-900 dark:text-white">
                {item.value}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{item.sub}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Visual Field Guide: From Orbit to Field Sector */}
      <section aria-label="Mission visual showcase" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
              Visual Field Guide: From Field Reality to Ground Downlink
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              How the agricultural problem, 3U spacecraft bus, and Delhi-NCR ground station connect into one operational loop.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            Concept &amp; reference imagery
          </span>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          {[
            {
              title: '01. Agricultural Target Scene',
              asset: MISSION_MEDIA.punjabAerial,
              actionLabel: 'Inspect Burn-Scar Lab',
              target: 'detection' as const,
            },
            {
              title: '02. 3U Spacecraft Integration',
              asset: MISSION_MEDIA.cubesatCutaway,
              actionLabel: 'Explore Mission Simulator',
              target: 'simulator' as const,
            },
            {
              title: '03. Delhi-NCR Ground Segment',
              asset: MISSION_MEDIA.groundStation,
              actionLabel: 'View ConOps & Report',
              target: 'report' as const,
            },
          ].map((card) => (
            <article
              key={card.title}
              className="group flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="aspect-[16/10] w-full overflow-hidden">
                <SafeImage
                  src={card.asset.src}
                  alt={card.asset.alt}
                  className="h-full w-full"
                  imgClassName="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  fallbackLabel={card.title}
                />
              </div>
              <div className="flex flex-1 flex-col justify-between p-5">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {card.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {card.asset.caption}
                  </p>
                </div>
                <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <span className="truncate text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    {card.asset.meta.split('·')[0].trim()}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate(card.target)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0 dark:text-sky-400 dark:hover:text-sky-300"
                  >
                    <span>{card.actionLabel}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Question -> Spacecraft Pipeline (Hairline Columns) */}
      <section className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            Mission Logic: From Field Question to 3U Spacecraft
          </h2>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            Table 5.1 · Traceable Engineering Chain
          </span>
        </div>
        <div className="mt-5 grid gap-5 border-t border-slate-100 pt-5 md:grid-cols-5 md:gap-0 md:divide-x md:divide-slate-200 dark:border-slate-800 dark:md:divide-slate-800">
          {MISSION_LOGIC_STEPS.map((st) => (
            <div key={st.step} className="md:px-4 first:md:pl-0 last:md:pr-0">
              <div className="text-xs font-mono font-semibold text-blue-700 dark:text-sky-400">
                {st.step}
              </div>
              <p className="mt-2 text-xs font-medium leading-relaxed text-slate-900 dark:text-slate-100">
                {st.line1}
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {st.line2}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Interactive System Block Diagram */}
      <section className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Spacecraft System Architecture
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Select any subsystem node to inspect power allocation, data bus routing, and hardware context.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            Figure 5.2 &amp; Table 5.2
          </span>
        </div>

        <div className="mt-5 grid gap-6 lg:grid-cols-[1.45fr_1fr] lg:items-stretch">
          <div className="flex min-w-0 items-center rounded-md bg-slate-50 p-3 dark:bg-slate-950/60">
            <svg viewBox="0 0 650 265" className="w-full h-auto" role="img" aria-label="PARALI-Sat System Block Diagram">
              <defs>
                <marker id="arrow-pwr" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto">
                  <path d="M0,0 L6,3 L0,6 Z" fill="#dc2626" />
                </marker>
                <marker id="arrow-dat" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto">
                  <path d="M0,0 L6,3 L0,6 Z" fill="#0284c7" />
                </marker>
              </defs>

              <g stroke="#dc2626" strokeWidth="2.2" fill="none" markerEnd="url(#arrow-pwr)">
                <path d="M90 54 V88" />
                <path d="M90 162 V128" />
                <path d="M160 108 H195" markerEnd="none" />
                <path d="M195 30 V226" markerEnd="none" />
                <path d="M195 30 H230" />
                <path d="M195 79 H230" />
                <path d="M195 128 H230" />
                <path d="M195 177 H230" />
                <path d="M195 226 H230" />
              </g>

              <g stroke="#0284c7" strokeWidth="2" strokeDasharray="5 4" fill="none" markerEnd="url(#arrow-dat)">
                <path d="M405 30 H450 V226" markerEnd="none" />
                <path d="M405 79 H450" markerEnd="none" />
                <path d="M405 128 H450" markerEnd="none" />
                <path d="M405 177 H450" markerEnd="none" />
                <path d="M405 226 H450" markerEnd="none" />
                <path d="M450 116 H500" />
              </g>

              {[
                { id: 'solar', x: 15, y: 14, w: 145, h: 40, t1: 'Solar Panels', t2: '20 W peak · 14 W avg' },
                { id: 'eps', x: 15, y: 88, w: 145, h: 40, t1: 'EPS Power System', t2: '0.2 W always on' },
                { id: 'battery', x: 15, y: 162, w: 145, h: 40, t1: 'Battery Pack', t2: '40 Wh · ≤20% DoD' },
                { id: 'adcs', x: 230, y: 10, w: 175, h: 40, t1: 'ADCS (±25° Slew)', t2: '1.2 W always on' },
                { id: 'camera', x: 230, y: 59, w: 175, h: 40, t1: '4-Band Camera', t2: '3 W imaging · 10 MB/fr' },
                { id: 'obc', x: 230, y: 108, w: 175, h: 40, t1: 'OBC & 32 GB Flash', t2: '0.4 W always on' },
                { id: 'uhf', x: 230, y: 157, w: 175, h: 40, t1: 'UHF Transceiver', t2: '0.3 W rx · 2 W tx' },
                { id: 'sband', x: 230, y: 206, w: 175, h: 40, t1: 'S-Band Downlink', t2: '8 W tx · 2 Mbit/s' },
              ].map((b) => {
                const sub = SUBSYSTEMS.find((s) => s.id === b.id)!;
                return (
                  <g
                    key={b.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`Inspect ${sub.name}`}
                    onClick={() => setSelectedSubsystem(sub)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedSubsystem(sub);
                      }
                    }}
                    className="cursor-pointer focus:outline-none"
                  >
                    <rect x={b.x} y={b.y} width={b.w} height={b.h} rx="6" strokeWidth="1.5" className={blockButtonClass(b.id)} />
                    <text
                      x={b.x + b.w / 2}
                      y={b.y + 17}
                      textAnchor="middle"
                      className="fill-slate-900 dark:fill-slate-100 text-[11px] font-semibold"
                    >
                      {b.t1}
                    </text>
                    <text
                      x={b.x + b.w / 2}
                      y={b.y + 31}
                      textAnchor="middle"
                      className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
                    >
                      {b.t2}
                    </text>
                  </g>
                );
              })}

              <rect
                x="502"
                y="76"
                width="136"
                height="82"
                rx="6"
                strokeWidth="1.5"
                className="fill-slate-100 stroke-slate-300 dark:fill-slate-800 dark:stroke-slate-700"
              />
              <text x="570" y="102" textAnchor="middle" className="fill-slate-900 dark:fill-slate-100 text-[11px] font-semibold">
                Ground Segment
              </text>
              <text x="570" y="118" textAnchor="middle" className="fill-slate-600 dark:fill-slate-400 text-[10px]">
                Delhi-NCR Station
              </text>
              <text x="570" y="134" textAnchor="middle" className="fill-blue-700 dark:fill-sky-400 text-[10px] font-medium">
                → Sangrur Map (&lt;24h)
              </text>

              <text x="20" y="256" className="fill-red-600 text-[11px] font-mono">
                ━ Power Bus
              </text>
              <text x="120" y="256" className="fill-sky-600 text-[11px] font-mono">
                ╌ Data / RF Link
              </text>
            </svg>
          </div>

          {/* Selected Subsystem Detail Panel with contextual hardware visual */}
          <div className="flex min-w-0 flex-col justify-between overflow-hidden rounded-md bg-slate-50 dark:bg-slate-950/60">
            <div className="aspect-[16/9] w-full overflow-hidden">
              <SafeImage
                src={subsystemVisual.src}
                alt={subsystemVisual.alt}
                className="h-full w-full"
                imgClassName="h-full w-full object-cover"
                fallbackLabel={selectedSubsystem.name}
              />
            </div>
            <div className="flex flex-1 flex-col justify-between p-5">
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-mono text-blue-700 dark:text-sky-400">
                    Selected Subsystem
                  </span>
                  <span className="font-mono text-xs font-medium text-slate-600 dark:text-slate-300">
                    {selectedSubsystem.power}
                  </span>
                </div>
                <h3 className="mt-1 text-base font-semibold text-slate-900 dark:text-white">
                  {selectedSubsystem.name}
                </h3>
                <p className="mt-2 text-xs font-medium leading-relaxed text-slate-700 dark:text-slate-300">
                  {selectedSubsystem.role}
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {selectedSubsystem.detail}
                </p>
              </div>
              <div className="mt-4 flex flex-wrap gap-1.5 border-t border-slate-200 pt-3 dark:border-slate-800">
                {SUBSYSTEMS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSelectedSubsystem(s)}
                    className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                      selectedSubsystem.id === s.id
                        ? 'bg-blue-700 text-white dark:bg-sky-600'
                        : 'bg-white text-slate-700 hover:bg-slate-200/70 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {s.shortName}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Honest Limits + Comparison */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="min-w-0 rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            Two Core Mission Limits &amp; Engineering Fixes
          </h2>
          <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
            <div className="pb-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-amber-700 dark:text-amber-400">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                Limit 1: No daily coverage with a single satellite
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Looks are 4.5 days apart on average, with gaps up to 9 days as ground tracks drift
                5.7°/day. Scars ploughed under between looks can be missed.
              </p>
              <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Fix: 6-satellite phased constellation (0.78 d mean, 1.0 d max) + thermal band for active flames.
              </p>
            </div>

            <div className="pt-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-amber-700 dark:text-amber-400">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                Limit 2: Optical NIR camera cannot pierce cloud, thick smoke, or night
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Dense haze between dates collapses recall from 90% to 22% (Table 8.8), and wet
                ploughed soil mimics burned char (~25% false alarm on ploughed fields).
              </p>
              <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Fix: Onboard cloud screening + SWIR/thermal or SAR radar payload on a larger bus.
              </p>
            </div>
          </div>
        </section>

        <section className="min-w-0 rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Comparison with Existing Missions
            </h2>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">Table 9.1</span>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2 pr-3 font-medium">Approach</th>
                  <th className="py-2 pr-3 font-medium">Pixel</th>
                  <th className="py-2 pr-3 font-medium">Revisit</th>
                  <th className="py-2 pr-3 font-medium">Tasked</th>
                  <th className="py-2 font-medium">Primary Limit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {MISSION_COMPARISON.map((row) => (
                  <tr
                    key={row.approach}
                    className={
                      row.approach.startsWith('PARALI-Sat')
                        ? 'bg-blue-50/55 font-medium dark:bg-sky-950/25'
                        : ''
                    }
                  >
                    <td className="py-2.5 pr-3 text-slate-900 dark:text-slate-100">{row.approach}</td>
                    <td className="py-2.5 pr-3 font-mono text-slate-700 dark:text-slate-300">{row.pixelSize}</td>
                    <td className="py-2.5 pr-3 font-mono text-slate-700 dark:text-slate-300">{row.revisit}</td>
                    <td className="py-2.5 pr-3 text-slate-700 dark:text-slate-300">{row.tasking}</td>
                    <td className="py-2.5 text-slate-600 dark:text-slate-400">{row.limit}</td>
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
