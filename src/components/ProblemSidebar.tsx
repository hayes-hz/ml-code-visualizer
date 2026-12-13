import React from 'react';
import { CheckCircle2, Circle, Sparkles } from 'lucide-react';
import type { ProblemDefinition, ProblemProgress } from '@/types/trace';

interface ProblemSidebarProps {
  problems: ProblemDefinition[];
  activeId: string;
  progress: Record<string, ProblemProgress>;
  onSelect: (id: string) => void;
}

export const ProblemSidebar: React.FC<ProblemSidebarProps> = ({
  problems,
  activeId,
  progress,
  onSelect,
}) => {
  const activeProblem = problems.find((p) => p.id === activeId) ?? problems[0];

  return (
    <aside className="w-64 shrink-0 border-r border-white/[0.08] bg-[var(--bg-elevated)]/60 flex flex-col overflow-hidden">
      <div className="px-3.5 py-2.5 border-b border-white/[0.06] flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-white/45">
          Problems
        </span>
        <span className="text-[11px] font-mono text-white/40">
          {Object.values(progress).filter((p) => p.passed).length}/{problems.length}
        </span>
      </div>

      <div className="p-2 space-y-1 overflow-y-auto custom-scroll">
        {problems.map((problem) => {
          const isActive = problem.id === activeId;
          const isPassed = progress[problem.id]?.passed ?? false;
          return (
            <button
              key={problem.id}
              onClick={() => onSelect(problem.id)}
              className={`w-full text-left px-2.5 py-2 rounded-lg border transition-all duration-120 flex items-start gap-2.5 ${
                isActive
                  ? 'bg-[#5EEAD4]/[0.09] border-[#5EEAD4]/35 text-white'
                  : 'bg-transparent border-transparent hover:bg-white/[0.04] text-white/70'
              }`}
            >
              <div className="mt-0.5 shrink-0">
                {isPassed ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#5EEAD4]" />
                ) : (
                  <Circle className="w-3.5 h-3.5 text-white/25" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium truncate">{problem.title}</div>
                <div className="flex items-center gap-1.5 mt-1">
                  <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-white/[0.06] text-white/55">
                    {problem.difficulty}
                  </span>
                  <span className="text-[10px] text-white/35 truncate">
                    {problem.tags[0]}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Active problem details */}
      {activeProblem && (
        <div className="mt-auto p-3.5 border-t border-white/[0.08] bg-white/[0.02] space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#5EEAD4]">
            <Sparkles className="w-3 h-3" />
            <span>Target</span>
          </div>
          <p className="text-[11.5px] leading-relaxed text-white/60">
            {activeProblem.description}
          </p>
          <div className="px-2 py-1.5 rounded bg-white/[0.04] border border-white/[0.06] text-[11px] font-mono text-white/70">
            {activeProblem.passCondition.description}
          </div>
        </div>
      )}
    </aside>
  );
};
