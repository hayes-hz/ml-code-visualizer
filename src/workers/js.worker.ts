/// <reference lib="webworker" />

import { instrumentJavaScript } from '@/lib/jsInstrumentation';
import { METRIC_KEYS, parseStdoutTraceLine } from '@/lib/languages';
import type { TraceFrame, TraceValue } from '@/types/trace';

const MAX_RAW_FRAMES = 2500;

function serializeJsValue(val: unknown): { value: TraceValue | null; shape?: number[] } {
  if (val === null) return { value: null };
  if (typeof val === 'boolean') return { value: val };
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return { value: null };
    return { value: Math.round(val * 10000) / 10000 };
  }
  if (typeof val === 'string') return { value: val.slice(0, 120) };
  if (Array.isArray(val)) {
    if (val.length === 0) return { value: [], shape: [0] };
    if (val.every((x) => typeof x === 'number' && Number.isFinite(x))) {
      if (val.length <= 300) {
        return {
          value: (val as number[]).map((x) => Math.round(x * 10000) / 10000),
          shape: [val.length],
        };
      }
      const numSamples = 200;
      const sample: number[] = [];
      let min = Infinity;
      let max = -Infinity;
      for (let i = 0; i < val.length; i++) {
        const n = val[i] as number;
        if (n < min) min = n;
        if (n > max) max = n;
      }
      for (let i = 0; i < numSamples; i++) {
        const idx = Math.floor((i * (val.length - 1)) / (numSamples - 1));
        sample.push(Math.round((val[idx] as number) * 10000) / 10000);
      }
      return {
        value: {
          __sampled__: true,
          shape: [val.length],
          sample,
          min: Math.round(min * 10000) / 10000,
          max: Math.round(max * 10000) / 10000,
        },
        shape: [val.length],
      };
    }
    if (
      val.length <= 300 &&
      val.every(
        (row) =>
          Array.isArray(row) &&
          row.length <= 10 &&
          row.every((c) => typeof c === 'number' && Number.isFinite(c))
      )
    ) {
      const cols = (val[0] as number[]).length;
      return {
        value: (val as number[][]).map((row) =>
          row.map((c) => Math.round(c * 10000) / 10000)
        ),
        shape: [val.length, cols],
      };
    }
    return { value: JSON.stringify(val).slice(0, 120) };
  }
  return { value: null };
}

self.onmessage = (event: MessageEvent) => {
  const msg = event.data;
  if (msg.type === 'preload') {
    self.postMessage({ type: 'status', status: 'ready' });
    return;
  }

  if (msg.type !== 'run') return;

  const start = performance.now();
  const runId = msg.runId as number;
  const isTypeScript = msg.language === 'typescript';
  const stdoutLines: string[] = [];
  const frames: TraceFrame[] = [];
  let stepCounter = 0;
  let lastStreamAt = 0;

  const pushFrame = (frame: TraceFrame) => {
    if (frames.length >= MAX_RAW_FRAMES) return;
    frames.push(frame);
    const now = performance.now();
    if (frames.length === 1 || now - lastStreamAt >= 32) {
      lastStreamAt = now;
      self.postMessage({ type: 'frame', runId, frame, count: frames.length });
    }
  };

  const captureFrame = (
    line: number,
    stepVal: number | null | undefined,
    varsObj: Record<string, unknown>
  ) => {
    if (frames.length >= MAX_RAW_FRAMES) return;
    stepCounter++;
    const actualStep = typeof stepVal === 'number' && Number.isFinite(stepVal) ? Math.round(stepVal) : stepCounter;

    const vars: Record<string, TraceValue> = {};
    const metrics: Record<string, number> = {};
    const shapes: Record<string, number[]> = {};

    for (const [k, rawVal] of Object.entries(varsObj)) {
      if (k.startsWith('_')) continue;
      const { value, shape } = serializeJsValue(rawVal);
      if (value !== null) {
        vars[k] = value;
        if (shape) shapes[k] = shape;
        if (METRIC_KEYS.has(k.toLowerCase()) && typeof value === 'number') {
          metrics[k.toLowerCase()] = value;
        }
      }
    }

    const frame: TraceFrame = {
      line: Number.isFinite(line) ? line : 0,
      step: actualStep,
      vars,
      metrics,
    };
    if (Object.keys(shapes).length > 0) {
      frame.shapes = shapes;
    }
    pushFrame(frame);
  };

  const emit = (arg1: unknown, stepArg?: number, varsArg?: Record<string, unknown>) => {
    if (typeof arg1 === 'object' && arg1 !== null && !Array.isArray(arg1)) {
      const obj = arg1 as Record<string, unknown>;
      const line = typeof obj.line === 'number' ? obj.line : 0;
      const step = typeof obj.step === 'number' ? obj.step : null;
      const rest: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(obj)) {
        if (k !== 'line' && k !== 'step') rest[k] = v;
      }
      captureFrame(line, step, rest);
      return;
    }
    const line = typeof arg1 === 'number' ? arg1 : 0;
    captureFrame(line, stepArg ?? null, varsArg ?? {});
  };

  let instrumentedCode = '';
  let hasExplicitEmit = false;
  try {
    const res = instrumentJavaScript(String(msg.code ?? ''), isTypeScript);
    instrumentedCode = res.code;
    hasExplicitEmit = res.hasExplicitEmit;
  } catch (err) {
    self.postMessage({
      type: 'result',
      runId,
      frames: [],
      stdout: '',
      durationMs: Math.round(performance.now() - start),
      error: err instanceof Error ? err.message : String(err),
    });
    return;
  }

  const fakeConsole = {
    log: (...args: unknown[]) => {
      const text = args
        .map((a) => (typeof a === 'string' ? a : JSON.stringify(a)))
        .join(' ');
      stdoutLines.push(text);
      self.postMessage({ type: 'stdout', runId, line: text });
      if (!hasExplicitEmit) {
        const parsed = parseStdoutTraceLine(text, 0, frames.length + 1);
        if (parsed && frames.length === 0) {
          // Only fallback to stdout parsing if no loop frames were captured yet;
          // if loop frames exist, those are richer.
        }
      }
    },
    warn: (...args: unknown[]) => fakeConsole.log('[warn]', ...args),
    error: (...args: unknown[]) => fakeConsole.log('[error]', ...args),
    info: (...args: unknown[]) => fakeConsole.log(...args),
  };

  try {
    const fn = new Function(
      '__TRACE_FRAMES__',
      '__capture_frame__',
      'emit',
      'console',
      instrumentedCode
    );
    fn(frames, captureFrame, emit, fakeConsole);

    // If no frames were captured via emit/loops, try parsing stdout lines
    if (frames.length === 0 && stdoutLines.length > 0) {
      stdoutLines.forEach((line, idx) => {
        const parsed = parseStdoutTraceLine(line, 0, idx + 1);
        if (parsed) pushFrame(parsed);
      });
    }

    self.postMessage({
      type: 'result',
      runId,
      frames,
      stdout: stdoutLines.join('\n'),
      durationMs: Math.round(performance.now() - start),
    });
  } catch (err) {
    self.postMessage({
      type: 'result',
      runId,
      frames,
      stdout: stdoutLines.join('\n'),
      durationMs: Math.round(performance.now() - start),
      error: err instanceof Error ? err.message : String(err),
    });
  }
};
