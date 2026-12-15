import React from 'react';
import { motion } from 'framer-motion';
import { Activity, Layers } from 'lucide-react';
import { LANGUAGE_MAP } from '@/lib/languages';
import { getRenderer, LossCurve } from '@/renderers';
import type { LanguageId, ProblemDefinition, SampledArray, TraceFrame, TraceValue } from '@/types/trace';

interface VisualizerPaneProps {
  problem: ProblemDefinition;
  language: LanguageId;
  isRunning: boolean;
  frame: TraceFrame | null;
  allFrames: TraceFrame[];
  currentIndex: number;
  stdout: string;
  downsampled: boolean;
  rawCount: number;
}

function formatVarValue(val: TraceValue): string {
  if (val === null) return 'None';
  if (typeof val === 'number') return Number.isInteger(val) ? String(val) : val.toFixed(4);
  if (typeof val === 'boolean' || typeof val === 'string') return String(val);
  if (Array.isArray(val)) {
    if (val.length === 0) return '[]';
    if (Array.isArray(val[0])) {
      return `matrix(${val.length}×${(val[0] as number[]).length})`;
    }
    const preview = (val as number[]).slice(0, 4).map((x) => (typeof x === 'number' ? x.toFixed(2) : x));
    return `[${preview.join(', ')}${val.length > 4 ? ', …' : ''}]`;
  }
  const sampled = val as SampledArray;
  if (sampled.__sampled__) {
    return `ndarray(${sampled.shape.join('×')}) [${sampled.min.toFixed(2)}..${sampled.max.toFixed(2)}]`;
  }
  return String(val);
}

export const VisualizerPane: React.FC<VisualizerPaneProps> = ({
  problem,
  language,
  isRunning,
  frame,
  allFrames,
  currentIndex,
  stdout,
  downsampled,
  rawCount,
}) => {
  const Renderer = getRenderer(problem.type) ?? getRenderer('universal');
  const langConfig = LANGUAGE_MAP[language];
  const prevFrame = currentIndex > 0 ? allFrames[currentIndex - 1] : null;

  const varEntries = frame
    ? Object.entries(frame.vars).filter(([k]) => !['X', 'y', 'c1', 'c2', 'c3'].includes(k))
    : [];

  return (
    <section className="flex-1 min-w-[360px] flex flex-col bg-[var(--bg-base)] overflow-hidden">
      {/* Header */}
      <div className="h-9 shrink-0 px-3.5 border-b border-white/[0.06] flex items-center justify-between bg-[var(--bg-elevated)]/40">
        <div className="flex items-center gap-2">
          <Activity className={`w-3.5 h-3.5 text-[#5EEAD4] ${isRunning ? 'animate-pulse' : ''}`} />
          <span className="text-[11px] font-medium text-white/75">Execution Visualizer</span>
          {isRunning && (
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#5EEAD4]/15 text-[#5EEAD4]">
              LIVE
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {downsampled && (
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-400/15 text-amber-300">
              {rawCount} → 1000 frames
            </span>
          )}
          {frame && (
            <span className="text-[11px] font-mono text-white/45">
              step {frame.step}
            </span>
          )}
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 min-h-0 overflow-y-auto custom-scroll p-3.5 space-y-3">
        {/* Canvas / SVG Stage */}
        <div className="rounded-xl border border-white/[0.08] bg-[var(--bg-surface)]/80 backdrop-blur-sm p-3 min-h-[260px] flex items-center justify-center relative">
          {frame && Renderer ? (
            <Renderer frame={frame} allFrames={allFrames} currentIndex={currentIndex} />
          ) : (
            <div className="text-center space-y-1.5 py-12 px-4">
              <p className="text-xs text-white/55">Press Run (⌘Enter) to execute and stream live trace</p>
              <p className="text-[11px] font-mono text-white/35">
                {langConfig.label} · {langConfig.badge}
              </p>
              <p className="text-[10.5px] font-mono text-white/25 max-w-md mx-auto">
                {langConfig.emitHint}
              </p>
            </div>
          )}
        </div>

        {/* Variable Inspector Cards */}
        {frame && (
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 px-1">
              <Layers className="w-3 h-3 text-white/40" />
              <span className="text-[11px] font-medium uppercase tracking-wider text-white/45">
                Variables
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {varEntries.map(([name, value]) => {
                const shape = frame.shapes?.[name];
                const prevVal = prevFrame?.vars?.[name];
                const changed =
                  prevFrame !== null && JSON.stringify(prevVal) !== JSON.stringify(value);
                const numericDelta =
                  typeof value === 'number' && typeof prevVal === 'number'
                    ? value - prevVal
                    : null;

                return (
                  <motion.div
                    key={name}
                    layout="position"
                    transition={{ duration: 0.12 }}
                    className={`px-2.5 py-2 rounded-lg border transition-colors duration-120 ${
                      changed
                        ? 'border-[#5EEAD4]/40 bg-[#5EEAD4]/[0.06]'
                        : 'border-white/[0.07] bg-white/[0.025] hover:border-white/[0.14]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-mono text-white/55 truncate">{name}</span>
                      {numericDelta !== null && Math.abs(numericDelta) > 1e-9 ? (
                        <span
                          className={`text-[9.5px] font-mono ${
                            numericDelta > 0 ? 'text-emerald-400' : 'text-amber-300'
                          }`}
                        >
                          {numericDelta > 0 ? `+${numericDelta.toFixed(3)}` : numericDelta.toFixed(3)}
                        </span>
                      ) : shape ? (
                        <span className="text-[9.5px] font-mono text-white/35">
                          ({shape.join('×')})
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-0.5 text-xs font-mono text-[#5EEAD4] truncate">
                      {formatVarValue(value)}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        )}

        {/* Loss Curve */}
        {allFrames.length > 0 && (
          <div className="rounded-xl border border-white/[0.08] bg-[var(--bg-surface)]/60 p-3">
            <LossCurve frames={allFrames} currentIndex={currentIndex} />
          </div>
        )}

        {/* Stdout if any */}
        {stdout.trim().length > 0 && (
          <div className="rounded-lg border border-white/[0.07] bg-black/30 p-2.5">
            <div className="text-[10px] uppercase tracking-wider text-white/35 mb-1">stdout</div>
            <pre className="text-[11px] font-mono text-white/70 whitespace-pre-wrap">{stdout}</pre>
          </div>
        )}
      </div>
    </section>
  );
};
