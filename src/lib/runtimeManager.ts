import { jsWorkerClient } from '@/lib/jsClient';
import { LANGUAGE_CONFIGS, LANGUAGE_MAP, parseStdoutTraceLine, TRACE_PREFIX } from '@/lib/languages';
import { pyodideClient, type RunCallbacks } from '@/lib/pyodideClient';
import { detectAvailableRuntimes, isTauriRuntime, startNativeRun, stopNativeRun } from '@/lib/tauriBridge';
import { downsampleFrames, MAX_TRACE_FRAMES } from '@/lib/traceCompression';
import type { LanguageId, RuntimeAvailability, RuntimeStatus, TraceFrame, WorkerRunResult } from '@/types/trace';

class RuntimeManager {
  private nativeRunCounter = 1000;
  private nativeStatus: RuntimeStatus = 'ready';
  private activeLanguage: LanguageId = 'python';
  private statusListeners = new Set<(status: RuntimeStatus) => void>();
  private availabilities: Record<LanguageId, RuntimeAvailability>;
  private activeNativeCleanup: (() => void) | null = null;

  constructor() {
    this.availabilities = Object.fromEntries(
      LANGUAGE_CONFIGS.map((cfg) => [
        cfg.id,
        {
          id: cfg.id,
          available: cfg.runtimeKind !== 'native',
          kind: cfg.runtimeKind,
          command: cfg.runtimeKind === 'worker-pyodide' ? 'Pyodide' : cfg.runtimeKind === 'worker-js' ? 'WebWorker' : undefined,
        },
      ])
    ) as Record<LanguageId, RuntimeAvailability>;

    pyodideClient.onStatusChange((st) => {
      if (this.activeLanguage === 'python') {
        this.emitStatus(st);
      }
    });

    jsWorkerClient.onStatusChange((st) => {
      if (this.activeLanguage === 'javascript' || this.activeLanguage === 'typescript') {
        this.emitStatus(st);
      }
    });
  }

  private emitStatus(status: RuntimeStatus) {
    this.statusListeners.forEach((cb) => cb(status));
  }

  public setActiveLanguage(lang: LanguageId) {
    this.activeLanguage = lang;
    this.emitStatus(this.getStatus(lang));
  }

  public getStatus(lang: LanguageId = this.activeLanguage): RuntimeStatus {
    const cfg = LANGUAGE_MAP[lang];
    if (cfg.runtimeKind === 'worker-pyodide') return pyodideClient.getStatus();
    if (cfg.runtimeKind === 'worker-js') return jsWorkerClient.getStatus();
    return this.nativeStatus;
  }

  public onStatusChange(cb: (status: RuntimeStatus) => void): () => void {
    this.statusListeners.add(cb);
    cb(this.getStatus(this.activeLanguage));
    return () => {
      this.statusListeners.delete(cb);
    };
  }

  public async refreshRuntimes(): Promise<Record<LanguageId, RuntimeAvailability>> {
    if (!isTauriRuntime()) {
      return { ...this.availabilities };
    }
    const nativeList = await detectAvailableRuntimes();
    for (const item of nativeList) {
      this.availabilities[item.id] = item;
    }
    return { ...this.availabilities };
  }

  public getAvailabilities(): Record<LanguageId, RuntimeAvailability> {
    return { ...this.availabilities };
  }

  public async run(
    language: LanguageId,
    code: string,
    callbacks?: RunCallbacks
  ): Promise<WorkerRunResult> {
    const cfg = LANGUAGE_MAP[language];
    if (cfg.runtimeKind === 'worker-pyodide') {
      return pyodideClient.run(code, callbacks);
    }
    if (cfg.runtimeKind === 'worker-js') {
      return jsWorkerClient.run(
        code,
        language as Extract<LanguageId, 'javascript' | 'typescript'>,
        callbacks
      );
    }

    // Native Tauri execution with real-time stdout -> TraceFrame streaming
    return new Promise<WorkerRunResult>((resolve, reject) => {
      const runId = ++this.nativeRunCounter;
      const rawFrames: TraceFrame[] = [];
      const stdoutLines: string[] = [];
      this.nativeStatus = 'running';
      this.emitStatus('running');

      startNativeRun(runId, language, code, {
        onStdoutLine: (line, isStderr) => {
          const displayLine = isStderr ? `[stderr] ${line}` : line;
          if (!line.trimStart().startsWith(TRACE_PREFIX)) {
            stdoutLines.push(displayLine);
            callbacks?.onStdout?.(displayLine);
          }

          if (!isStderr && rawFrames.length < 2500) {
            const parsed = parseStdoutTraceLine(line, 0, rawFrames.length + 1);
            if (parsed) {
              rawFrames.push(parsed);
              callbacks?.onFrame?.(parsed);
            }
          }
        },
        onDone: (durationMs, error) => {
          this.activeNativeCleanup = null;
          this.nativeStatus = error ? 'error' : 'ready';
          this.emitStatus(this.nativeStatus);

          const downsampled = rawFrames.length > MAX_TRACE_FRAMES;
          const frames = downsampleFrames(rawFrames, MAX_TRACE_FRAMES);
          resolve({
            frames,
            rawCount: rawFrames.length,
            downsampled,
            stdout: stdoutLines.join('\n'),
            durationMs,
            error,
          });
        },
      })
        .then((cleanup) => {
          this.activeNativeCleanup = cleanup;
        })
        .catch((err) => {
          this.activeNativeCleanup = null;
          this.nativeStatus = 'error';
          this.emitStatus('error');
          reject(err);
        });
    });
  }

  public async stop(language: LanguageId = this.activeLanguage): Promise<void> {
    const cfg = LANGUAGE_MAP[language];
    if (cfg.runtimeKind === 'worker-js') {
      jsWorkerClient.stop();
      return;
    }
    if (cfg.runtimeKind === 'worker-pyodide') {
      pyodideClient.dispose();
      return;
    }
    if (this.activeNativeCleanup) {
      this.activeNativeCleanup();
      this.activeNativeCleanup = null;
    }
    await stopNativeRun();
    this.nativeStatus = 'ready';
    this.emitStatus('ready');
  }
}

export const runtimeManager = new RuntimeManager();
