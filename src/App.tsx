import React, { useEffect, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { DEFAULT_MISSION_PARAMS, MissionParams } from './simulation/constants';
import {
  DEFAULT_DETECTION_PARAMS,
  DetectionParams,
  evaluateBurnDetection,
  generateSyntheticScene,
} from './simulation/detection';
import { computeCoverage, getOrbitMechanics } from './simulation/orbital';
import {
  computeCameraMetrics,
  computeLinkBudget,
  simulateDayDataBuffer,
  simulateDayPowerAndBattery,
} from './simulation/budgets';
import { MissionOverview } from './components/MissionOverview';
import { MissionSimulator } from './components/MissionSimulator';
import { BurnScarLab } from './components/BurnScarLab';
import { EngineeringReport } from './components/EngineeringReport';
import { Orbit3DSimulator } from './components/Orbit3DSimulator';

type TabId = 'overview' | 'simulator' | 'orbit3d' | 'detection' | 'report';

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [isDark, setIsDark] = useState<boolean>(false);
  const [missionParams, setMissionParams] = useState<MissionParams>(DEFAULT_MISSION_PARAMS);
  const [sceneSeed, setSceneSeed] = useState<number>(2026);
  const [detectionParams, setDetectionParams] = useState<DetectionParams>(DEFAULT_DETECTION_PARAMS);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [isDark]);

  const scene = useMemo(() => generateSyntheticScene(sceneSeed), [sceneSeed]);
  const detectionEval = useMemo(
    () => evaluateBurnDetection(scene, detectionParams, missionParams.targetDistrictId),
    [scene, detectionParams, missionParams.targetDistrictId]
  );

  const handleExportSummary = () => {
    const orbit = getOrbitMechanics(500);
    const coverage = computeCoverage(
      missionParams.maxTiltDeg,
      missionParams.numSatellites,
      missionParams.targetDistrictId
    );
    const power = simulateDayPowerAndBattery(0, missionParams);
    const buffer = simulateDayDataBuffer(0, missionParams);
    const camera = computeCameraMetrics(
      missionParams.focalLengthMm,
      missionParams.pixelPitchUm,
      missionParams.maxTiltDeg
    );
    const link = computeLinkBudget(missionParams.sbandPowerW, missionParams.groundGainDbi);

    const payload = {
      project: 'PARALI-Sat 3U CubeSat Mission',
      exportedAt: new Date().toISOString(),
      missionParams,
      orbit,
      coverageSummary: {
        looksIn47Days: coverage.count,
        meanGapDays: coverage.meanGapDays,
        maxGapDays: coverage.maxGapDays,
      },
      powerSummary: {
        generatedWh: Number(power.generatedWh.toFixed(2)),
        usedWh: Number(power.usedWh.toFixed(2)),
        usedWithMarginWh: Number(power.usedWithMarginWh.toFixed(2)),
        stressMaxDischargeWh: Number(power.stressMaxDischargeWh.toFixed(2)),
      },
      dataSummary: {
        producedMB: buffer.producedMB,
        capacityMB: buffer.capacityMB,
        timeToEmptyHours: buffer.timeToEmptyHours,
      },
      camera,
      linkAt10Deg: link.at10Deg,
      detectionSummary: {
        districtId: missionParams.targetDistrictId,
        mitigationMode: detectionParams.mitigationMode ?? 'none',
        seed: scene.seed,
        recallPct: Number(detectionEval.recallPct.toFixed(1)),
        precisionPct: Number(detectionEval.precisionPct.toFixed(1)),
        villageReport: detectionEval.villageReport,
      },
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'parali-sat-mission-summary.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const navItems: Array<{ id: TabId; label: string; shortLabel: string }> = [
    { id: 'overview', label: 'Overview', shortLabel: 'Home' },
    { id: 'simulator', label: 'Simulator', shortLabel: 'Sim' },
    { id: 'orbit3d', label: '3D Orbit', shortLabel: '3D' },
    { id: 'detection', label: 'Burn-Scar Lab', shortLabel: 'Lab' },
    { id: 'report', label: 'Engineering Report', shortLabel: 'Report' },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#090d16] dark:text-slate-100">
      {/* Strictly 3-Zone Top Bar */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-xs dark:border-slate-800 dark:bg-slate-950/95">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-2 px-3 py-2.5 sm:gap-8 sm:px-6 sm:py-3">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('overview');
            }}
            className="text-sm sm:text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 dark:text-white"
          >
            PARALI-Sat
          </a>

          {/* Zone 2: 4 Single-line Navigation Links */}
          <nav aria-label="Primary sections" className="flex items-center gap-2 sm:gap-5">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`border-b-2 py-1 text-[11px] sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-blue-700 text-blue-700 dark:border-sky-400 dark:text-sky-400'
                      : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  <span className="sm:hidden">{item.shortLabel}</span>
                  <span className="hidden sm:inline">{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={handleExportSummary}
              aria-label="Export Summary"
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-2 py-1.5 sm:px-3.5 sm:py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0 dark:bg-sky-600 dark:hover:bg-sky-500"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Export Summary</span>
              <span className="sm:hidden">JSON</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 sm:py-8">
        <div key={activeTab} className="view-enter">
          {activeTab === 'overview' && (
            <MissionOverview
              onNavigate={(tab) => setActiveTab(tab)}
              isDark={isDark}
              onToggleTheme={() => setIsDark((d) => !d)}
            />
          )}
          {activeTab === 'simulator' && (
            <MissionSimulator
              params={missionParams}
              onChangeParams={setMissionParams}
              isDark={isDark}
              onToggleTheme={() => setIsDark((d) => !d)}
              detectionSummary={{
                recallPct: detectionEval.recallPct,
                precisionPct: detectionEval.precisionPct,
              }}
            />
          )}
          {activeTab === 'orbit3d' && (
            <Orbit3DSimulator
              params={missionParams}
              onChangeParams={setMissionParams}
              isDark={isDark}
              onToggleTheme={() => setIsDark((d) => !d)}
            />
          )}
          {activeTab === 'detection' && (
            <BurnScarLab
              scene={scene}
              onNewScene={() => setSceneSeed((s) => ((s * 1664525 + 1013904223) >>> 0) % 100000)}
              params={detectionParams}
              onChangeParams={setDetectionParams}
              evaluation={detectionEval}
              districtId={missionParams.targetDistrictId}
              isDark={isDark}
              onToggleTheme={() => setIsDark((d) => !d)}
            />
          )}
          {activeTab === 'report' && (
            <EngineeringReport
              isDark={isDark}
              onToggleTheme={() => setIsDark((d) => !d)}
            />
          )}
        </div>
      </main>

      <footer className="mt-8 border-t border-slate-200 py-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
        PARALI-Sat · India Space Lab Cansat &amp; Cubesat Project (2026–27) · Vishant Bhardwaj, SRM Institute of Science and Technology, Delhi-NCR Campus
      </footer>
    </div>
  );
}
