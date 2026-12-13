import { describe, expect, it } from 'vitest';
import {
  compressTrace,
  downsampleFrames,
  expandTrace,
  getFrameAt,
  MAX_TRACE_FRAMES,
} from '../traceCompression';
import type { TraceFrame } from '@/types/trace';

function makeFrames(count: number): TraceFrame[] {
  let w = 0;
  const frames: TraceFrame[] = [];
  for (let i = 0; i < count; i++) {
    const loss = Number(((w - 2) ** 2).toFixed(4));
    const grad = Number((2 * (w - 2)).toFixed(4));
    w = Number((w - 0.1 * grad).toFixed(4));
    frames.push({
      line: 5,
      step: i + 1,
      vars: { w, grad, loss, constantTag: 'gd' },
      metrics: { loss },
    });
  }
  return frames;
}

describe('traceCompression', () => {
  it('compresses and reconstructs any frame identically without re-running code', () => {
    const original = makeFrames(120);
    const compressed = compressTrace(original);

    expect(compressed.totalFrames).toBe(120);
    // Only keyframes at 0, 50, 100
    expect(Object.keys(compressed.keyframes)).toEqual(['0', '50', '100']);

    for (let i = 0; i < original.length; i++) {
      expect(getFrameAt(compressed, i)).toEqual(original[i]);
    }
    expect(expandTrace(compressed)).toEqual(original);
  });

  it('downsamples traces exceeding 1000 frames while preserving endpoints', () => {
    const oversized = makeFrames(2400);
    const downsampled = downsampleFrames(oversized, MAX_TRACE_FRAMES);

    expect(downsampled.length).toBe(1000);
    expect(downsampled[0]).toEqual(oversized[0]);
    expect(downsampled[999]).toEqual(oversized[2399]);
  });
});
