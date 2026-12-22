import React, { useMemo } from 'react';
import { FileText, Sun, Moon } from 'lucide-react';
import {
  ASSUMPTIONS_LIST,
  DAY_SEC,
  GLOSSARY_TERMS,
  IST_OFFSET_SEC,
  ROADMAP_STAGES,
} from '../simulation/constants';
import { computeCoverage, computeGroundPassesForDay, isInEclipse } from '../simulation/orbital';
import { MISSION_MEDIA } from '../assets/media';
import { SafeImage } from './SafeImage';

interface EngineeringReportProps {
  isDark: boolean;
  onToggleTheme: () => void;
}

export const EngineeringReport: React.FC<EngineeringReportProps> = ({
  isDark,
  onToggleTheme,
}) => {
  // ConOps Timeline for 15 Oct 2026 (Day 0) matching Figure 5.3
  const conops = useMemo(() => {
    const startUtc = 0;
    const endUtc = DAY_SEC;
    const sunArcs: Array<[number, number]> = [];
    let curStart: number | null = null;
    for (let t = startUtc; t <= endUtc; t += 60) {
      const lit = !isInEclipse(t, 0);
      if (lit && curStart === null) curStart = t;
      if (!lit && curStart !== null) {
        sunArcs.push([curStart, t]);
        curStart = null;
      }
    }
    if (curStart !== null) sunArcs.push([curStart, endUtc]);

    const passes = computeGroundPassesForDay(0, 1, 0);
    const cov = computeCoverage(25, 1);
    const firstImg = cov.events.find((t) => t >= 0 && t < DAY_SEC) ?? 19362;

    return { sunArcs, passes, firstImg };
  }, []);

  const toPct = (tSec: number) => Math.max(0, Math.min(100, (tSec / DAY_SEC) * 100));

  const anchors = [
    { href: '#conops', label: 'ConOps Timeline' },
    { href: '#roadmap', label: 'Validation Plan' },
    { href: '#governance', label: 'Safety & Ethics' },
    { href: '#assumptions', label: 'Assumptions' },
    { href: '#glossary', label: 'Glossary' },
  ];

  return (
    <div className="space-y-6">
      {/* Header & Source PDF link */}
      <section className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
              Engineering Reference, ConOps &amp; Governance
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Phase A mission dossier from the PARALI-Sat 40-page technical report (India Space Lab Winter Internship 2026–27).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span>{isDark ? 'Light' : 'Dark'}</span>
            </button>
            <a
              href="/assets/reports/PARALI-Sat_Full_Project_Report.pdf"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0 dark:bg-sky-600 dark:hover:bg-sky-500"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>View Full Report (PDF)</span>
            </a>
          </div>
        </div>

        {/* Quick Section Jump Bar */}
        <nav
          aria-label="Report sections"
          className="mt-5 flex flex-wrap gap-x-5 gap-y-2 border-t border-slate-100 pt-3.5 text-xs font-medium dark:border-slate-800"
        >
          {anchors.map((a) => (
            <a
              key={a.href}
              href={a.href}
              className="text-slate-600 hover:text-blue-700 whitespace-nowrap shrink-0 dark:text-slate-400 dark:hover:text-sky-400"
            >
              {a.label}
            </a>
          ))}
        </nav>
      </section>

      {/* Visual Hardware & Ground Segment Dossier */}
      <section aria-label="Mission hardware and operations gallery" className="grid gap-5 md:grid-cols-3">
        {[
          { heading: 'Spacecraft Bus (3U)', asset: MISSION_MEDIA.cubesatCutaway },
          { heading: 'Optical Payload (4-Band)', asset: MISSION_MEDIA.opticsLab },
          { heading: 'Ground Station (NCR)', asset: MISSION_MEDIA.groundStation },
        ].map((item) => (
          <figure
            key={item.heading}
            className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="aspect-[4/3] w-full">
              <SafeImage
                src={item.asset.src}
                alt={item.asset.alt}
                className="h-full w-full"
                imgClassName="h-full w-full object-cover"
                fallbackLabel={item.heading}
              />
            </div>
            <figcaption className="p-4">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                {item.heading}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {item.asset.caption}
              </p>
              <div className="mt-2 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                {item.asset.meta}
              </div>
            </figcaption>
          </figure>
        ))}
      </section>

      {/* One-Day ConOps Timeline (Fig 5.3) */}
      <section
        id="conops"
        className="scroll-mt-20 rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            One-Day Operations Timeline (15 Oct 2026 · Figure 5.3)
          </h2>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            Imaging near 10:52 IST · Same-day S-band dump
          </span>
        </div>

        <div className="mt-5 space-y-3 text-xs">
          {[
            {
              label: 'Sunlight',
              bars: conops.sunArcs.map(([a, b]) => ({
                left: toPct(a),
                width: Math.max(0.5, toPct(b - a)),
                color: 'bg-amber-400 dark:bg-amber-500',
                title: 'Sunlit charging arc (14 W avg)',
              })),
            },
            {
              label: 'Ground Passes',
              bars: conops.passes.map(([a, b]) => ({
                left: toPct(a),
                width: Math.max(0.8, toPct(b - a)),
                color: 'bg-sky-600 dark:bg-sky-400',
                title: 'SRM Delhi-NCR visibility pass',
              })),
            },
            {
              label: 'Camera On',
              bars: [
                {
                  left: toPct(conops.firstImg - 300),
                  width: Math.max(0.9, toPct(600)),
                  color: 'bg-emerald-600 dark:bg-emerald-400',
                  title: '4-band imaging window (600 s, 3 W)',
                },
              ],
            },
            {
              label: 'S-Band TX',
              bars: conops.passes.map(([a, b]) => ({
                left: toPct((a + b) / 2 - 50),
                width: Math.max(0.6, toPct(100)),
                color: 'bg-blue-700 dark:bg-blue-400',
                title: 'S-band 2 Mbit/s downlink (8 W)',
              })),
            },
            {
              label: 'UHF TX',
              bars: conops.passes.map(([a, b]) => ({
                left: toPct((a + b) / 2 - 52),
                width: Math.max(0.6, toPct(104)),
                color: 'bg-rose-600 dark:bg-rose-400',
                title: 'UHF 9.6 kbit/s telemetry (2 W)',
              })),
            },
          ].map((track) => (
            <div key={track.label} className="grid grid-cols-[110px_1fr] items-center gap-3">
              <div className="font-medium text-slate-700 dark:text-slate-300">{track.label}</div>
              <div className="relative h-5 rounded bg-slate-100 dark:bg-slate-800 overflow-hidden">
                {track.bars.map((bar, idx) => (
                  <div
                    key={idx}
                    title={bar.title}
                    style={{ left: `${bar.left}%`, width: `${bar.width}%` }}
                    className={`absolute top-1 bottom-1 rounded-xs ${bar.color}`}
                  />
                ))}
              </div>
            </div>
          ))}
          <div className="grid grid-cols-[110px_1fr] gap-3">
            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">UTC (IST)</div>
            <div className="flex justify-between font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {[0, 6, 12, 18, 24].map((h) => {
                const istH = Math.floor(((h * 3600 + IST_OFFSET_SEC) % DAY_SEC) / 3600);
                return (
                  <span key={h} className="whitespace-nowrap">
                    {String(h).padStart(2, '0')}h
                    <span className="hidden sm:inline"> ({String(istH).padStart(2, '0')}:30)</span>
                  </span>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Staged Validation Roadmap & Safety/Ethics (Hairline Divided) */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section
          id="roadmap"
          className="scroll-mt-20 rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Path to Flight: Staged Validation Plan
            </h2>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">Table 11.1</span>
          </div>
          <ol className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
            {ROADMAP_STAGES.map((st) => (
              <li key={st.stage} className="py-3.5 first:pt-1 last:pb-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">{st.stage}</span>
                  <span
                    className={`font-mono text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                      st.done ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {st.done ? '● Complete' : '○ Planned'}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">{st.setup}</p>
                <p className="mt-1 text-xs font-medium text-blue-700 dark:text-sky-400">Goal: {st.goal}</p>
              </li>
            ))}
          </ol>
        </section>

        <section
          id="governance"
          className="scroll-mt-20 rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
        >
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Safety, Ethics &amp; Regulatory Path (Chapter 10)
          </h2>

          <div className="mt-4 divide-y divide-slate-200 text-xs leading-relaxed text-slate-600 dark:divide-slate-800 dark:text-slate-300">
            <div className="pb-4">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Space Debris &amp; 25-Year De-Orbit Guideline (IADC 2021)
              </div>
              <p className="mt-1.5">
                At 500 km altitude, natural orbital decay depends on area-to-mass ratio and solar cycle.
                A deployable drag-sail or thin-film device is recommended if final ballistic decay analysis exceeds 25 years.
              </p>
            </div>

            <div className="py-4">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                IN-SPACe Authorization &amp; Spectrum Licensing
              </div>
              <p className="mt-1.5">
                Operational flight requires mission authorization under India Space Policy 2023 (via IN-SPACe),
                ITU/WPC frequency coordination for UHF (9.6 kbit/s) and S-band (2.2 GHz), and launch manifest integration.
              </p>
            </div>

            <div className="pt-4">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Data Ethics &amp; Support-First Policy
              </div>
              <p className="mt-1.5">
                At 18.3 m GSD, imagery cannot identify individuals, vehicles, or dwellings. Because wet ploughed soil
                triggers a ~25% false-alarm rate in simulation, maps must guide support-first machinery supply and
                field verification rather than automated penalties.
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* Assumptions & Glossary */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section
          id="assumptions"
          className="scroll-mt-20 rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Assumptions &amp; Parameters
            </h2>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">Appendix C · Table C.1</span>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2 pr-2 font-medium">Item</th>
                  <th className="py-2 pr-2 font-medium">Assumed Value</th>
                  <th className="py-2 font-medium">Rationale</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {ASSUMPTIONS_LIST.map((a) => (
                  <tr key={a.item}>
                    <td className="py-2.5 pr-2 font-medium text-slate-900 dark:text-white">{a.item}</td>
                    <td className="py-2.5 pr-2 font-mono text-slate-700 dark:text-slate-300">{a.value}</td>
                    <td className="py-2.5 text-slate-600 dark:text-slate-400">{a.rationale}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section
          id="glossary"
          className="scroll-mt-20 rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Technical Glossary
            </h2>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">Appendix D · Table D.1</span>
          </div>
          <dl className="mt-3 divide-y divide-slate-100 text-xs dark:divide-slate-800/70">
            {GLOSSARY_TERMS.map((g) => (
              <div key={g.term} className="py-2.5 grid grid-cols-[120px_1fr] gap-2">
                <dt className="font-mono font-semibold text-slate-900 dark:text-white">{g.term}</dt>
                <dd className="text-slate-600 dark:text-slate-300">{g.meaning}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
};
