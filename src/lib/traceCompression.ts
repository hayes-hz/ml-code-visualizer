import type { CompressedTrace, FrameDelta, TraceFrame, TraceValue } from '@/types/trace';

const KEYFRAME_INTERVAL = 50;
export const MAX_TRACE_FRAMES = 1000;

/**
 * Uniformly downsample an array of frames to at most `maxFrames`,
 * always preserving the first and last frame.
 */
export function downsampleFrames(frames: TraceFrame[], maxFrames = MAX_TRACE_FRAMES): TraceFrame[] {
  if (frames.length <= maxFrames) return frames;
  const result: TraceFrame[] = [];
  const step = (frames.length - 1) / (maxFrames - 1);
  for (let i = 0; i < maxFrames; i++) {
    const idx = Math.round(i * step);
    result.push(frames[idx]);
  }
  return result;
}

function valuesEqual(a: TraceValue | undefined, b: TraceValue | undefined): boolean {
  if (a === b) return true;
  if (a == null || b == null) return false;
  if (typeof a !== typeof b) return false;
  if (typeof a === 'object') {
    return JSON.stringify(a) === JSON.stringify(b);
  }
  return false;
}

/**
 * Compress a TraceFrame[] into periodic keyframes + inter-frame diffs.
 */
export function compressTrace(frames: TraceFrame[]): CompressedTrace {
  const keyframes: Record<number, TraceFrame> = {};
  const deltas: Record<number, FrameDelta> = {};

  for (let i = 0; i < frames.length; i++) {
    const curr = frames[i];
    if (i % KEYFRAME_INTERVAL === 0) {
      keyframes[i] = curr;
      continue;
    }

    const prev = frames[i - 1];
    const varsChanged: Record<string, TraceValue> = {};
    const varsRemoved: string[] = [];

    for (const [k, v] of Object.entries(curr.vars)) {
      if (!valuesEqual(prev.vars[k], v)) {
        varsChanged[k] = v;
      }
    }
    for (const k of Object.keys(prev.vars)) {
      if (!(k in curr.vars)) {
        varsRemoved.push(k);
      }
    }

    const metricsChanged: Record<string, number> = {};
    for (const [k, v] of Object.entries(curr.metrics)) {
      if (prev.metrics[k] !== v) {
        metricsChanged[k] = v;
      }
    }

    const shapesChanged: Record<string, number[]> = {};
    if (curr.shapes) {
      for (const [k, v] of Object.entries(curr.shapes)) {
        if (!prev.shapes || JSON.stringify(prev.shapes[k]) !== JSON.stringify(v)) {
          shapesChanged[k] = v;
        }
      }
    }

    deltas[i] = {
      line: curr.line,
      step: curr.step,
      varsChanged,
      ...(varsRemoved.length > 0 ? { varsRemoved } : {}),
      metricsChanged,
      ...(Object.keys(shapesChanged).length > 0 ? { shapesChanged } : {}),
    };
  }

  return {
    totalFrames: frames.length,
    keyframeInterval: KEYFRAME_INTERVAL,
    keyframes,
    deltas,
  };
}

/**
 * Reconstruct a single frame at index `index` from a CompressedTrace
 * without re-running Python code.
 */
export function getFrameAt(compressed: CompressedTrace, index: number): TraceFrame | null {
  if (compressed.totalFrames === 0) return null;
  const clamped = Math.max(0, Math.min(index, compressed.totalFrames - 1));
  const keyIdx = Math.floor(clamped / compressed.keyframeInterval) * compressed.keyframeInterval;
  const base = compressed.keyframes[keyIdx];
  if (!base) return null;

  if (clamped === keyIdx) return base;

  let vars: Record<string, TraceValue> = { ...base.vars };
  let metrics: Record<string, number> = { ...base.metrics };
  let shapes: Record<string, number[]> | undefined = base.shapes ? { ...base.shapes } : undefined;
  let line = base.line;
  let step = base.step;

  for (let i = keyIdx + 1; i <= clamped; i++) {
    const delta = compressed.deltas[i];
    if (!delta) continue;
    line = delta.line;
    step = delta.step;
    vars = { ...vars, ...delta.varsChanged };
    if (delta.varsRemoved) {
      for (const removed of delta.varsRemoved) {
        delete vars[removed];
      }
    }
    metrics = { ...metrics, ...delta.metricsChanged };
    if (delta.shapesChanged) {
      shapes = { ...(shapes ?? {}), ...delta.shapesChanged };
    }
  }

  return {
    line,
    step,
    vars,
    metrics,
    ...(shapes && Object.keys(shapes).length > 0 ? { shapes } : {}),
  };
}

/**
 * Expand all frames from a CompressedTrace (used for trace.json export and metric series).
 */
export function expandTrace(compressed: CompressedTrace): TraceFrame[] {
  const out: TraceFrame[] = [];
  for (let i = 0; i < compressed.totalFrames; i++) {
    const frame = getFrameAt(compressed, i);
    if (frame) out.push(frame);
  }
  return out;
}
