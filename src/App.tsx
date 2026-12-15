import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CodeEditorPane } from '@/components/CodeEditorPane';
import { CommandPalette } from '@/components/CommandPalette';
import { ProblemSidebar } from '@/components/ProblemSidebar';
import { TimelineBar } from '@/components/TimelineBar';
import { TitleBar } from '@/components/TitleBar';
import { VisualizerPane } from '@/components/VisualizerPane';
import { PROBLEMS } from '@/data/problems';
import { LANGUAGE_MAP } from '@/lib/languages';
import { runtimeManager } from '@/lib/runtimeManager';
import {
  exportTraceJson,
  loadPersistedState,
  savePersistedState,
  subscribeMenuActions,
} from '@/lib/tauriBridge';
import { compressTrace, expandTrace, getFrameAt } from '@/lib/traceCompression';
import { registerBuiltInRenderers } from '@/renderers';
import type {
  CompressedTrace,
  LanguageId,
  ProblemProgress,
  RuntimeAvailability,
  RuntimeStatus,
  TraceFrame,
} from '@/types/trace';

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

  const [runtimeStatus, setRuntimeStatus] = useState<RuntimeStatus>(runtimeManager.getStatus());
  const [availabilities, setAvailabilities] = useState<Record<LanguageId, RuntimeAvailability>>(
    () => runtimeManager.getAvailabilities()
  );
  const [compressedTrace, setCompressedTrace] = useState<CompressedTrace | null>(null);
  const [expandedFrames, setExpandedFrames] = useState<TraceFrame[]>([]);
  const [liveFrames, setLiveFrames] = useState<TraceFrame[]>([]);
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

  // Subscribe to active runtime status & detect local native runtimes
  useEffect(() => {
    const unsub = runtimeManager.onStatusChange(setRuntimeStatus);
    void runtimeManager.refreshRuntimes().then(setAvailabilities);
    return unsub;
  }, []);

  const activeProblem = useMemo(
    () => PROBLEMS.find((p) => p.id === activeProblemId) ?? PROBLEMS[0],
    [activeProblemId]
  );

  const activeLanguage: LanguageId =
    progress[activeProblem.id]?.language ?? activeProblem.defaultLanguage ?? 'python';

  useEffect(() => {
    runtimeManager.setActiveLanguage(activeLanguage);
  }, [activeLanguage]);

  const getStarterForLanguage = useCallback(
    (lang: LanguageId) => {
      if (activeProblem.starterCodes?.[lang]) {
        return activeProblem.starterCodes[lang]!;
      }
      if (lang === 'python') return activeProblem.starterCode;
      return `// ${LANGUAGE_MAP[lang].label}\n// ${LANGUAGE_MAP[lang].emitHint}\n`;
    },
    [activeProblem]
  );

  const currentCode =
    progress[activeProblem.id]?.codeByLanguage?.[activeLanguage] ??
    (activeLanguage === 'python' ? progress[activeProblem.id]?.code : undefined) ??
    getStarterForLanguage(activeLanguage);

  const isRunning = runtimeStatus === 'running';
  const displayedFrames = isRunning && liveFrames.length > 0 ? liveFrames : expandedFrames;

  const currentFrame = useMemo(() => {
    if (isRunning && liveFrames.length > 0) {
      return liveFrames[liveFrames.length - 1] ?? null;
    }
    if (!compressedTrace) return null;
    return getFrameAt(compressedTrace, currentIndex);
  }, [isRunning, liveFrames, compressedTrace, currentIndex]);

  const handleCodeChange = useCallback(
    (nextCode: string) => {
      setProgress((prev) => {
        const existing = prev[activeProblem.id];
        return {
          ...prev,
          [activeProblem.id]: {
            ...existing,
            code: activeLanguage === 'python' ? nextCode : existing?.code ?? activeProblem.starterCode,
            language: activeLanguage,
            codeByLanguage: {
              ...existing?.codeByLanguage,
              [activeLanguage]: nextCode,
            },
            passed: existing?.passed ?? false,
          },
        };
      });
    },
    [activeProblem.id, activeProblem.starterCode, activeLanguage]
  );

  const handleLanguageChange = useCallback(
    (nextLang: LanguageId) => {
      setIsPlaying(false);
      setCompressedTrace(null);
      setExpandedFrames([]);
      setLiveFrames([]);
      setCurrentIndex(0);
      setStdout('');
      setDownsampledInfo({ downsampled: false, rawCount: 0 });
      setProgress((prev) => {
        const existing = prev[activeProblem.id];
        return {
          ...prev,
          [activeProblem.id]: {
            ...existing,
            code: existing?.code ?? activeProblem.starterCode,
            language: nextLang,
            codeByLanguage: existing?.codeByLanguage ?? {},
            passed: existing?.passed ?? false,
          },
        };
      });
    },
    [activeProblem.id, activeProblem.starterCode]
  );

  const handleSelectProblem = useCallback((id: string) => {
    setActiveProblemId(id);
    setCompressedTrace(null);
    setExpandedFrames([]);
    setLiveFrames([]);
    setCurrentIndex(0);
    setIsPlaying(false);
    setStdout('');
    setDownsampledInfo({ downsampled: false, rawCount: 0 });
  }, []);

  const handleRun = useCallback(async () => {
    setIsPlaying(false);
    setCompressedTrace(null);
    setExpandedFrames([]);
    setLiveFrames([]);
    setCurrentIndex(0);
    setStdout('');
    setDownsampledInfo({ downsampled: false, rawCount: 0 });

    try {
      const result = await runtimeManager.run(activeLanguage, currentCode, {
        onFrame: (frame) => {
          setLiveFrames((prev) => {
            const next = prev.length >= 1000 ? prev : [...prev, frame];
            setCurrentIndex(Math.max(0, next.length - 1));
            return next;
          });
        },
        onStdout: (line) => {
          setStdout((prev) => (prev ? `${prev}\n${line}` : line));
        },
      });

      setLiveFrames([]);
      if (result.error) {
        showToast(
          result.error.split('\n').slice(-1)[0] || `${LANGUAGE_MAP[activeLanguage].shortLabel} execution error`,
          'error'
        );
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
      const passed =
        activeProblem.type === 'universal'
          ? result.frames.length > 0
          : checkPassCondition(lastFrame, activeProblem.passCondition);

      setProgress((prev) => {
        const existing = prev[activeProblem.id];
        return {
          ...prev,
          [activeProblem.id]: {
            code: activeLanguage === 'python' ? currentCode : existing?.code ?? activeProblem.starterCode,
            language: activeLanguage,
            codeByLanguage: {
              ...existing?.codeByLanguage,
              [activeLanguage]: currentCode,
            },
            passed: passed || (existing?.passed ?? false),
            lastRunAt: Date.now(),
          },
        };
      });

      if (result.frames.length > 0) {
        setIsPlaying(true);
        showToast(
          `[${LANGUAGE_MAP[activeLanguage].shortLabel}] Captured ${result.frames.length} frames in ${result.durationMs}ms${
            passed && activeProblem.type !== 'universal' ? ' · Passed!' : ''
          }`
        );
      } else {
        showToast(`[${LANGUAGE_MAP[activeLanguage].shortLabel}] Finished in ${result.durationMs}ms (no trace frames)`);
      }
    } catch (err) {
      setLiveFrames([]);
      showToast(err instanceof Error ? err.message : String(err), 'error');
    }
  }, [activeLanguage, currentCode, activeProblem, showToast]);

  const handleStop = useCallback(() => {
    void runtimeManager.stop(activeLanguage);
    setLiveFrames([]);
    showToast('Execution stopped');
  }, [activeLanguage, showToast]);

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
        language={activeLanguage}
        runtimeStatus={runtimeStatus}
        onRun={() => void handleRun()}
        onStop={handleStop}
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
          language={activeLanguage}
          availabilities={availabilities}
          activeLine={currentFrame?.line ?? null}
          onChange={handleCodeChange}
          onChangeLanguage={handleLanguageChange}
          onReset={() => handleCodeChange(getStarterForLanguage(activeLanguage))}
          onRun={() => void handleRun()}
        />

        <VisualizerPane
          problem={activeProblem}
          language={activeLanguage}
          isRunning={isRunning}
          frame={currentFrame}
          allFrames={displayedFrames}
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
