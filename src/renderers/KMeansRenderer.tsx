import React from 'react';
import type { VisualizerRendererProps } from './registry';

const CLUSTER_COLORS = ['#5EEAD4', '#A78BFA', '#FBBF24', '#F472B6', '#60A5FA'];

export const KMeansRenderer: React.FC<VisualizerRendererProps> = ({ frame }) => {
  const X = Array.isArray(frame.vars.X) ? (frame.vars.X as number[][]) : [];
  const centroids = Array.isArray(frame.vars.centroids)
    ? (frame.vars.centroids as number[][])
    : [];
  const labels = Array.isArray(frame.vars.labels) ? (frame.vars.labels as number[]) : [];
  const inertia = typeof frame.vars.inertia === 'number' ? frame.vars.inertia : 0;

  const width = 500;
  const height = 270;
  const padX = 44;
  const padY = 24;

  const xMin = -3.8;
  const xMax = 3.8;
  const yMin = -3.4;
  const yMax = 3.6;

  const toX = (val: number) =>
    padX + ((val - xMin) / (xMax - xMin)) * (width - padX * 2);
  const toY = (val: number) =>
    height - padY - ((val - yMin) / (yMax - yMin)) * (height - padY * 2);

  return (
    <div className="flex flex-col h-full w-full items-center justify-center">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full max-h-[300px]">
        {/* Axes */}
        <line
          x1={toX(0)}
          y1={padY}
          x2={toX(0)}
          y2={height - padY}
          stroke="rgba(255,255,255,0.06)"
          strokeWidth="1"
        />
        <line
          x1={padX}
          y1={toY(0)}
          x2={width - padX}
          y2={toY(0)}
          stroke="rgba(255,255,255,0.06)"
          strokeWidth="1"
        />

        {/* Assignment lines */}
        {X.map((pt, idx) => {
          if (!Array.isArray(pt) || pt.length < 2) return null;
          const label = labels[idx] ?? 0;
          const centroid = centroids[label];
          if (!centroid) return null;
          const color = CLUSTER_COLORS[label % CLUSTER_COLORS.length];
          return (
            <line
              key={`link-${idx}`}
              x1={toX(pt[0])}
              y1={toY(pt[1])}
              x2={toX(centroid[0])}
              y2={toY(centroid[1])}
              stroke={color}
              strokeOpacity="0.14"
              strokeWidth="1"
              style={{ transition: 'all 120ms ease-out' }}
            />
          );
        })}

        {/* Data points */}
        {X.map((pt, idx) => {
          if (!Array.isArray(pt) || pt.length < 2) return null;
          const label = labels[idx] ?? 0;
          const color = CLUSTER_COLORS[label % CLUSTER_COLORS.length];
          return (
            <circle
              key={`pt-${idx}`}
              cx={toX(pt[0])}
              cy={toY(pt[1])}
              r="3.6"
              fill={color}
              fillOpacity="0.82"
              stroke="#0B0D11"
              strokeWidth="0.9"
              style={{ transition: 'fill 120ms ease-out' }}
            />
          );
        })}

        {/* Centroids */}
        {centroids.map((c, k) => {
          if (!Array.isArray(c) || c.length < 2) return null;
          const cx = toX(c[0]);
          const cy = toY(c[1]);
          const color = CLUSTER_COLORS[k % CLUSTER_COLORS.length];
          return (
            <g key={`centroid-${k}`} style={{ transition: 'all 120ms ease-out' }}>
              <circle cx={cx} cy={cy} r="12" fill={color} fillOpacity="0.14" />
              <circle
                cx={cx}
                cy={cy}
                r="6"
                fill={color}
                stroke="#0B0D11"
                strokeWidth="2"
              />
              <line x1={cx - 9} y1={cy} x2={cx + 9} y2={cy} stroke="#0B0D11" strokeWidth="1.5" />
              <line x1={cx} y1={cy - 9} x2={cx} y2={cy + 9} stroke="#0B0D11" strokeWidth="1.5" />
            </g>
          );
        })}

        <text
          x={width - padX}
          y={padY + 6}
          textAnchor="end"
          fill="rgba(255,255,255,0.58)"
          fontSize="10.5"
          fontFamily="JetBrains Mono"
        >
          K={centroids.length} · inertia={inertia.toFixed(2)}
        </text>
      </svg>
    </div>
  );
};
