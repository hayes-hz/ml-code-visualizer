import React from 'react';
import { Command, Minus, Play, Square, X } from 'lucide-react';
import type { RuntimeStatus } from '@/lib/pyodideClient';
import { windowClose, windowMinimize, windowToggleMaximize } from '@/lib/tauriBridge';

interface TitleBarProps {
  problemTitle: string;
  runtimeStatus: RuntimeStatus;
  onRun: () => void;
  onOpenPalette: () => void;
}

const STATUS_LABELS: Record<RuntimeStatus, { label: string; dot: string }> = {
  idle: { label: 'Initializing', dot: 'bg-white/30' },
  'loading-runtime': { label: 'Loading Pyodide…', dot: 'bg-amber-400 animate-pulse' },
  'loading-numpy': { label: 'Loading NumPy…', dot: 'bg-amber-400 animate-pulse' },
  ready: { label: 'Pyodide Offline Ready', dot: 'bg-[#5EEAD4]' },
  running: { label: 'Executing…', dot: 'bg-[#5EEAD4] animate-ping' },
  error: { label: 'Runtime Error', dot: 'bg-rose-400' },
};

export const TitleBar: React.FC<TitleBarProps> = ({
  problemTitle,
  runtimeStatus,
  onRun,
  onOpenPalette,
}) => {
  const statusInfo = STATUS_LABELS[runtimeStatus];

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

        <button
          onClick={onRun}
          disabled={runtimeStatus === 'running'}
          className="flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#5EEAD4]/15 hover:bg-[#5EEAD4]/25 border border-[#5EEAD4]/40 text-[#5EEAD4] text-xs font-medium transition-all duration-120 disabled:opacity-50"
        >
          <Play className="w-3 h-3 fill-current" />
          <span>Run</span>
        </button>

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
