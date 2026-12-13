import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CodeEditorPane } from '@/components/CodeEditorPane';
import { CommandPalette } from '@/components/CommandPalette';
import { ProblemSidebar } from '@/components/ProblemSidebar';
import { TimelineBar } from '@/components/TimelineBar';
import { TitleBar } from '@/components/TitleBar';
import { VisualizerPane } from '@/components/VisualizerPane';
import { PROBLEMS } from '@/data/problems';
import { pyodideClient, type RuntimeStatus } from '@/lib/pyodideClient';
import {
  exportTraceJson,
  loadPersistedState,
  savePersistedState,
  subscribeMenuActions,
} from '@/lib/tauriBridge';
import { compressTrace, expandTrace, getFrameAt } from '@/lib/traceCompression';
import { registerBuiltInRenderers } from '@/renderers';
import type { CompressedTrace, ProblemProgress, TraceFrame } from '@/types/trace';

registerBuiltInRenderers();

interface ToastState {
  id: number;
  message: string;
  tone: 'info' | 'error';
}

function checkPassCondition(
  lastFrame: TraceFrame | undefined,
  cond: (typeof PROBLEMS)[number]['passCondition']
): boolean {
  if (!lastFrame) return false;
  const val = lastFrame.metrics?.[cond.metric];
  if (typeof val !== 'number') return false;
  switch (cond.op) {
    case '<':
      return val < cond.target;
    case '<=':
      return val <= cond.target;
    case '>':
      return val > cond.target;
    case '>=':
      return val >= cond.target;
  }
}

export function App() {
  const [activeProblemId, setActiveProblemId] = useState<string>(PROBLEMS[0].id);
  const [theme, setTheme] = useState<'obsidian' | 'slate'>('obsidian');
  const [progress, setProgress] = useState<Record<string, ProblemProgress>>({});
  const [hydrated, setHydrated] = useState(false);

  const [runtimeStatus, setRuntimeStatus] = useState<RuntimeStatus>(pyodideClient.getStatus());
  const [compressedTrace, setCompressedTrace] = useState<CompressedTrace | null>(null);
  const [expandedFrames, setExpandedFrames] = useState<TraceFrame[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [stdout, setStdout] = useState('');
  const [downsampledInfo, setDownsampledInfo] = useState({ downsampled: false, rawCount: 0 });
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback((message: string, tone: 'info' | 'error' = 'info') => {
    const id = Date.now();
    setToast({ id, message, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3200);
  }, []);

  // Load persisted progress on startup
  useEffect(() => {
    void loadPersistedState().then((saved) => {
      if (saved) {
        if (saved.activeProblemId && PROBLEMS.some((p) => p.id === saved.activeProblemId)) {
          setActiveProblemId(saved.activeProblemId);
        }
        if (saved.theme) setTheme(saved.theme);
        if (saved.progress) setProgress(saved.progress);
      }
      setHydrated(true);
    });
  }, []);

  // Persist changes
  useEffect(() => {
    if (!hydrated) return;
    void savePersistedState({ activeProblemId, theme, progress });
  }, [activeProblemId, theme, progress, hydrated]);

  // Apply theme attribute
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  // Subscribe to Pyodide status
  useEffect(() => {
    return pyodideClient.onStatusChange(setRuntimeStatus);
  }, []);

  const activeProblem = useMemo(
    () => PROBLEMS.find((p) => p.id === activeProblemId) ?? PROBLEMS[0],
    [activeProblemId]
  );

  const currentCode = progress[activeProblem.id]?.code ?? activeProblem.starterCode;

  const currentFrame = useMemo(() => {
    if (!compressedTrace) return null;
    return getFrameAt(compressedTrace, currentIndex);
  }, [compressedTrace, currentIndex]);

  const handleCodeChange = useCallback(
    (nextCode: string) => {
      setProgress((prev) => ({
        ...prev,
        [activeProblem.id]: {
          ...prev[activeProblem.id],
          code: nextCode,
          passed: prev[activeProblem.id]?.passed ?? false,
        },
      }));
    },
    [activeProblem.id]
  );

  const handleSelectProblem = useCallback((id: string) => {
    setActiveProblemId(id);
    setCompressedTrace(null);
    setExpandedFrames([]);
    setCurrentIndex(0);
    setIsPlaying(false);
    setStdout('');
    setDownsampledInfo({ downsampled: false, rawCount: 0 });
  }, []);

  const handleRun = useCallback(async () => {
    setIsPlaying(false);
    try {
      const result = await pyodideClient.run(currentCode);
      if (result.error) {
        showToast(result.error.split('\n').slice(-1)[0] || 'Python execution error', 'error');
        setStdout(result.stdout);
        return;
      }

      const compressed = compressTrace(result.frames);
      setCompressedTrace(compressed);
      setExpandedFrames(expandTrace(compressed));
      setCurrentIndex(0);
      setStdout(result.stdout);
      setDownsampledInfo({ downsampled: result.downsampled, rawCount: result.rawCount });

      const lastFrame = result.frames[result.frames.length - 1];
      const passed = checkPassCondition(lastFrame, activeProblem.passCondition);

      setProgress((prev) => ({
        ...prev,
        [activeProblem.id]: {
          code: currentCode,
          passed: passed || (prev[activeProblem.id]?.passed ?? false),
          lastRunAt: Date.now(),
        },
      }));

      if (result.frames.length > 0) {
        setIsPlaying(true);
        showToast(
          `Captured ${result.frames.length} frames in ${result.durationMs}ms${passed ? ' · Passed!' : ''}`
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    }
  }, [currentCode, activeProblem, showToast]);

  const handleExportTrace = useCallback(async () => {
    if (expandedFrames.length === 0) {
      showToast('Run code first to generate a trace', 'error');
      return;
    }
    try {
      const json = JSON.stringify(expandedFrames, null, 2);
      const savedPath = await exportTraceJson('trace.json', json);
      showToast(`Exported trace.json → ${savedPath}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export failed', 'error');
    }
  }, [expandedFrames, showToast]);

  const handleResetProgress = useCallback(() => {
    setProgress({});
    setCompressedTrace(null);
    setExpandedFrames([]);
    setCurrentIndex(0);
    setIsPlaying(false);
    showToast('Progress cleared');
  }, [showToast]);

  // Playback timer loop
  useEffect(() => {
    if (!isPlaying || expandedFrames.length === 0) return;
    const intervalMs = Math.max(20, Math.round(120 / speed));
    const timer = window.setInterval(() => {
      setCurrentIndex((prev) => {
        if (prev >= expandedFrames.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, expandedFrames.length, speed]);

  // Global keyboard shortcuts (Cmd/Ctrl+K, Cmd/Ctrl+E, Arrow keys)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isMod = e.metaKey || e.ctrlKey;
      if (isMod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }
      if (isMod && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        void handleExportTrace();
        return;
      }

      // Skip transport shortcuts when typing inside Monaco or input
      const target = e.target as HTMLElement | null;
      const inInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.closest('.monaco-editor');
      if (inInput) return;

      if (e.key === ' ') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setIsPlaying(false);
        setCurrentIndex((i) => Math.min(expandedFrames.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setIsPlaying(false);
        setCurrentIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleExportTrace, expandedFrames.length]);

  // Subscribe to native Tauri menu events
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    void subscribeMenuActions((action) => {
      if (action === 'command-palette') setPaletteOpen(true);
      if (action === 'export-trace') void handleExportTrace();
      if (action === 'reset-progress') handleResetProgress();
    }).then((fn) => {
      unlisten = fn;
    });
    return () => unlisten?.();
  }, [handleExportTrace, handleResetProgress]);

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[var(--bg-base)] text-white">
      <TitleBar
        problemTitle={activeProblem.title}
        runtimeStatus={runtimeStatus}
        onRun={() => void handleRun()}
        onOpenPalette={() => setPaletteOpen(true)}
      />

      <main className="flex-1 min-h-0 flex overflow-hidden">
        <ProblemSidebar
          problems={PROBLEMS}
          activeId={activeProblem.id}
          progress={progress}
          onSelect={handleSelectProblem}
        />

        <CodeEditorPane
          code={currentCode}
          activeLine={currentFrame?.line ?? null}
          onChange={handleCodeChange}
          onReset={() => handleCodeChange(activeProblem.starterCode)}
          onRun={() => void handleRun()}
        />

        <VisualizerPane
          problem={activeProblem}
          frame={currentFrame}
          allFrames={expandedFrames}
          currentIndex={currentIndex}
          stdout={stdout}
          downsampled={downsampledInfo.downsampled}
          rawCount={downsampledInfo.rawCount}
        />
      </main>

      <TimelineBar
        framesCount={expandedFrames.length}
        currentIndex={currentIndex}
        currentFrame={currentFrame}
        isPlaying={isPlaying}
        speed={speed}
        onTogglePlay={() => setIsPlaying((p) => !p)}
        onStepBack={() => {
          setIsPlaying(false);
          setCurrentIndex((i) => Math.max(0, i - 1));
        }}
        onStepForward={() => {
          setIsPlaying(false);
          setCurrentIndex((i) => Math.min(expandedFrames.length - 1, i + 1));
        }}
        onSeek={(idx) => {
          setIsPlaying(false);
          setCurrentIndex(idx);
        }}
        onResetPlayback={() => {
          setIsPlaying(false);
          setCurrentIndex(0);
        }}
        onChangeSpeed={setSpeed}
        onExport={() => void handleExportTrace()}
      />

      <CommandPalette
        open={paletteOpen}
        problems={PROBLEMS}
        theme={theme}
        onClose={() => setPaletteOpen(false)}
        onSelectProblem={handleSelectProblem}
        onToggleTheme={() => setTheme((t) => (t === 'obsidian' ? 'slate' : 'obsidian'))}
        onExportTrace={() => void handleExportTrace()}
        onResetProgress={handleResetProgress}
      />

      {/* Lightweight Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.14 }}
            className={`fixed bottom-16 right-4 z-50 px-3.5 py-2 rounded-lg border backdrop-blur-md text-xs font-mono shadow-xl ${
              toast.tone === 'error'
                ? 'bg-rose-950/90 border-rose-500/40 text-rose-200'
                : 'bg-[#131820]/95 border-[#5EEAD4]/35 text-[#5EEAD4]'
            }`}
          >
            {toast.message}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default App;
