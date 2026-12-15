import { describe, expect, it } from 'vitest';
import { instrumentJavaScript, stripTypeScriptTypes } from '@/lib/jsInstrumentation';
import { parseStdoutTraceLine, TRACE_PREFIX } from '@/lib/languages';

describe('parseStdoutTraceLine', () => {
  it('parses explicit __MLV_TRACE__ JSON frames', () => {
    const line = `${TRACE_PREFIX}${JSON.stringify({ line: 12, step: 4, vars: { w: 1.25, loss: 0.5625 } })}`;
    const frame = parseStdoutTraceLine(line);
    expect(frame).not.toBeNull();
    expect(frame?.line).toBe(12);
    expect(frame?.step).toBe(4);
    expect(frame?.vars.w).toBe(1.25);
    expect(frame?.metrics.loss).toBe(0.5625);
  });

  it('parses raw JSON object lines', () => {
    const frame = parseStdoutTraceLine('{"step": 2, "w": 0.8, "loss": 1.44}');
    expect(frame).not.toBeNull();
    expect(frame?.step).toBe(2);
    expect(frame?.vars.w).toBe(0.8);
    expect(frame?.metrics.loss).toBe(1.44);
  });

  it('parses key=value and key: value stdout logs from any language', () => {
    const frame = parseStdoutTraceLine('Epoch 5 | step=5 w=1.6723 grad=-0.6554 loss: 0.1074');
    expect(frame).not.toBeNull();
    expect(frame?.step).toBe(5);
    expect(frame?.vars.w).toBe(1.6723);
    expect(frame?.vars.grad).toBe(-0.6554);
    expect(frame?.metrics.loss).toBe(0.1074);
  });

  it('returns null for plain non-metric text', () => {
    expect(parseStdoutTraceLine('Hello world!')).toBeNull();
    expect(parseStdoutTraceLine('   ')).toBeNull();
  });
});

describe('stripTypeScriptTypes & instrumentJavaScript', () => {
  it('strips TypeScript annotations while preserving line count', () => {
    const ts = [
      'interface Point { x: number; y: number; }',
      'let w: number = 0.0;',
      'const arr: number[] = [1, 2, 3];',
      'function stepFn(val: number): number {',
      '  return val as number;',
      '}',
    ].join('\n');

    const stripped = stripTypeScriptTypes(ts);
    expect(stripped.split('\n').length).toBe(ts.split('\n').length);
    expect(stripped).not.toContain('interface Point');
    expect(stripped).toContain('let w = 0.0;');
    expect(stripped).toContain('const arr = [1, 2, 3];');
    expect(stripped).toContain('function stepFn(val) {');
  });

  it('auto-instruments top-level loops when emit is not called', () => {
    const code = [
      'let w = 0;',
      'for (let step = 0; step < 5; step++) {',
      '  const loss = (w - 2) ** 2;',
      '  w += 0.1;',
      '}',
    ].join('\n');

    const { code: instrumented, hasExplicitEmit } = instrumentJavaScript(code, false);
    expect(hasExplicitEmit).toBe(false);
    expect(instrumented).toContain('__capture_frame__(4,(step+1)');
  });

  it('skips auto-instrumentation when emit() is explicitly used', () => {
    const code = `for (let i = 0; i < 3; i++) { emit({ step: i, val: i * 2 }); }`;
    const { code: instrumented, hasExplicitEmit } = instrumentJavaScript(code, false);
    expect(hasExplicitEmit).toBe(true);
    expect(instrumented).toBe(code);
  });
});
