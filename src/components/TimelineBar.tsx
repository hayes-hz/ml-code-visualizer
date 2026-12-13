import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Pause,
  Play,
  SkipBack,
} from 'lucide-react';
import type { TraceFrame } from '@/types/trace';

interface TimelineBarProps {
  framesCount: number;
  currentIndex: number;
  currentFrame: TraceFrame | null;
  isPlaying: boolean;
  speed: number;
  onTogglePlay: () => void;
  onStepBack: () => void;
  onStepForward: () => void;
  onSeek: (index: number) => void;
  onResetPlayback: () => void;
  onChangeSpeed: (speed: number) => void;
  onExport: () => void;
}

const SPEEDS = [0.5, 1, 1.5, 2, 3];

export const TimelineBar: React.FC<TimelineBarProps> = ({
  framesCount,
  currentIndex,
  currentFrame,
  isPlaying,
  speed,
  onTogglePlay,
  onStepBack,
  onStepForward,
  onSeek,
  onResetPlayback,
  onChangeSpeed,
  onExport,
}) => {
  const disabled = framesCount === 0;

  return (
    <footer className="h-12 shrink-0 px-3.5 border-t border-white/[0.08] bg-[var(--bg-elevated)]/90 backdrop-blur-md flex items-center gap-3">
      {/* Transport Controls */}
      <div className="flex items-center gap-1">
        <button
          onClick={onResetPlayback}
          disabled={disabled}
          title="Jump to start"
          className="p-1.5 rounded-md hover:bg-white/[0.07] text-white/60 hover:text-white disabled:opacity-30 transition-colors"
        >
          <SkipBack className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={onStepBack}
          disabled={disabled || currentIndex <= 0}
          title="Step back (←)"
          className="p-1.5 rounded-md hover:bg-white/[0.07] text-white/60 hover:text-white disabled:opacity-30 transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <button
          onClick={onTogglePlay}
          disabled={disabled}
          title="Play / Pause (Space)"
          className="p-1.5 rounded-md bg-[#5EEAD4]/15 hover:bg-[#5EEAD4]/25 border border-[#5EEAD4]/35 text-[#5EEAD4] disabled:opacity-30 transition-colors"
        >
          {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
        </button>
        <button
          onClick={onStepForward}
          disabled={disabled || currentIndex >= framesCount - 1}
          title="Step forward (→)"
          className="p-1.5 rounded-md hover:bg-white/[0.07] text-white/60 hover:text-white disabled:opacity-30 transition-colors"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Scrubbable Timeline Slider */}
      <div className="flex-1 flex items-center gap-3">
        <input
          type="range"
          min={0}
          max={Math.max(0, framesCount - 1)}
          value={Math.min(currentIndex, Math.max(0, framesCount - 1))}
          disabled={disabled}
          onChange={(e) => onSeek(Number(e.target.value))}
          className="timeline-slider w-full cursor-pointer disabled:opacity-30"
        />
      </div>

      {/* Frame Counter */}
      <div className="flex items-center gap-2 text-[11px] font-mono text-white/60 shrink-0 min-w-[128px] justify-end">
        <span>
          {framesCount > 0 ? `${currentIndex + 1}/${framesCount}` : '0/0'}
        </span>
        {currentFrame && (
          <span className="px-1.5 py-0.5 rounded bg-white/[0.06] text-white/50">
            L{currentFrame.line}
          </span>
        )}
      </div>

      {/* Speed Selector */}
      <div className="flex items-center gap-0.5 bg-white/[0.04] border border-white/[0.07] rounded-md p-0.5">
        {SPEEDS.map((s) => (
          <button
            key={s}
            onClick={() => onChangeSpeed(s)}
            className={`px-1.5 py-0.5 rounded text-[10.5px] font-mono transition-colors ${
              speed === s
                ? 'bg-[#5EEAD4]/20 text-[#5EEAD4]'
                : 'text-white/45 hover:text-white/80'
            }`}
          >
            {s}x
          </button>
        ))}
      </div>

      {/* Export trace.json */}
      <button
        onClick={onExport}
        disabled={disabled}
        title="Export trace.json (⌘E)"
        className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-[11px] text-white/75 disabled:opacity-30 transition-colors"
      >
        <Download className="w-3 h-3 text-[#5EEAD4]" />
        <span className="hidden sm:inline">trace.json</span>
      </button>
    </footer>
  );
};
