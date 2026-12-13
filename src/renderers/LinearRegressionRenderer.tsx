import React from 'react';
import type { VisualizerRendererProps } from './registry';

export const LinearRegressionRenderer: React.FC<VisualizerRendererProps> = ({ frame }) => {
  const X = Array.isArray(frame.vars.X) ? (frame.vars.X as number[]) : [];
  const y = Array.isArray(frame.vars.y) ? (frame.vars.y as number[]) : [];
  const w = typeof frame.vars.w === 'number' ? frame.vars.w : 0;
  const b = typeof frame.vars.b === 'number' ? frame.vars.b : 0;
  const loss = typeof frame.vars.loss === 'number' ? frame.vars.loss : 0;

  const width = 500;
  const height = 270;
  const padX = 44;
  const padY = 24;

  const xMin = -2.3;
  const xMax = 2.3;
  const yMin = -4.2;
  const yMax = 5.2;

  const toX = (val: number) =>
    padX + ((val - xMin) / (xMax - xMin)) * (width - padX * 2);
  const toY = (val: number) =>
    height - padY - ((val - yMin) / (yMax - yMin)) * (height - padY * 2);

  const lineX1 = xMin;
  const lineY1 = w * lineX1 + b;
  const lineX2 = xMax;
  const lineY2 = w * lineX2 + b;

  return (
    <div className="flex flex-col h-full w-full items-center justify-center">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full max-h-[300px]">
        {/* Axes */}
        <line
          x1={toX(0)}
          y1={padY}
          x2={toX(0)}
          y2={height - padY}
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="1"
        />
        <line
          x1={padX}
          y1={toY(0)}
          x2={width - padX}
          y2={toY(0)}
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="1"
        />

        {/* Residual lines */}
        {X.map((xi, idx) => {
          const yi = y[idx];
          if (typeof xi !== 'number' || typeof yi !== 'number') return null;
          const yHat = w * xi + b;
          return (
            <line
              key={`res-${idx}`}
              x1={toX(xi)}
              y1={toY(yi)}
              x2={toX(xi)}
              y2={toY(yHat)}
              stroke="rgba(94,234,212,0.18)"
              strokeWidth="1"
              style={{ transition: 'all 120ms ease-out' }}
            />
          );
        })}

        {/* Fitted line */}
        <line
          x1={toX(lineX1)}
          y1={toY(lineY1)}
          x2={toX(lineX2)}
          y2={toY(lineY2)}
          stroke="#5EEAD4"
          strokeWidth="2.2"
          style={{ transition: 'all 120ms ease-out' }}
        />

        {/* Data points */}
        {X.map((xi, idx) => {
          const yi = y[idx];
          if (typeof xi !== 'number' || typeof yi !== 'number') return null;
          return (
            <circle
              key={`pt-${idx}`}
              cx={toX(xi)}
              cy={toY(yi)}
              r="3.2"
              fill="rgba(255,255,255,0.72)"
              stroke="#0B0D11"
              strokeWidth="1"
            />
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
          y = {w.toFixed(2)}x + {b.toFixed(2)} · MSE={loss.toFixed(3)}
        </text>
      </svg>
    </div>
  );
};
