import { downsampleFrames, MAX_TRACE_FRAMES } from '@/lib/traceCompression';
import type { RunCallbacks } from '@/lib/pyodideClient';
import type { LanguageId, RuntimeStatus, TraceFrame, WorkerRunResult } from '@/types/trace';

const EXECUTION_TIMEOUT_MS = 3000;

export class JsWorkerClient {
  private worker: Worker | null = null;
  private statusListeners = new Set<(status: RuntimeStatus) => void>();
  private currentStatus: RuntimeStatus = 'ready';
  private runCounter = 0;

  constructor() {
    this.spawnWorker();
  }

  private setStatus(status: RuntimeStatus) {
    this.currentStatus = status;
    this.statusListeners.forEach((cb) => cb(status));
  }

  public getStatus(): RuntimeStatus {
    return this.currentStatus;
  }

  public onStatusChange(cb: (status: RuntimeStatus) => void): () => void {
    this.statusListeners.add(cb);
    cb(this.currentStatus);
    return () => {
      this.statusListeners.delete(cb);
    };
  }

  private spawnWorker() {
    if (this.worker) {
      this.worker.terminate();
    }
    this.worker = new Worker(new URL('../workers/js.worker.ts', import.meta.url), {
      type: 'module',
    });
    this.worker.onmessage = (e: MessageEvent) => {
      if (e.data?.type === 'status') {
        this.setStatus(e.data.status);
      }
    };
    this.worker.postMessage({ type: 'preload' });
  }

  public run(
    code: string,
    language: Extract<LanguageId, 'javascript' | 'typescript'>,
    callbacks?: RunCallbacks
  ): Promise<WorkerRunResult> {
    return new Promise((resolve, reject) => {
      if (!this.worker) {
        this.spawnWorker();
      }
      const worker = this.worker!;
      const runId = ++this.runCounter;
      let settled = false;

      this.setStatus('running');

      const timeoutId = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        worker.terminate();
        this.worker = null;
        this.setStatus('ready');
        this.spawnWorker();
        reject(new Error('Execution timed out after 3.0s — Worker terminated'));
      }, EXECUTION_TIMEOUT_MS);

      const handleMessage = (e: MessageEvent) => {
        const data = e.data;
        if (data?.type === 'status') {
          this.setStatus(data.status);
          return;
        }
        if (data?.type === 'frame' && data.runId === runId && data.frame) {
          callbacks?.onFrame?.(data.frame as TraceFrame);
          return;
        }
        if (data?.type === 'stdout' && data.runId === runId && typeof data.line === 'string') {
          callbacks?.onStdout?.(data.line);
          return;
        }
        if (data?.type === 'result' && data.runId === runId) {
          if (settled) return;
          settled = true;
          window.clearTimeout(timeoutId);
          worker.removeEventListener('message', handleMessage);
          this.setStatus('ready');

          const rawFrames: TraceFrame[] = Array.isArray(data.frames) ? data.frames : [];
          const downsampled = rawFrames.length > MAX_TRACE_FRAMES;
          const frames = downsampleFrames(rawFrames, MAX_TRACE_FRAMES);

          resolve({
            frames,
            rawCount: rawFrames.length,
            downsampled,
            stdout: data.stdout ?? '',
            durationMs: data.durationMs ?? 0,
            error: data.error,
          });
        }
      };

      worker.addEventListener('message', handleMessage);
      worker.postMessage({ type: 'run', runId, language, code });
    });
  }

  public stop() {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
      this.setStatus('ready');
      this.spawnWorker();
    }
  }
}

export const jsWorkerClient = new JsWorkerClient();
