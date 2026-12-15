import React, { useMemo } from 'react';
import type { TraceFrame } from '@/types/trace';

interface LossCurveProps {
  frames: TraceFrame[];
  currentIndex: number;
}

export const LossCurve: React.FC<LossCurveProps> = ({ frames, currentIndex }) => {
  const { metricName, values, minVal, maxVal } = useMemo(() => {
    if (frames.length === 0) {
      return { metricName: 'loss', values: [] as number[], minVal: 0, maxVal: 1 };
    }
    const firstMetrics = frames[0]?.metrics ?? {};
    let key = Object.keys(firstMetrics)[0];
    let useMetrics = Boolean(key);
    if (!key) {
      const firstVars = frames[0]?.vars ?? {};
      key =
        Object.keys(firstVars).find(
          (k) => k !== 'step' && k !== 'line' && typeof firstVars[k] === 'number'
        ) ?? '';
      useMetrics = false;
    }
    if (!key) {
      return { metricName: 'metric', values: [] as number[], minVal: 0, maxVal: 1 };
    }
    const vals = frames.map((f) => {
      const v = useMetrics ? f.metrics?.[key] : f.vars?.[key];
      return typeof v === 'number' ? v : 0;
    });
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    return {
      metricName: key,
      values: vals,
      minVal: min,
      maxVal: max === min ? min + 1 : max,
    };
  }, [frames]);

  const width = 500;
  const height = 108;
  const padX = 36;
  const padY = 16;

  if (values.length === 0) {
    return (
      <div className="h-28 flex items-center justify-center text-xs text-white/30 font-mono">
        No metric series captured
      </div>
    );
  }

  const toX = (i: number) =>
    values.length === 1
      ? padX
      : padX + (i / (values.length - 1)) * (width - padX * 2);
  const toY = (v: number) =>
    height - padY - ((v - minVal) / (maxVal - minVal)) * (height - padY * 2);

  const visibleSlice = values.slice(0, currentIndex + 1);
  const points = visibleSlice.map((v, i) => `${toX(i).toFixed(1)},${toY(v).toFixed(1)}`);

  const lastIdx = Math.max(0, visibleSlice.length - 1);
  const lastX = toX(lastIdx);
  const lastY = toY(visibleSlice[lastIdx] ?? 0);

  const areaPoints =
    points.length > 1
      ? `${padX},${height - padY} ${points.join(' ')} ${lastX.toFixed(1)},${height - padY}`
      : '';

  return (
    <div className="w-full">
      <div className="flex items-center justify-between px-1 mb-1">
        <span className="text-[11px] font-medium uppercase tracking-wider text-white/45">
          {metricName} curve
        </span>
        <span className="text-[11px] font-mono text-[#5EEAD4]">
          {(visibleSlice[lastIdx] ?? 0).toFixed(4)}
        </span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-24">
        <defs>
          <linearGradient id="loss-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#5EEAD4" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#5EEAD4" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {/* Baseline */}
        <line
          x1={padX}
          y1={height - padY}
          x2={width - padX}
          y2={height - padY}
          stroke="rgba(255,255,255,0.06)"
          strokeWidth="1"
        />

        {/* Ghost full curve */}
        <polyline
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="1"
          points={values.map((v, i) => `${toX(i).toFixed(1)},${toY(v).toFixed(1)}`).join(' ')}
        />

        {/* Growing area + stroke */}
        {areaPoints && <polygon fill="url(#loss-area)" points={areaPoints} />}
        {points.length > 1 && (
          <polyline
            fill="none"
            stroke="#5EEAD4"
            strokeWidth="1.8"
            strokeLinejoin="round"
            points={points.join(' ')}
          />
        )}

        {/* Current point */}
        <circle
          cx={lastX}
          cy={lastY}
          r="3.8"
          fill="#5EEAD4"
          stroke="#0B0D11"
          strokeWidth="1.5"
          style={{ transition: 'all 120ms ease-out' }}
        />
      </svg>
    </div>
  );
};
