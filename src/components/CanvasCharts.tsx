import React, { useEffect, useRef, useState } from 'react';
import {
  BATTERY_CAPACITY_WH,
  BATTERY_MIN_WH,
  D2R,
  DAY_SEC,
  GMST0,
  GROUND_STATION,
  R2D,
  R_EARTH,
  R_ORBIT,
  RA0_SUN,
  SUN_RATE,
  TargetDistrictId,
  W_EARTH,
  getTargetDistrict,
} from '../simulation/constants';
import {
  CoverageResult,
  EclipseSeasonPoint,
  computeDayDescendingTracks,
  isInEclipse,
  satEcef,
  sunDeclinationRad,
} from '../simulation/orbital';
import { DataBufferResult, LinkBudgetResult, PowerSimulationResult } from '../simulation/budgets';
import {
  NoiseHazeSensitivityResult,
  SizeBracketResult,
  ThresholdSweepPoint,
} from '../simulation/detection';

interface ThemeColors {
  bg: string;
  grid: string;
  text: string;
  muted: string;
  accent: string;
  cyan: string;
  amber: string;
  danger: string;
  ok: string;
  night: string;
}

function useCanvasTheme(isDark: boolean): ThemeColors {
  return isDark
    ? {
        bg: '#0f172a',
        grid: '#1e293b',
        text: '#e2e8f0',
        muted: '#94a3b8',
        accent: '#38bdf8',
        cyan: '#22d3ee',
        amber: '#f59e0b',
        danger: '#f87171',
        ok: '#4ade80',
        night: 'rgba(2, 6, 23, 0.55)',
      }
    : {
        bg: '#f8fafc',
        grid: '#e2e8f0',
        text: '#0f172a',
        muted: '#64748b',
        accent: '#1d4ed8',
        cyan: '#0284c7',
        amber: '#d97706',
        danger: '#dc2626',
        ok: '#15803d',
        night: 'rgba(15, 23, 42, 0.24)',
      };
}

export const GroundTracksCanvas: React.FC<{
  day: number;
  maxTiltDeg: number;
  numSatellites: number;
  districtId: TargetDistrictId;
  isDark: boolean;
}> = ({ day, maxTiltDeg, numSatellites, districtId, isDark }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hoverCoord, setHoverCoord] = useState<string | null>(null);
  const theme = useCanvasTheme(isDark);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    const district = getTargetDistrict(districtId);
    const w = c.width;
    const h = c.height;
    const X = (lon: number) => ((lon - 55) / 45) * w;
    const Y = (lat: number) => h - ((lat - 10) / 35) * h;

    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = theme.grid;
    ctx.fillStyle = theme.muted;
    ctx.font = '11px "Times New Roman", Times, Georgia, serif';
    ctx.lineWidth = 1;

    for (let lon = 60; lon <= 100; lon += 10) {
      const px = X(lon);
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, h);
      ctx.stroke();
      ctx.fillText(`${lon}°E`, px + 4, h - 6);
    }
    for (let lat = 15; lat <= 40; lat += 5) {
      const py = Y(lat);
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(w, py);
      ctx.stroke();
      if (lat % 10 === 5) ctx.fillText(`${lat}°N`, 6, py - 4);
    }

    const tracks = computeDayDescendingTracks(day, maxTiltDeg, numSatellites, districtId);
    for (const seg of tracks) {
      for (const pt of seg) {
        ctx.fillStyle = pt.inReach ? theme.danger : theme.accent;
        const sz = pt.inReach ? 5 : 2.2;
        ctx.fillRect(X(pt.lon) - sz / 2, Y(pt.lat) - sz / 2, sz, sz);
      }
    }

    // Selected District Target
    const sx = X(district.lon);
    const sy = Y(district.lat);
    ctx.fillStyle = theme.danger;
    ctx.beginPath();
    ctx.arc(sx, sy, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = theme.bg;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = theme.text;
    ctx.font = '600 11px "Times New Roman", Times, Georgia, serif';
    ctx.fillText(`${district.shortName} (${district.lat.toFixed(2)}°N, ${district.lon.toFixed(2)}°E)`, sx + 9, sy - 5);

    // Delhi-NCR Ground Station
    const gx = X(GROUND_STATION.lon);
    const gy = Y(GROUND_STATION.lat);
    ctx.fillStyle = theme.ok;
    ctx.fillRect(gx - 5, gy - 5, 10, 10);
    ctx.fillStyle = theme.text;
    ctx.fillText('Delhi-NCR GS', gx + 9, gy + 12);
  }, [day, maxTiltDeg, numSatellites, districtId, theme]);

  return (
    <div className="relative">
      <canvas
        ref={canvasRef}
        width={640}
        height={320}
        data-testid="ground-tracks-canvas"
        className="w-full h-auto rounded-md border border-slate-200 dark:border-slate-800 cursor-crosshair"
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const rx = (e.clientX - rect.left) / rect.width;
          const ry = (e.clientY - rect.top) / rect.height;
          const lon = 55 + rx * 45;
          const lat = 45 - ry * 35;
          setHoverCoord(`${lat.toFixed(2)}°N, ${lon.toFixed(2)}°E`);
        }}
        onMouseLeave={() => setHoverCoord(null)}
      />
      {hoverCoord && (
        <div className="pointer-events-none absolute top-2 right-2 rounded bg-slate-900/85 px-2 py-0.5 text-[11px] font-mono text-white">
          {hoverCoord}
        </div>
      )}
    </div>
  );
};

export const LiveOrbitCanvas: React.FC<{
  day: number;
  timeOfDaySec: number;
  maxTiltDeg: number;
  numSatellites: number;
  districtId: TargetDistrictId;
  isDark: boolean;
}> = ({ day, timeOfDaySec, maxTiltDeg, numSatellites, districtId, isDark }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const theme = useCanvasTheme(isDark);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    const district = getTargetDistrict(districtId);
    const w = c.width;
    const h = c.height;
    const t = day * DAY_SEC + timeOfDaySec;
    const X = (lon: number) => ((lon + 180) / 360) * w;
    const Y = (lat: number) => ((90 - lat) / 180) * h;

    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, w, h);

    // Night shadow mask
    const dec = sunDeclinationRad(t);
    const lonS = ((((RA0_SUN + SUN_RATE * t - (GMST0 + W_EARTH * t)) * R2D) % 360) + 540) % 360 - 180;
    ctx.fillStyle = theme.night;
    for (let px = 0; px < w; px += 4) {
      const lo = (px / w) * 360 - 180;
      const latTerm = Math.atan(-Math.cos((lo - lonS) * D2R) / Math.tan(dec)) * R2D;
      const yTerm = Y(latTerm);
      if (dec < 0) {
        ctx.fillRect(px, 0, 4, Math.max(0, yTerm));
      } else {
        ctx.fillRect(px, Math.max(0, yTerm), 4, h - Math.max(0, yTerm));
      }
    }

    // Lat/Lon grid
    ctx.strokeStyle = theme.grid;
    ctx.fillStyle = theme.muted;
    ctx.font = '11px "Times New Roman", Times, Georgia, serif';
    ctx.lineWidth = 1;
    for (let lo = -150; lo <= 150; lo += 30) {
      const px = X(lo);
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, h);
      ctx.stroke();
      ctx.fillText(`${lo}°`, px + 2, h - 5);
    }
    for (let la = -60; la <= 60; la += 30) {
      const py = Y(la);
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(w, py);
      ctx.stroke();
      ctx.fillText(`${la}°`, 4, py - 3);
    }

    // Simplified regional coastline context
    ctx.strokeStyle = isDark ? 'rgba(148,163,184,0.22)' : 'rgba(100,116,139,0.25)';
    ctx.lineWidth = 1.2;
    const indiaCoast: Array<[number, number]> = [
      [68.5, 23.7], [72.6, 21.0], [74.0, 15.0], [77.5, 8.1], [80.3, 13.1], [85.0, 19.5], [89.0, 22.0], [92.0, 22.0],
      [95.0, 28.0], [88.0, 27.5], [81.0, 30.0], [77.0, 34.5], [74.0, 34.0], [70.5, 28.5], [68.5, 23.7],
    ];
    ctx.beginPath();
    indiaCoast.forEach(([lo, la], idx) => {
      if (idx === 0) ctx.moveTo(X(lo), Y(la));
      else ctx.lineTo(X(lo), Y(la));
    });
    ctx.stroke();

    // Selected District & Ground Station
    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.arc(X(district.lon), Y(district.lat), 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = theme.text;
    ctx.font = '600 11px "Times New Roman", Times, Georgia, serif';
    ctx.fillText(district.shortName, X(district.lon) + 7, Y(district.lat) - 5);

    ctx.fillStyle = theme.ok;
    ctx.fillRect(X(GROUND_STATION.lon) - 3.5, Y(GROUND_STATION.lat) - 3.5, 7, 7);

    // Satellites & sensor reach circles
    const sinRatio = Math.min(1, (R_ORBIT / R_EARTH) * Math.sin(maxTiltDeg * D2R));
    const gammaDeg = (Math.asin(sinRatio) - maxTiltDeg * D2R) * R2D;

    for (let k = 0; k < numSatellites; k++) {
      const u0 = (2 * Math.PI * k) / numSatellites;
      let prevLon: number | null = null;
      ctx.strokeStyle = k === 0 ? theme.danger : theme.amber;
      ctx.lineWidth = k === 0 ? 1.8 : 1.2;
      ctx.beginPath();
      for (let s = 2400; s >= 0; s -= 30) {
        const p = satEcef(t - s, u0);
        const lo = Math.atan2(p[1], p[0]) * R2D;
        const la = Math.asin(p[2] / R_ORBIT) * R2D;
        if (prevLon === null || Math.abs(lo - prevLon) > 180) {
          ctx.moveTo(X(lo), Y(la));
        } else {
          ctx.lineTo(X(lo), Y(la));
        }
        prevLon = lo;
      }
      ctx.stroke();

      const p = satEcef(t, u0);
      const lo = Math.atan2(p[1], p[0]) * R2D;
      const la = Math.asin(p[2] / R_ORBIT) * R2D;
      const inEcl = isInEclipse(t, u0);

      ctx.fillStyle = k === 0 ? theme.danger : theme.amber;
      ctx.beginPath();
      ctx.arc(X(lo), Y(la), k === 0 ? 5.5 : 4, 0, Math.PI * 2);
      ctx.fill();

      // Reach ellipse
      ctx.strokeStyle = k === 0 ? 'rgba(220, 38, 38, 0.78)' : 'rgba(217, 119, 6, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(X(lo), Y(la), (gammaDeg * w) / 360, (gammaDeg * h) / 180, 0, 0, Math.PI * 2);
      ctx.stroke();

      if (k === 0) {
        ctx.fillStyle = theme.text;
        ctx.font = '500 10px "Times New Roman", Times, Georgia, serif';
        ctx.fillText(`SAT-1 (${inEcl ? 'ECL' : 'SUN'})`, X(lo) + 8, Y(la) + 3);
      }
    }
  }, [day, timeOfDaySec, maxTiltDeg, numSatellites, districtId, theme, isDark]);

  return (
    <canvas
      ref={canvasRef}
      width={900}
      height={360}
      data-testid="live-orbit-canvas"
      className="w-full h-auto rounded-md border border-slate-200 dark:border-slate-800"
    />
  );
};

export const BatteryProfileCanvas: React.FC<{
  power: PowerSimulationResult;
  isDark: boolean;
}> = ({ power, isDark }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hoverInfo, setHoverInfo] = useState<string | null>(null);
  const theme = useCanvasTheme(isDark);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    const w = c.width;
    const h = c.height;
    const padL = 38;
    const padR = 14;
    const padB = 22;
    const padT = 14;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const Y = (e: number) => padT + ((40.5 - Math.max(30, e)) / 10.5) * plotH;

    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = theme.grid;
    ctx.fillStyle = theme.muted;
    ctx.font = '11px "Times New Roman", Times, Georgia, serif';
    ctx.lineWidth = 1;

    [30, 32, 34, 36, 38, 40].forEach((wh) => {
      const py = Y(wh);
      ctx.beginPath();
      ctx.moveTo(padL, py);
      ctx.lineTo(w - padR, py);
      ctx.stroke();
      ctx.fillText(`${wh}`, 6, py + 4);
    });

    [0, 6, 12, 18, 24].forEach((hh) => {
      const px = padL + (hh / 24) * plotW;
      ctx.fillText(`${hh}h`, px - 8, h - 5);
    });

    // 20% DoD limit line (32 Wh)
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = theme.danger;
    ctx.beginPath();
    ctx.moveTo(padL, Y(BATTERY_MIN_WH));
    ctx.lineTo(w - padR, Y(BATTERY_MIN_WH));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = theme.danger;
    ctx.fillText('20% DoD floor (32 Wh)', padL + 8, Y(BATTERY_MIN_WH) - 5);

    const drawSeries = (arr: number[], color: string, dashed = false) => {
      ctx.save();
      if (dashed) ctx.setLineDash([4, 3]);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < arr.length; i += 6) {
        const px = padL + (i / arr.length) * plotW;
        const py = Y(arr[i]);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    };

    drawSeries(power.stressSoc, theme.danger, false);
    drawSeries(power.deratedSoc, theme.amber, true);
    drawSeries(power.nominalSoc, theme.accent, false);
  }, [power, theme]);

  return (
    <div className="relative">
      <canvas
        ref={canvasRef}
        width={640}
        height={260}
        data-testid="battery-profile-canvas"
        className="w-full h-auto rounded-md border border-slate-200 dark:border-slate-800 cursor-crosshair"
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const rel = Math.max(0, Math.min(1, (e.clientX - rect.left - 24) / (rect.width - 32)));
          const idx = Math.min(power.nominalSoc.length - 1, Math.floor(rel * power.nominalSoc.length));
          const hr = (rel * 24).toFixed(1);
          setHoverInfo(
            `T+${hr}h · Nom ${power.nominalSoc[idx].toFixed(2)} Wh · Der ${power.deratedSoc[idx].toFixed(2)} Wh · Str ${power.stressSoc[idx].toFixed(2)} Wh`
          );
        }}
        onMouseLeave={() => setHoverInfo(null)}
      />
      <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-4 bg-blue-700 dark:bg-sky-400" />
          Nominal ({power.nominalMaxDischargeWh.toFixed(2)} Wh max drop)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-amber-600 dark:border-amber-400" />
          Derated ({power.deratedMaxDischargeWh.toFixed(2)} Wh)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-4 bg-red-600 dark:bg-red-400" />
          Stress TX ({power.stressMaxDischargeWh.toFixed(2)} Wh / {BATTERY_CAPACITY_WH} Wh)
        </span>
      </div>
      {hoverInfo && (
        <div className="pointer-events-none absolute top-2 right-2 rounded bg-slate-900/90 px-2 py-0.5 text-[11px] font-mono text-white">
          {hoverInfo}
        </div>
      )}
    </div>
  );
};

export const DataBufferCanvas: React.FC<{
  buffer: DataBufferResult;
  isDark: boolean;
}> = ({ buffer, isDark }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hoverInfo, setHoverInfo] = useState<string | null>(null);
  const theme = useCanvasTheme(isDark);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    const w = c.width;
    const h = c.height;
    const padL = 42;
    const padR = 14;
    const padT = 14;
    const padB = 22;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const maxMB = Math.max(110, buffer.producedMB * 1.1);
    const Y = (mb: number) => padT + ((maxMB - mb) / maxMB) * plotH;

    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = theme.grid;
    ctx.fillStyle = theme.muted;
    ctx.font = '11px "Times New Roman", Times, Georgia, serif';

    [0, 0.25, 0.5, 0.75, 1].forEach((f) => {
      const val = Math.round(f * maxMB);
      const py = Y(val);
      ctx.beginPath();
      ctx.moveTo(padL, py);
      ctx.lineTo(w - padR, py);
      ctx.stroke();
      ctx.fillText(`${val}`, 6, py + 4);
    });

    [0, 6, 12, 18, 24].forEach((hh) => {
      const px = padL + (hh / 24) * plotW;
      ctx.fillText(`${hh}h`, px - 8, h - 5);
    });

    const drawCurve = (arr: number[], color: string, dashed = false) => {
      ctx.save();
      if (dashed) ctx.setLineDash([4, 3]);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < arr.length; i += 6) {
        const px = padL + (i / arr.length) * plotW;
        const py = Y(arr[i]);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    };

    drawCurve(buffer.practical10BufferMB, theme.danger, true);
    drawCurve(buffer.briefBufferMB, theme.muted, true);
    drawCurve(buffer.activeBufferMB, theme.accent, false);
  }, [buffer, theme]);

  return (
    <div className="relative">
      <canvas
        ref={canvasRef}
        width={640}
        height={240}
        data-testid="data-buffer-canvas"
        className="w-full h-auto rounded-md border border-slate-200 dark:border-slate-800 cursor-crosshair"
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const rel = Math.max(0, Math.min(1, (e.clientX - rect.left - 24) / (rect.width - 32)));
          const idx = Math.min(buffer.activeBufferMB.length - 1, Math.floor(rel * buffer.activeBufferMB.length));
          const hr = (rel * 24).toFixed(1);
          setHoverInfo(
            `T+${hr}h · Active ${buffer.activeBufferMB[idx].toFixed(0)} MB · Brief ${buffer.briefBufferMB[idx].toFixed(0)} MB · 10° ${buffer.practical10BufferMB[idx].toFixed(0)} MB`
          );
        }}
        onMouseLeave={() => setHoverInfo(null)}
      />
      <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-4 bg-blue-700 dark:bg-sky-400" />
          Selected mask ({buffer.timeToEmptyHours !== null ? `${buffer.timeToEmptyHours.toFixed(1)}h to empty` : '> 24h'})
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-slate-500" />
          0° Brief ({buffer.briefTimeToEmptyHours !== null ? `${buffer.briefTimeToEmptyHours.toFixed(1)}h` : '> 24h'})
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-red-600 dark:border-red-400" />
          10° Mask ({buffer.practical10TimeToEmptyHours !== null ? `${buffer.practical10TimeToEmptyHours.toFixed(1)}h` : '> 24h'})
        </span>
      </div>
      {hoverInfo && (
        <div className="pointer-events-none absolute top-2 right-2 rounded bg-slate-900/90 px-2 py-0.5 text-[11px] font-mono text-white">
          {hoverInfo}
        </div>
      )}
    </div>
  );
};

export const SeasonLooksCanvas: React.FC<{
  coverage: CoverageResult;
  selectedDay: number;
  isDark: boolean;
}> = ({ coverage, selectedDay, isDark }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const theme = useCanvasTheme(isDark);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    const w = c.width;
    const h = c.height;
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, w, h);

    const bw = w / coverage.dailyCounts.length;
    const maxCnt = Math.max(2, ...coverage.dailyCounts);

    coverage.dailyCounts.forEach((cnt, idx) => {
      const isSel = idx === selectedDay;
      ctx.fillStyle = isSel
        ? theme.danger
        : cnt > 0
          ? theme.accent
          : theme.grid;
      const bh = cnt > 0 ? Math.max(10, ((cnt / maxCnt) * (h - 32))) : 4;
      ctx.fillRect(idx * bw + 1.5, h - 18 - bh, Math.max(2, bw - 3), bh);
    });

    ctx.fillStyle = theme.muted;
    ctx.font = '11px "Times New Roman", Times, Georgia, serif';
    [0, 10, 20, 30, 40].forEach((d) => {
      ctx.fillText(`Day ${d}`, d * bw + 2, h - 4);
    });
  }, [coverage, selectedDay, theme]);

  return (
    <canvas
      ref={canvasRef}
      width={900}
      height={120}
      data-testid="season-looks-canvas"
      className="w-full h-auto rounded-md border border-slate-200 dark:border-slate-800"
    />
  );
};

export const EclipseSeasonCanvas: React.FC<{
  season: EclipseSeasonPoint[];
  isDark: boolean;
}> = ({ season, isDark }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const theme = useCanvasTheme(isDark);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    const w = c.width;
    const h = c.height;
    const padL = 38;
    const padR = 38;
    const padT = 14;
    const padB = 22;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const YEcl = (m: number) => padT + ((37 - m) / 7) * plotH; // 30..37 min
    const YBeta = (b: number) => padT + ((28 - b) / 8) * plotH; // 20..28 deg

    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = theme.grid;
    ctx.fillStyle = theme.muted;
    ctx.font = '10px "Times New Roman", Times, Georgia, serif';

    [30, 32, 34, 36].forEach((m) => {
      const py = YEcl(m);
      ctx.beginPath();
      ctx.moveTo(padL, py);
      ctx.lineTo(w - padR, py);
      ctx.stroke();
      ctx.fillText(`${m}m`, 4, py + 3);
    });
    [20, 22, 24, 26, 28].forEach((b) => {
      ctx.fillText(`${b}°`, w - padR + 6, YBeta(b) + 3);
    });
    [0, 15, 30, 45].forEach((d) => {
      ctx.fillText(`d${d}`, padL + (d / 46) * plotW - 6, h - 5);
    });

    // Brief worst case 35.7 min
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = theme.danger;
    ctx.beginPath();
    ctx.moveTo(padL, YEcl(35.7));
    ctx.lineTo(w - padR, YEcl(35.7));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = theme.danger;
    ctx.fillText('Brief max (35.7m)', padL + 8, YEcl(35.7) - 4);

    // Beta angle line
    ctx.strokeStyle = theme.ok;
    ctx.lineWidth = 2;
    ctx.beginPath();
    season.forEach((pt, i) => {
      const px = padL + (pt.day / 46) * plotW;
      const py = YBeta(pt.betaDeg);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();

    // Simulated eclipse points
    ctx.fillStyle = theme.accent;
    season.forEach((pt) => {
      const px = padL + (pt.day / 46) * plotW;
      const py = YEcl(pt.eclipseMin);
      ctx.beginPath();
      ctx.arc(px, py, 2.5, 0, Math.PI * 2);
      ctx.fill();
    });
  }, [season, theme]);

  return (
    <canvas
      ref={canvasRef}
      width={640}
      height={200}
      data-testid="eclipse-season-canvas"
      className="w-full h-auto rounded-md border border-slate-200 dark:border-slate-800"
    />
  );
};

export const LinkBudgetCanvas: React.FC<{
  link: LinkBudgetResult;
  isDark: boolean;
}> = ({ link, isDark }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hoverInfo, setHoverInfo] = useState<string | null>(null);
  const theme = useCanvasTheme(isDark);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    const w = c.width;
    const h = c.height;
    const padL = 42;
    const padR = 14;
    const padT = 14;
    const padB = 22;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const Y = (db: number) => padT + ((25 - db) / 30) * plotH;
    const X = (el: number) => padL + (el / 90) * plotW;

    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = theme.grid;
    ctx.fillStyle = theme.muted;
    ctx.font = '10px "Times New Roman", Times, Georgia, serif';
    [-5, 0, 5, 10, 15, 20, 25].forEach((m) => {
      const py = Y(m);
      ctx.beginPath();
      ctx.moveTo(padL, py);
      ctx.lineTo(w - padR, py);
      ctx.stroke();
      ctx.fillText(`${m}dB`, 4, py + 3);
    });
    [0, 10, 30, 60, 90].forEach((e) => {
      ctx.fillText(`${e}°`, X(e) - 6, h - 5);
    });

    // 0 dB closure line
    ctx.strokeStyle = theme.danger;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(padL, Y(0));
    ctx.lineTo(w - padR, Y(0));
    ctx.stroke();

    // 10 deg marker
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = theme.amber;
    ctx.beginPath();
    ctx.moveTo(X(10), padT);
    ctx.lineTo(X(10), h - padB);
    ctx.stroke();
    ctx.setLineDash([]);

    // Link margin curve
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    link.curve.forEach((pt, idx) => {
      const px = X(pt.elevationDeg);
      const py = Y(Math.max(-5, Math.min(25, pt.marginDb)));
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
  }, [link, theme]);

  return (
    <div className="relative">
      <canvas
        ref={canvasRef}
        width={640}
        height={210}
        data-testid="link-budget-canvas"
        className="w-full h-auto rounded-md border border-slate-200 dark:border-slate-800 cursor-crosshair"
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const rel = Math.max(0, Math.min(1, (e.clientX - rect.left - 24) / (rect.width - 32)));
          const idx = Math.min(link.curve.length - 1, Math.floor(rel * link.curve.length));
          const pt = link.curve[idx];
          if (pt) {
            setHoverInfo(`El ${pt.elevationDeg}° · ${pt.marginDb.toFixed(1)} dB · ${pt.slantRangeKm.toFixed(0)} km`);
          }
        }}
        onMouseLeave={() => setHoverInfo(null)}
      />
      {hoverInfo && (
        <div className="pointer-events-none absolute top-2 right-2 rounded bg-slate-900/90 px-2 py-0.5 text-[11px] font-mono text-white">
          {hoverInfo}
        </div>
      )}
    </div>
  );
};

export const CameraTradeoffCanvas: React.FC<{
  focalLengthMm: number;
  pixelPitchUm: number;
  isDark: boolean;
}> = ({ focalLengthMm, pixelPitchUm, isDark }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hoverInfo, setHoverInfo] = useState<string | null>(null);
  const theme = useCanvasTheme(isDark);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    const w = c.width;
    const h = c.height;
    const padL = 40;
    const padR = 46;
    const padT = 14;
    const padB = 22;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const X = (f: number) => padL + ((f - 50) / 250) * plotW;
    const YGsd = (g: number) => padT + ((60 - Math.min(60, g)) / 60) * plotH;

    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = theme.grid;
    ctx.fillStyle = theme.muted;
    ctx.font = '10px "Times New Roman", Times, Georgia, serif';
    [10, 20, 30, 40, 50].forEach((g) => {
      const py = YGsd(g);
      ctx.beginPath();
      ctx.moveTo(padL, py);
      ctx.lineTo(w - padR, py);
      ctx.stroke();
      ctx.fillText(`${g}m`, 6, py + 3);
      ctx.fillText(`${Math.round(g * 4.096)}km`, w - padR + 4, py + 3);
    });
    [50, 100, 150, 200, 250, 300].forEach((f) => {
      ctx.fillText(`${f}`, X(f) - 10, h - 5);
    });

    // 20 m requirement line
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = theme.danger;
    ctx.beginPath();
    ctx.moveTo(padL, YGsd(20));
    ctx.lineTo(w - padR, YGsd(20));
    ctx.stroke();
    ctx.setLineDash([]);

    // Active focal length marker
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = theme.amber;
    ctx.beginPath();
    ctx.moveTo(X(focalLengthMm), padT);
    ctx.lineTo(X(focalLengthMm), h - padB);
    ctx.stroke();
    ctx.setLineDash([]);

    // GSD curve
    ctx.strokeStyle = theme.ok;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let f = 50; f <= 300; f += 5) {
      const g = (500e3 * (pixelPitchUm * 1e-6)) / (f / 1000);
      const px = X(f);
      const py = YGsd(g);
      if (f === 50) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }, [focalLengthMm, pixelPitchUm, theme]);

  return (
    <div className="relative">
      <canvas
        ref={canvasRef}
        width={640}
        height={200}
        data-testid="camera-tradeoff-canvas"
        className="w-full h-auto rounded-md border border-slate-200 dark:border-slate-800 cursor-crosshair"
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const rel = Math.max(0, Math.min(1, (e.clientX - rect.left - 24) / (rect.width - 52)));
          const f = Math.round((50 + rel * 250) / 5) * 5;
          const g = (500e3 * (pixelPitchUm * 1e-6)) / (f / 1000);
          setHoverInfo(`f = ${f} mm · GSD ${g.toFixed(1)} m · Swath ${(g * 4.096).toFixed(0)} km`);
        }}
        onMouseLeave={() => setHoverInfo(null)}
      />
      {hoverInfo && (
        <div className="pointer-events-none absolute top-2 right-2 rounded bg-slate-900/90 px-2 py-0.5 text-[11px] font-mono text-white">
          {hoverInfo}
        </div>
      )}
    </div>
  );
};

export const ThresholdSweepCanvas: React.FC<{
  sweep: ThresholdSweepPoint[];
  activeTd: number;
  isDark: boolean;
}> = ({ sweep, activeTd, isDark }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const theme = useCanvasTheme(isDark);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    const w = c.width;
    const h = c.height;
    const padL = 38;
    const padR = 14;
    const padT = 14;
    const padB = 22;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const X = (td: number) => padL + ((td - 0.02) / 0.14) * plotW;
    const Y = (pct: number) => padT + ((100 - pct) / 100) * plotH;

    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = theme.grid;
    ctx.fillStyle = theme.muted;
    ctx.font = '10px "Times New Roman", Times, Georgia, serif';
    [0, 25, 50, 75, 100].forEach((p) => {
      const py = Y(p);
      ctx.beginPath();
      ctx.moveTo(padL, py);
      ctx.lineTo(w - padR, py);
      ctx.stroke();
      ctx.fillText(`${p}%`, 4, py + 3);
    });
    sweep.forEach((pt) => {
      ctx.fillText(pt.td.toFixed(2), X(pt.td) - 10, h - 5);
    });

    // Active Td marker
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = theme.text;
    ctx.beginPath();
    ctx.moveTo(X(activeTd), padT);
    ctx.lineTo(X(activeTd), h - padB);
    ctx.stroke();
    ctx.setLineDash([]);

    const plot = (pick: (p: ThresholdSweepPoint) => number, color: string) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      sweep.forEach((pt, idx) => {
        const px = X(pt.td);
        const py = Y(pick(pt));
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
    };

    plot((p) => p.precisionPct, theme.amber);
    plot((p) => p.recallPct, theme.accent);
    plot((p) => p.f1Score, theme.ok);
  }, [sweep, activeTd, theme]);

  return (
    <div>
      <canvas
        ref={canvasRef}
        width={640}
        height={210}
        data-testid="threshold-sweep-canvas"
        className="w-full h-auto rounded-md border border-slate-200 dark:border-slate-800"
      />
      <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-600 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-4 bg-blue-700 dark:bg-sky-400" />
          Recall
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-4 bg-amber-600 dark:bg-amber-400" />
          Precision
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-4 bg-emerald-700 dark:bg-emerald-400" />
          F1 Score
        </span>
      </div>
    </div>
  );
};

/* Figure 6.1: Interactive Off-Nadir Imaging Geometry Cross-Section */
export const ImagingGeometryCanvas: React.FC<{
  maxTiltDeg: number;
  frameWidthKm: number;
  corridorSphericalKm: number;
  isDark: boolean;
}> = ({ maxTiltDeg, frameWidthKm, corridorSphericalKm, isDark }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const theme = useCanvasTheme(isDark);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    const w = c.width;
    const h = c.height;
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, w, h);

    const cx = w / 2;
    const satY = 30;
    const groundY = h - 42;
    const maxPxReach = 185;
    const reachPx = Math.max(4, (Math.min(40, maxTiltDeg) / 40) * maxPxReach);
    const swathHalfPx = Math.max(8, Math.min(70, (frameWidthKm / 466) * maxPxReach * 0.6));

    // Curved Earth arc
    ctx.fillStyle = isDark ? 'rgba(34, 197, 94, 0.14)' : 'rgba(21, 128, 61, 0.12)';
    ctx.strokeStyle = theme.ok;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(20, groundY + 18);
    ctx.quadraticCurveTo(cx, groundY - 12, w - 20, groundY + 18);
    ctx.lineTo(w - 20, h);
    ctx.lineTo(20, h);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(20, groundY + 18);
    ctx.quadraticCurveTo(cx, groundY - 12, w - 20, groundY + 18);
    ctx.stroke();

    // Access corridor cone shading
    if (maxTiltDeg > 0) {
      ctx.fillStyle = isDark ? 'rgba(248, 113, 113, 0.14)' : 'rgba(220, 38, 38, 0.1)';
      ctx.beginPath();
      ctx.moveTo(cx, satY);
      ctx.lineTo(cx - reachPx, groundY + 5);
      ctx.lineTo(cx + reachPx, groundY + 5);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = theme.danger;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(cx, satY);
      ctx.lineTo(cx - reachPx, groundY + 5);
      ctx.moveTo(cx, satY);
      ctx.lineTo(cx + reachPx, groundY + 5);
      ctx.stroke();
    }

    // Nadir centerline
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = theme.muted;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx, satY);
    ctx.lineTo(cx, groundY + 3);
    ctx.stroke();
    ctx.setLineDash([]);

    // Nadir swath bar
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - swathHalfPx, groundY + 3);
    ctx.lineTo(cx + swathHalfPx, groundY + 3);
    ctx.stroke();

    // CubeSat node
    ctx.fillStyle = theme.accent;
    ctx.fillRect(cx - 8, satY - 6, 16, 12);

    ctx.fillStyle = theme.text;
    ctx.font = '600 11px "Times New Roman", Times, Georgia, serif';
    ctx.fillText('CubeSat (h = 500 km)', cx + 14, satY + 3);
    ctx.fillStyle = theme.danger;
    ctx.fillText(`±${maxTiltDeg}° slew`, cx + 8, satY + 46);

    ctx.fillStyle = theme.accent;
    ctx.textAlign = 'center';
    ctx.fillText(`Nadir Swath ${frameWidthKm.toFixed(0)} km`, cx, groundY - 8);
    ctx.fillStyle = theme.text;
    ctx.fillText(`Access Corridor ≈ ${corridorSphericalKm.toFixed(0)} km`, cx, h - 10);
    ctx.textAlign = 'left';
  }, [maxTiltDeg, frameWidthKm, corridorSphericalKm, theme, isDark]);

  return (
    <canvas
      ref={canvasRef}
      width={640}
      height={200}
      data-testid="imaging-geometry-canvas"
      className="w-full h-auto rounded-md border border-slate-200 dark:border-slate-800"
    />
  );
};

/* Figure 8.3: Constellation Revisit Gap Bar Chart */
export const ConstellationRevisitCanvas: React.FC<{
  matrix: Array<{
    tilt: number;
    cols: Array<{ sats: number; looks: number; meanDays: number; maxDays: number }>;
  }>;
  activeTilt: number;
  activeSats: number;
  isDark: boolean;
}> = ({ matrix, activeTilt, activeSats, isDark }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const theme = useCanvasTheme(isDark);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    const w = c.width;
    const h = c.height;
    const padL = 36;
    const padR = 12;
    const padT = 14;
    const padB = 24;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const maxDays = 13;
    const Y = (d: number) => padT + ((maxDays - Math.min(maxDays, d)) / maxDays) * plotH;

    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = theme.grid;
    ctx.fillStyle = theme.muted;
    ctx.font = '10px "Times New Roman", Times, Georgia, serif';
    [0, 3, 6, 9, 12].forEach((d) => {
      const py = Y(d);
      ctx.beginPath();
      ctx.moveTo(padL, py);
      ctx.lineTo(w - padR, py);
      ctx.stroke();
      ctx.fillText(`${d}d`, 6, py + 3);
    });

    // 1.0 d daily threshold & 5.0 d R1 target
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = theme.ok;
    ctx.beginPath();
    ctx.moveTo(padL, Y(1));
    ctx.lineTo(w - padR, Y(1));
    ctx.stroke();

    ctx.strokeStyle = theme.danger;
    ctx.beginPath();
    ctx.moveTo(padL, Y(5));
    ctx.lineTo(w - padR, Y(5));
    ctx.stroke();
    ctx.setLineDash([]);

    const satGroups = [1, 2, 3, 6];
    const groupW = plotW / satGroups.length;
    const barColors = [theme.muted, theme.amber, theme.ok]; // 10°, 25°, 35°

    satGroups.forEach((sats, gIdx) => {
      const gx = padL + gIdx * groupW;
      const bw = Math.min(24, (groupW - 24) / 3);
      const startX = gx + (groupW - bw * 3 - 8) / 2;

      matrix.forEach((row, rIdx) => {
        const col = row.cols.find((cl) => cl.sats === sats);
        if (!col) return;
        const val = col.meanDays;
        const bx = startX + rIdx * (bw + 4);
        const by = Y(val);
        const bh = Y(0) - by;
        const isCurrent = row.tilt === activeTilt && sats === activeSats;

        ctx.fillStyle = barColors[rIdx];
        ctx.fillRect(bx, by, bw, bh);
        if (isCurrent) {
          ctx.strokeStyle = theme.text;
          ctx.lineWidth = 2;
          ctx.strokeRect(bx, by, bw, bh);
        }
      });

      ctx.fillStyle = theme.muted;
      ctx.textAlign = 'center';
      ctx.fillText(`${sats} sat${sats > 1 ? 's' : ''}`, gx + groupW / 2, h - 6);
      ctx.textAlign = 'left';
    });
  }, [matrix, activeTilt, activeSats, theme]);

  return (
    <div>
      <canvas
        ref={canvasRef}
        width={640}
        height={180}
        data-testid="constellation-revisit-canvas"
        className="w-full h-auto rounded-md border border-slate-200 dark:border-slate-800"
      />
      <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-600 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-xs bg-slate-500" />
          ±10° slew
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-xs bg-amber-600 dark:bg-amber-500" />
          ±25° slew
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-xs bg-emerald-700 dark:bg-emerald-400" />
          ±35° slew
        </span>
        <span className="font-mono text-red-700 dark:text-red-400">--- 5.0d R1 target</span>
        <span className="font-mono text-emerald-700 dark:text-emerald-400">--- 1.0d daily</span>
      </div>
    </div>
  );
};

/* Figure 8.4: Daily Energy Breakdown Horizontal Bar Chart */
export const EnergyBreakdownCanvas: React.FC<{
  power: PowerSimulationResult;
  isDark: boolean;
}> = ({ power, isDark }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const theme = useCanvasTheme(isDark);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    const w = c.width;
    const h = c.height;
    const padL = 98;
    const padR = 54;
    const padT = 12;
    const padB = 22;
    const plotW = w - padL - padR;
    const maxWh = Math.max(240, power.generatedWh * 1.15, power.usedWithMarginWh * 1.15);
    const X = (wh: number) => padL + (wh / maxWh) * plotW;

    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = theme.grid;
    ctx.fillStyle = theme.muted;
    ctx.font = '10px "Times New Roman", Times, Georgia, serif';
    [0, 50, 100, 150, 200].forEach((wh) => {
      const px = X(wh);
      ctx.beginPath();
      ctx.moveTo(px, padT);
      ctx.lineTo(px, h - padB);
      ctx.stroke();
      ctx.fillText(`${wh}`, px - 8, h - 6);
    });

    const barH = 22;
    const rowsY = [16, 48, 80];
    const labels = ['Used (stacked)', 'Used + 20%', 'Generated'];
    labels.forEach((lbl, i) => {
      ctx.fillStyle = theme.text;
      ctx.font = '500 11px "Times New Roman", Times, Georgia, serif';
      ctx.fillText(lbl, 8, rowsY[i] + 15);
    });

    // Stacked Used bar: always-on, camera, S-band, UHF
    const segs = [
      { wh: power.breakdown.alwaysOnWh, color: theme.accent },
      { wh: power.breakdown.cameraWh, color: theme.ok },
      { wh: power.breakdown.sbandWh, color: theme.danger },
      { wh: power.breakdown.uhfWh, color: theme.amber },
    ];
    let curX = padL;
    segs.forEach((sg) => {
      const segW = (sg.wh / maxWh) * plotW;
      ctx.fillStyle = sg.color;
      ctx.fillRect(curX, rowsY[0], Math.max(1, segW), barH);
      curX += segW;
    });
    ctx.fillStyle = theme.text;
    ctx.font = '600 11px "Times New Roman", Times, Georgia, serif';
    ctx.fillText(`${power.usedWh.toFixed(1)} Wh`, curX + 6, rowsY[0] + 15);

    // Used + 20% margin
    const mW = (power.usedWithMarginWh / maxWh) * plotW;
    ctx.fillStyle = theme.muted;
    ctx.fillRect(padL, rowsY[1], mW, barH);
    ctx.fillStyle = theme.text;
    ctx.fillText(`${power.usedWithMarginWh.toFixed(1)} Wh`, padL + mW + 6, rowsY[1] + 15);

    // Generated bar
    const gW = (power.generatedWh / maxWh) * plotW;
    ctx.fillStyle = theme.ok;
    ctx.fillRect(padL, rowsY[2], gW, barH);
    ctx.fillStyle = theme.text;
    ctx.fillText(`${power.generatedWh.toFixed(1)} Wh`, padL + gW + 6, rowsY[2] + 15);
  }, [power, theme]);

  return (
    <div>
      <canvas
        ref={canvasRef}
        width={640}
        height={130}
        data-testid="energy-breakdown-canvas"
        className="w-full h-auto rounded-md border border-slate-200 dark:border-slate-800"
      />
      <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-600 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-xs bg-blue-700 dark:bg-sky-400" />
          Always-on ({power.breakdown.alwaysOnWh.toFixed(1)} Wh)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-xs bg-emerald-700 dark:bg-emerald-400" />
          Camera ({power.breakdown.cameraWh.toFixed(2)} Wh)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-xs bg-red-600 dark:bg-red-400" />
          S-Band TX ({power.breakdown.sbandWh.toFixed(2)} Wh)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-xs bg-amber-600 dark:bg-amber-400" />
          UHF TX ({power.breakdown.uhfWh.toFixed(2)} Wh)
        </span>
      </div>
    </div>
  );
};

/* Figure 8.8: Field Size Bars & Noise/Haze Recall Sensitivity */
export const DetectionSensitivityCanvas: React.FC<{
  sizeBrackets: SizeBracketResult[];
  sensitivity: NoiseHazeSensitivityResult;
  activeNoiseSigma: number;
  activeHazeDiff: number;
  isDark: boolean;
}> = ({ sizeBrackets, sensitivity, activeNoiseSigma, activeHazeDiff, isDark }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const theme = useCanvasTheme(isDark);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    const w = c.width;
    const h = c.height;
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, w, h);

    // Split into left half (field size bars) and right half (noise/haze decay)
    const midX = w * 0.46;
    const padL = 34;
    const padT = 22;
    const padB = 24;
    const leftW = midX - padL - 18;
    const plotH = h - padT - padB;
    const Y = (pct: number) => padT + ((100 - Math.max(0, Math.min(100, pct))) / 100) * plotH;

    // Divider line
    ctx.strokeStyle = theme.grid;
    ctx.beginPath();
    ctx.moveTo(midX, 8);
    ctx.lineTo(midX, h - 8);
    ctx.stroke();

    // Left: Field size recall vs false alarm
    ctx.fillStyle = theme.text;
    ctx.font = '600 10px "Times New Roman", Times, Georgia, serif';
    ctx.fillText('By Field Size (Recall vs False Alarm)', padL, 13);

    ctx.font = '10px "Times New Roman", Times, Georgia, serif';
    ctx.fillStyle = theme.muted;
    [0, 50, 100].forEach((p) => {
      const py = Y(p);
      ctx.beginPath();
      ctx.moveTo(padL, py);
      ctx.lineTo(midX - 16, py);
      ctx.strokeStyle = theme.grid;
      ctx.stroke();
      ctx.fillText(`${p}%`, 4, py + 3);
    });

    const grpW = leftW / Math.max(1, sizeBrackets.length);
    sizeBrackets.forEach((b, idx) => {
      const gx = padL + idx * grpW;
      const bw = Math.min(18, (grpW - 10) / 2);
      const rec = b.recallPct ?? 0;
      const fa = b.falseAlarmPct ?? 0;
      ctx.fillStyle = theme.accent;
      ctx.fillRect(gx + 6, Y(rec), bw, Y(0) - Y(rec));
      ctx.fillStyle = theme.danger;
      ctx.fillRect(gx + 6 + bw + 2, Y(fa), bw, Y(0) - Y(fa));
      ctx.fillStyle = theme.muted;
      const shortLbl = b.label.replace(' ha', '').replace(' to ', '–');
      ctx.fillText(shortLbl, gx + 4, h - 6);
    });

    // Right: Noise & Haze recall decay
    const rPadL = midX + 34;
    const rW = w - rPadL - 14;
    ctx.fillStyle = theme.text;
    ctx.font = '600 10px "Times New Roman", Times, Georgia, serif';
    ctx.fillText('Recall Decay: Noise σ (0–0.08) & Haze Δh (0–2.0)', rPadL, 13);

    ctx.font = '10px "Times New Roman", Times, Georgia, serif';
    ctx.fillStyle = theme.muted;
    [0, 50, 100].forEach((p) => {
      const py = Y(p);
      ctx.beginPath();
      ctx.moveTo(rPadL, py);
      ctx.lineTo(w - 14, py);
      ctx.strokeStyle = theme.grid;
      ctx.stroke();
      ctx.fillText(`${p}%`, midX + 6, py + 3);
    });

    // Plot normalized x from 0..1 (sigma/0.08 and haze/2.0)
    const drawDecay = (
      pts: Array<{ xNorm: number; recallPct: number }>,
      color: string,
      activeXNorm: number
    ) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      pts.forEach((pt, idx) => {
        const px = rPadL + pt.xNorm * rW;
        const py = Y(pt.recallPct);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();

      // Points
      ctx.fillStyle = color;
      pts.forEach((pt) => {
        const px = rPadL + pt.xNorm * rW;
        const py = Y(pt.recallPct);
        ctx.beginPath();
        ctx.arc(px, py, 2.8, 0, Math.PI * 2);
        ctx.fill();
      });

      // Active slider crosshair line
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.2;
      const ax = rPadL + Math.max(0, Math.min(1, activeXNorm)) * rW;
      ctx.beginPath();
      ctx.moveTo(ax, padT);
      ctx.lineTo(ax, h - padB);
      ctx.stroke();
      ctx.restore();
    };

    drawDecay(
      sensitivity.noisePoints.map((p) => ({ xNorm: p.sigma / 0.08, recallPct: p.recallPct })),
      theme.accent,
      activeNoiseSigma / 0.08
    );
    drawDecay(
      sensitivity.hazePoints.map((p) => ({ xNorm: p.haze / 2.0, recallPct: p.recallPct })),
      theme.amber,
      activeHazeDiff / 2.0
    );

    ctx.fillStyle = theme.muted;
    ctx.fillText('0 / 0.0', rPadL, h - 6);
    ctx.fillText('0.04 / 1.0', rPadL + rW * 0.5 - 24, h - 6);
    ctx.fillText('0.08 / 2.0', w - 62, h - 6);
  }, [sizeBrackets, sensitivity, activeNoiseSigma, activeHazeDiff, theme]);

  return (
    <div>
      <canvas
        ref={canvasRef}
        width={640}
        height={210}
        data-testid="detection-sensitivity-canvas"
        className="w-full h-auto rounded-md border border-slate-200 dark:border-slate-800"
      />
      <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-600 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-4 bg-blue-700 dark:bg-sky-400" />
          Recall vs Noise σ ({activeNoiseSigma.toFixed(3)})
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-4 bg-amber-600 dark:bg-amber-400" />
          Recall vs Haze Δh ({activeHazeDiff.toFixed(1)})
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-xs bg-red-600 dark:bg-red-400" />
          Field False Alarm
        </span>
      </div>
    </div>
  );
};
