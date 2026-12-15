import React from 'react';
import { Command, Minus, OctagonX, Play, Square, X } from 'lucide-react';
import { LANGUAGE_MAP } from '@/lib/languages';
import type { LanguageId, RuntimeStatus } from '@/types/trace';
import { windowClose, windowMinimize, windowToggleMaximize } from '@/lib/tauriBridge';

interface TitleBarProps {
  problemTitle: string;
  language: LanguageId;
  runtimeStatus: RuntimeStatus;
  onRun: () => void;
  onStop: () => void;
  onOpenPalette: () => void;
}

function getStatusInfo(language: LanguageId, status: RuntimeStatus): { label: string; dot: string } {
  const cfg = LANGUAGE_MAP[language];
  switch (status) {
    case 'idle':
      return { label: 'Initializing', dot: 'bg-white/30' };
    case 'loading-runtime':
      return { label: 'Loading Pyodide…', dot: 'bg-amber-400 animate-pulse' };
    case 'loading-numpy':
      return { label: 'Loading NumPy…', dot: 'bg-amber-400 animate-pulse' };
    case 'ready':
      return { label: `${cfg.shortLabel} · ${cfg.badge} Ready`, dot: 'bg-[#5EEAD4]' };
    case 'running':
      return { label: `Running ${cfg.shortLabel}…`, dot: 'bg-[#5EEAD4] animate-ping' };
    case 'error':
      return { label: 'Runtime Error', dot: 'bg-rose-400' };
  }
}

export const TitleBar: React.FC<TitleBarProps> = ({
  problemTitle,
  language,
  runtimeStatus,
  onRun,
  onStop,
  onOpenPalette,
}) => {
  const statusInfo = getStatusInfo(language, runtimeStatus);

  return (
    <header
      data-tauri-drag-region
      className="h-11 shrink-0 flex items-center justify-between px-3 border-b border-white/[0.08] bg-[var(--bg-elevated)]/90 backdrop-blur-md"
    >
      {/* Left: Brand & Active Problem */}
      <div className="flex items-center gap-2.5" data-tauri-drag-region>
        <div className="w-5 h-5 rounded-md bg-[#5EEAD4]/15 border border-[#5EEAD4]/40 flex items-center justify-center">
          <span className="w-2 h-2 rounded-full bg-[#5EEAD4]" />
        </div>
        <span className="text-xs font-semibold tracking-tight text-white/90">
          ML Code Visualizer
        </span>
        <span className="text-white/20 text-xs">/</span>
        <span className="text-xs text-white/60 font-medium">{problemTitle}</span>
      </div>

      {/* Center: Command Palette trigger */}
      <button
        onClick={onOpenPalette}
        className="hidden sm:flex items-center gap-2 px-3 py-1 rounded-md bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs text-white/55 transition-colors duration-120"
      >
        <Command className="w-3 h-3 text-white/40" />
        <span>Search commands or problems…</span>
        <kbd className="ml-2 px-1.5 py-0.5 text-[10px] font-mono rounded bg-white/[0.06] text-white/60">
          ⌘K
        </kbd>
      </button>

      {/* Right: Runtime status, Run button, Window controls */}
      <div className="flex items-center gap-2">
        <div className="hidden md:flex items-center gap-1.5 px-2 py-1 rounded-md bg-white/[0.03] border border-white/[0.06]">
          <span className={`w-1.5 h-1.5 rounded-full ${statusInfo.dot}`} />
          <span className="text-[11px] font-mono text-white/55">{statusInfo.label}</span>
        </div>

        {runtimeStatus === 'running' ? (
          <button
            onClick={onStop}
            className="flex items-center gap-1.5 px-3 py-1 rounded-md bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300 text-xs font-medium transition-all duration-120"
          >
            <OctagonX className="w-3 h-3" />
            <span>Stop</span>
          </button>
        ) : (
          <button
            onClick={onRun}
            className="flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#5EEAD4]/15 hover:bg-[#5EEAD4]/25 border border-[#5EEAD4]/40 text-[#5EEAD4] text-xs font-medium transition-all duration-120"
          >
            <Play className="w-3 h-3 fill-current" />
            <span>Run</span>
          </button>
        )}

        <div className="flex items-center ml-1 pl-2 border-l border-white/[0.08] gap-0.5">
          <button
            onClick={() => void windowMinimize()}
            aria-label="Minimize"
            className="p-1.5 rounded hover:bg-white/[0.07] text-white/50 hover:text-white/90 transition-colors"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => void windowToggleMaximize()}
            aria-label="Maximize"
            className="p-1.5 rounded hover:bg-white/[0.07] text-white/50 hover:text-white/90 transition-colors"
          >
            <Square className="w-3 h-3" />
          </button>
          <button
            onClick={() => void windowClose()}
            aria-label="Close"
            className="p-1.5 rounded hover:bg-rose-500/20 text-white/50 hover:text-rose-300 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
};
