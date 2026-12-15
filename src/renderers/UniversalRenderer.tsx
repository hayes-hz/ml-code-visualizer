import React, { useMemo } from 'react';
import type { VisualizerRendererProps } from './registry';
import type { SampledArray, TraceValue } from '@/types/trace';

const SERIES_COLORS = ['#5EEAD4', '#FBBF24', '#A78BFA'];

function isSampledArray(v: TraceValue): v is SampledArray {
  return typeof v === 'object' && v !== null && !Array.isArray(v) && '__sampled__' in v;
}

function isNumberArray(v: TraceValue): v is number[] {
  return Array.isArray(v) && v.length > 0 && typeof v[0] === 'number';
}

function isMatrix2D(v: TraceValue): v is number[][] {
  return Array.isArray(v) && v.length > 0 && Array.isArray(v[0]);
}

export const UniversalRenderer: React.FC<VisualizerRendererProps> = ({
  frame,
  allFrames,
  currentIndex,
}) => {
  // 1. Find any 1D array or 2D matrix in current frame
  const arrayEntries = useMemo(() => {
    const ones: Array<{ name: string; data: number[] }> = [];
    const twos: Array<{ name: string; data: number[][] }> = [];
    for (const [k, v] of Object.entries(frame.vars)) {
      if (isNumberArray(v)) {
        ones.push({ name: k, data: v });
      } else if (isSampledArray(v)) {
        ones.push({ name: k, data: v.sample });
      } else if (isMatrix2D(v)) {
        twos.push({ name: k, data: v });
      }
    }
    return { ones, twos };
  }, [frame.vars]);

  // 2. Collect top 3 numeric scalar trajectories across frames
  const scalarSeries = useMemo(() => {
    const keys: string[] = [];
    for (const [k, v] of Object.entries(frame.vars)) {
      if (typeof v === 'number' && k !== 'step' && k !== 'line') {
        keys.push(k);
        if (keys.length >= 3) break;
      }
    }
    return keys.map((key, idx) => {
      const vals = allFrames.map((f) => {
        const val = f.vars[key];
        return typeof val === 'number' ? val : null;
      });
      const nums = vals.filter((n): n is number => n !== null);
      const min = nums.length ? Math.min(...nums) : 0;
      const max = nums.length ? Math.max(...nums) : 1;
      return {
        key,
        color: SERIES_COLORS[idx % SERIES_COLORS.length],
        vals,
        min,
        max: max === min ? min + 1 : max,
        current: typeof frame.vars[key] === 'number' ? (frame.vars[key] as number) : null,
      };
    });
  }, [allFrames, frame.vars]);

  const primary1D = arrayEntries.ones[0];
  const primary2D = arrayEntries.twos[0];

  const width = 520;
  const height = 210;

  return (
    <div className="w-full space-y-3">
      {/* 1D Array Bar Visualization */}
      {primary1D && (
        <div>
          <div className="flex items-center justify-between px-1 mb-1">
            <span className="text-[11px] font-mono text-white/55">
              Array · <span className="text-[#5EEAD4]">{primary1D.name}</span> [{primary1D.data.length}]
            </span>
            <span className="text-[10.5px] font-mono text-white/40">
              min {Math.min(...primary1D.data).toFixed(2)} · max {Math.max(...primary1D.data).toFixed(2)}
            </span>
          </div>
          <svg viewBox={`0 0 ${width} 120`} className="w-full h-28">
            {(() => {
              const data = primary1D.data.slice(0, 64);
              const min = Math.min(0, ...data);
              const max = Math.max(0, ...data);
              const span = max - min || 1;
              const padX = 16;
              const padY = 12;
              const barW = Math.max(2, (width - padX * 2) / data.length - 2);
              const zeroY = 120 - padY - ((0 - min) / span) * (120 - padY * 2);

              return data.map((val, i) => {
                const x = padX + (i * (width - padX * 2)) / data.length;
                const yVal = 120 - padY - ((val - min) / span) * (120 - padY * 2);
                const top = Math.min(yVal, zeroY);
                const h = Math.max(2, Math.abs(zeroY - yVal));
                return (
                  <rect
                    key={i}
                    x={x}
                    y={top}
                    width={barW}
                    height={h}
                    rx={1.5}
                    fill={val >= 0 ? '#5EEAD4' : '#FBBF24'}
                    fillOpacity={0.82}
                    style={{ transition: 'all 120ms ease-out' }}
                  />
                );
              });
            })()}
          </svg>
        </div>
      )}

      {/* 2D Matrix / Point Cloud */}
      {!primary1D && primary2D && (
        <div>
          <div className="flex items-center justify-between px-1 mb-1">
            <span className="text-[11px] font-mono text-white/55">
              Matrix · <span className="text-[#5EEAD4]">{primary2D.name}</span> ({primary2D.data.length}×
              {primary2D.data[0]?.length ?? 0})
            </span>
          </div>
          {primary2D.data[0]?.length === 2 ? (
            <svg viewBox={`0 0 ${width} 160`} className="w-full h-40">
              {(() => {
                const pts = primary2D.data;
                const xs = pts.map((p) => p[0]);
                const ys = pts.map((p) => p[1]);
                const minX = Math.min(...xs);
                const maxX = Math.max(...xs) === minX ? minX + 1 : Math.max(...xs);
                const minY = Math.min(...ys);
                const maxY = Math.max(...ys) === minY ? minY + 1 : Math.max(...ys);
                return pts.map((p, idx) => {
                  const cx = 24 + ((p[0] - minX) / (maxX - minX)) * (width - 48);
                  const cy = 140 - ((p[1] - minY) / (maxY - minY)) * 120;
                  return (
                    <circle
                      key={idx}
                      cx={cx}
                      cy={cy}
                      r={4}
                      fill="#5EEAD4"
                      fillOpacity={0.85}
                      style={{ transition: 'all 120ms ease-out' }}
                    />
                  );
                });
              })()}
            </svg>
          ) : (
            <div className="grid gap-1 p-2 rounded-lg bg-black/20 font-mono text-[10.5px] text-white/75 overflow-x-auto">
              {primary2D.data.slice(0, 8).map((row, r) => (
                <div key={r} className="flex gap-2">
                  {row.slice(0, 10).map((cell, c) => (
                    <span
                      key={c}
                      className="px-1.5 py-0.5 rounded bg-[#5EEAD4]/10 text-[#5EEAD4] min-w-[44px] text-right"
                    >
                      {typeof cell === 'number' ? cell.toFixed(2) : cell}
                    </span>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Multi-Scalar Trajectory Chart */}
      {scalarSeries.length > 0 && (
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 mb-1">
            <span className="text-[11px] font-medium uppercase tracking-wider text-white/45">
              Live State Trajectories
            </span>
            <div className="flex items-center gap-3">
              {scalarSeries.map((s) => (
                <span key={s.key} className="text-[11px] font-mono flex items-center gap-1.5">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: s.color }}
                  />
                  <span className="text-white/60">{s.key}:</span>
                  <span style={{ color: s.color }}>
                    {s.current !== null ? s.current.toFixed(4) : '—'}
                  </span>
                </span>
              ))}
            </div>
          </div>

          <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-44">
            <line
              x1={24}
              y1={height - 18}
              x2={width - 24}
              y2={height - 18}
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="1"
            />
            {scalarSeries.map((series) => {
              const len = Math.max(1, series.vals.length - 1);
              const toX = (i: number) =>
                series.vals.length <= 1 ? 24 : 24 + (i / len) * (width - 48);
              const toY = (v: number) =>
                height - 18 - ((v - series.min) / (series.max - series.min)) * (height - 36);

              const visiblePts: string[] = [];
              let lastX = 24;
              let lastY = height / 2;

              for (let i = 0; i <= currentIndex && i < series.vals.length; i++) {
                const v = series.vals[i];
                if (v !== null) {
                  lastX = toX(i);
                  lastY = toY(v);
                  visiblePts.push(`${lastX.toFixed(1)},${lastY.toFixed(1)}`);
                }
              }

              return (
                <g key={series.key}>
                  {visiblePts.length > 1 && (
                    <polyline
                      fill="none"
                      stroke={series.color}
                      strokeWidth="1.8"
                      strokeLinejoin="round"
                      points={visiblePts.join(' ')}
                    />
                  )}
                  {visiblePts.length > 0 && (
                    <circle
                      cx={lastX}
                      cy={lastY}
                      r="3.8"
                      fill={series.color}
                      stroke="#0B0D11"
                      strokeWidth="1.4"
                      style={{ transition: 'all 120ms ease-out' }}
                    />
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      )}

      {!primary1D && !primary2D && scalarSeries.length === 0 && (
        <div className="py-10 text-center text-xs font-mono text-white/40">
          Frame {frame.step} captured · Inspect variables & stdout below
        </div>
      )}
    </div>
  );
};
