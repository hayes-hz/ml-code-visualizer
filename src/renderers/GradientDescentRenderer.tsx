import React from 'react';
import type { VisualizerRendererProps } from './registry';

export const GradientDescentRenderer: React.FC<VisualizerRendererProps> = ({ frame }) => {
  const w = typeof frame.vars.w === 'number' ? frame.vars.w : 0;
  const grad = typeof frame.vars.grad === 'number' ? frame.vars.grad : 2 * (w - 2);
  const loss = typeof frame.vars.loss === 'number' ? frame.vars.loss : (w - 2) ** 2;

  // Map w in [-1.5, 4.5] to SVG x in [40, 460]
  const width = 500;
  const height = 270;
  const padX = 42;
  const padY = 28;
  const wMin = -1.2;
  const wMax = 4.4;
  const yMin = 0;
  const yMax = 9.5;

  const toX = (val: number) =>
    padX + ((Math.max(wMin, Math.min(wMax, val)) - wMin) / (wMax - wMin)) * (width - padX * 2);
  const toY = (val: number) =>
    height - 54 - ((Math.max(yMin, Math.min(yMax, val)) - yMin) / (yMax - yMin)) * (height - 54 - padY);

  const curvePoints: string[] = [];
  for (let i = 0; i <= 80; i++) {
    const sampleW = wMin + (i / 80) * (wMax - wMin);
    const sampleY = (sampleW - 2) ** 2;
    curvePoints.push(`${toX(sampleW).toFixed(1)},${toY(sampleY).toFixed(1)}`);
  }

  const ballX = toX(w);
  const ballY = toY((w - 2) ** 2);
  const minX = toX(2);
  const minY = toY(0);

  // Reverse gradient arrow: direction of -grad
  const arrowY = height - 24;
  const deltaDir = -grad;
  const clampedArrowDx = Math.max(-90, Math.min(90, deltaDir * 24));
  const arrowEndX = ballX + clampedArrowDx;

  return (
    <div className="flex flex-col h-full w-full items-center justify-center">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full max-h-[300px]">
        <defs>
          <linearGradient id="gd-curve-grad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#5EEAD4" stopOpacity="0.45" />
            <stop offset="50%" stopColor="#5EEAD4" stopOpacity="1" />
            <stop offset="100%" stopColor="#5EEAD4" stopOpacity="0.45" />
          </linearGradient>
          <marker
            id="gd-arrow"
            markerWidth="7"
            markerHeight="7"
            refX="5"
            refY="3.5"
            orient="auto"
          >
            <polygon points="0 0, 7 3.5, 0 7" fill="#5EEAD4" />
          </marker>
        </defs>

        {/* Subtle grid */}
        {[0, 2, 4, 6, 8].map((yv) => (
          <line
            key={yv}
            x1={padX}
            y1={toY(yv)}
            x2={width - padX}
            y2={toY(yv)}
            stroke="rgba(255,255,255,0.05)"
            strokeWidth="1"
          />
        ))}
        {[-1, 0, 1, 2, 3, 4].map((wv) => (
          <g key={wv}>
            <line
              x1={toX(wv)}
              y1={padY}
              x2={toX(wv)}
              y2={height - 54}
              stroke="rgba(255,255,255,0.05)"
              strokeWidth="1"
            />
            <text
              x={toX(wv)}
              y={height - 40}
              textAnchor="middle"
              fill="rgba(255,255,255,0.35)"
              fontSize="10"
              fontFamily="JetBrains Mono"
            >
              {wv}
            </text>
          </g>
        ))}

        {/* Minimum target marker at w=2 */}
        <line
          x1={minX}
          y1={padY}
          x2={minX}
          y2={minY}
          stroke="rgba(94,234,212,0.22)"
          strokeDasharray="3 3"
          strokeWidth="1"
        />
        <circle cx={minX} cy={minY} r="3" fill="rgba(94,234,212,0.45)" />

        {/* Parabola y = (w - 2)^2 */}
        <polyline
          fill="none"
          stroke="url(#gd-curve-grad)"
          strokeWidth="2.2"
          points={curvePoints.join(' ')}
        />

        {/* Drop line from ball */}
        <line
          x1={ballX}
          y1={ballY}
          x2={ballX}
          y2={height - 54}
          stroke="rgba(94,234,212,0.3)"
          strokeDasharray="2 3"
          strokeWidth="1"
          style={{ transition: 'all 120ms ease-out' }}
        />

        {/* Ball */}
        <circle
          cx={ballX}
          cy={ballY}
          r="11"
          fill="rgba(94,234,212,0.16)"
          style={{ transition: 'all 120ms ease-out' }}
        />
        <circle
          cx={ballX}
          cy={ballY}
          r="5.5"
          fill="#5EEAD4"
          stroke="#0B0D11"
          strokeWidth="1.5"
          style={{ transition: 'all 120ms ease-out' }}
        />

        {/* Reverse gradient vector arrow */}
        <text
          x={padX}
          y={arrowY + 3}
          fill="rgba(255,255,255,0.42)"
          fontSize="10"
          fontFamily="JetBrains Mono"
        >
          -grad
        </text>
        {Math.abs(clampedArrowDx) > 2 && (
          <line
            x1={ballX}
            y1={arrowY}
            x2={arrowEndX}
            y2={arrowY}
            stroke="#5EEAD4"
            strokeWidth="2"
            markerEnd="url(#gd-arrow)"
            style={{ transition: 'all 120ms ease-out' }}
          />
        )}

        {/* Readout */}
        <text
          x={width - padX}
          y={padY + 4}
          textAnchor="end"
          fill="rgba(255,255,255,0.55)"
          fontSize="10.5"
          fontFamily="JetBrains Mono"
        >
          w={w.toFixed(3)} · loss={loss.toFixed(4)}
        </text>
      </svg>
    </div>
  );
};
