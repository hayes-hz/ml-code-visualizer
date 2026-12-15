import type { LanguageId, RuntimeKind, TraceFrame, TraceValue } from '@/types/trace';

export interface LanguageConfig {
  id: LanguageId;
  label: string;
  shortLabel: string;
  monacoLanguage: string;
  filename: string;
  runtimeKind: RuntimeKind;
  badge: string;
  emitHint: string;
}

export const LANGUAGE_CONFIGS: LanguageConfig[] = [
  {
    id: 'python',
    label: 'Python (NumPy)',
    shortLabel: 'Python',
    monacoLanguage: 'python',
    filename: 'solution.py',
    runtimeKind: 'worker-pyodide',
    badge: 'Pyodide',
    emitHint: 'Auto-instrumented loops or emit(line=..., step=..., w=w, loss=loss)',
  },
  {
    id: 'javascript',
    label: 'JavaScript',
    shortLabel: 'JS',
    monacoLanguage: 'javascript',
    filename: 'solution.js',
    runtimeKind: 'worker-js',
    badge: 'Worker',
    emitHint: 'Auto-instrumented loops, emit({ step, w, loss }), or console.log("loss=0.1")',
  },
  {
    id: 'typescript',
    label: 'TypeScript',
    shortLabel: 'TS',
    monacoLanguage: 'typescript',
    filename: 'solution.ts',
    runtimeKind: 'worker-js',
    badge: 'Worker',
    emitHint: 'Auto-instrumented loops, emit({ step, w, loss }), or console.log("loss=0.1")',
  },
  {
    id: 'cpp',
    label: 'C++',
    shortLabel: 'C++',
    monacoLanguage: 'cpp',
    filename: 'main.cpp',
    runtimeKind: 'native',
    badge: 'Native',
    emitHint: 'std::cout << "step=" << step << " loss=" << loss << std::endl;',
  },
  {
    id: 'c',
    label: 'C',
    shortLabel: 'C',
    monacoLanguage: 'c',
    filename: 'main.c',
    runtimeKind: 'native',
    badge: 'Native',
    emitHint: 'printf("step=%d loss=%.4f\\n", step, loss);',
  },
  {
    id: 'rust',
    label: 'Rust',
    shortLabel: 'Rust',
    monacoLanguage: 'rust',
    filename: 'main.rs',
    runtimeKind: 'native',
    badge: 'Native',
    emitHint: 'println!("step={} loss={:.4}", step, loss);',
  },
  {
    id: 'go',
    label: 'Go',
    shortLabel: 'Go',
    monacoLanguage: 'go',
    filename: 'main.go',
    runtimeKind: 'native',
    badge: 'Native',
    emitHint: 'fmt.Printf("step=%d loss=%.4f\\n", step, loss)',
  },
  {
    id: 'java',
    label: 'Java',
    shortLabel: 'Java',
    monacoLanguage: 'java',
    filename: 'Main.java',
    runtimeKind: 'native',
    badge: 'Native',
    emitHint: 'System.out.printf("step=%d loss=%.4f%n", step, loss);',
  },
  {
    id: 'ruby',
    label: 'Ruby',
    shortLabel: 'Ruby',
    monacoLanguage: 'ruby',
    filename: 'solution.rb',
    runtimeKind: 'native',
    badge: 'Native',
    emitHint: 'puts "step=#{step} loss=#{loss.round(4)}"',
  },
  {
    id: 'php',
    label: 'PHP',
    shortLabel: 'PHP',
    monacoLanguage: 'php',
    filename: 'solution.php',
    runtimeKind: 'native',
    badge: 'Native',
    emitHint: 'echo "step=$step loss=$loss\\n";',
  },
  {
    id: 'shell',
    label: 'Shell / PowerShell',
    shortLabel: 'Shell',
    monacoLanguage: 'powershell',
    filename: 'script.ps1',
    runtimeKind: 'native',
    badge: 'Native',
    emitHint: 'Write-Output "step=$step loss=$loss"  (or JSON line)',
  },
];

export const LANGUAGE_MAP: Record<LanguageId, LanguageConfig> = Object.fromEntries(
  LANGUAGE_CONFIGS.map((cfg) => [cfg.id, cfg])
) as Record<LanguageId, LanguageConfig>;

export const METRIC_KEYS = new Set([
  'loss',
  'mse',
  'mae',
  'inertia',
  'cost',
  'error',
  'accuracy',
  'acc',
  'r2',
  'reward',
  'score',
  'norm',
  'residual',
]);

export const TRACE_PREFIX = '__MLV_TRACE__:';

function normalizeTraceValue(val: unknown): TraceValue | null {
  if (val === null) return null;
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return null;
    return Math.round(val * 10000) / 10000;
  }
  if (typeof val === 'string') return val.slice(0, 120);
  if (Array.isArray(val)) {
    if (val.length === 0) return [];
    if (val.every((x) => typeof x === 'number' && Number.isFinite(x))) {
      return val.slice(0, 300).map((x) => Math.round((x as number) * 10000) / 10000);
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
      return (val as number[][]).map((row) =>
        row.map((c) => Math.round(c * 10000) / 10000)
      );
    }
    return JSON.stringify(val).slice(0, 120);
  }
  if (typeof val === 'object' && val !== null && '__sampled__' in val) {
    return val as TraceValue;
  }
  return null;
}

function buildFrameFromObject(
  obj: Record<string, unknown>,
  lineHint: number,
  stepHint: number
): TraceFrame {
  const vars: Record<string, TraceValue> = {};
  const metrics: Record<string, number> = {};
  const shapes: Record<string, number[]> = {};

  const rawVars =
    typeof obj.vars === 'object' && obj.vars !== null && !Array.isArray(obj.vars)
      ? (obj.vars as Record<string, unknown>)
      : obj;

  const rawMetrics =
    typeof obj.metrics === 'object' && obj.metrics !== null && !Array.isArray(obj.metrics)
      ? (obj.metrics as Record<string, unknown>)
      : null;

  for (const [k, v] of Object.entries(rawVars)) {
    if (k === 'line' || k === 'step' || k === 'vars' || k === 'metrics' || k === 'shapes') {
      continue;
    }
    const nv = normalizeTraceValue(v);
    if (nv !== null) {
      vars[k] = nv;
      if (METRIC_KEYS.has(k.toLowerCase()) && typeof nv === 'number') {
        metrics[k.toLowerCase()] = nv;
      }
      if (Array.isArray(nv)) {
        if (nv.length > 0 && Array.isArray(nv[0])) {
          shapes[k] = [nv.length, (nv[0] as number[]).length];
        } else {
          shapes[k] = [nv.length];
        }
      }
    }
  }

  if (rawMetrics) {
    for (const [k, v] of Object.entries(rawMetrics)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        const rounded = Math.round(v * 10000) / 10000;
        metrics[k.toLowerCase()] = rounded;
        if (!(k in vars)) {
          vars[k] = rounded;
        }
      }
    }
  }

  const line = typeof obj.line === 'number' && Number.isFinite(obj.line) ? obj.line : lineHint;
  const step = typeof obj.step === 'number' && Number.isFinite(obj.step) ? obj.step : stepHint;

  const frame: TraceFrame = { line, step, vars, metrics };
  if (Object.keys(shapes).length > 0) {
    frame.shapes = shapes;
  } else if (typeof obj.shapes === 'object' && obj.shapes !== null) {
    frame.shapes = obj.shapes as Record<string, number[]>;
  }
  return frame;
}

/**
 * Universal stdout line parser:
 * 1) `__MLV_TRACE__:{...}` explicit trace protocol
 * 2) Pure JSON object line `{"step": 1, "loss": 0.42, "w": 1.2}`
 * 3) Key-value log line `step=3 loss=0.421 w=1.54` or `Epoch 3 | loss: 0.421, acc: 0.91`
 */
export function parseStdoutTraceLine(
  rawLine: string,
  lineHint = 0,
  stepHint = 1
): TraceFrame | null {
  const trimmed = rawLine.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith(TRACE_PREFIX)) {
    try {
      const parsed = JSON.parse(trimmed.slice(TRACE_PREFIX.length)) as Record<string, unknown>;
      return buildFrameFromObject(parsed, lineHint, stepHint);
    } catch {
      return null;
    }
  }

  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
        return buildFrameFromObject(parsed as Record<string, unknown>, lineHint, stepHint);
      }
    } catch {
      // Not valid JSON, fall through to key=value parser
    }
  }

  // Parse key=value or key: value pairs (numbers, booleans, or short tokens)
  const kvRegex = /([A-Za-z_][A-Za-z0-9_]*)\s*[:=]\s*(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false)/g;
  const vars: Record<string, TraceValue> = {};
  const metrics: Record<string, number> = {};
  let detectedStep: number | null = null;
  let detectedLine: number | null = null;
  let matchCount = 0;

  let match: RegExpExecArray | null;
  while ((match = kvRegex.exec(trimmed)) !== null) {
    const key = match[1];
    const rawVal = match[2];
    matchCount++;

    let val: TraceValue;
    if (rawVal === 'true') {
      val = true;
    } else if (rawVal === 'false') {
      val = false;
    } else {
      const num = Number(rawVal);
      if (!Number.isFinite(num)) continue;
      val = Math.round(num * 10000) / 10000;
    }

    const lower = key.toLowerCase();
    if (lower === 'step' || lower === 'epoch' || lower === 'iter') {
      if (typeof val === 'number') detectedStep = Math.round(val);
    }
    if (lower === 'line') {
      if (typeof val === 'number') detectedLine = Math.round(val);
      continue;
    }

    vars[key] = val;
    if (METRIC_KEYS.has(lower) && typeof val === 'number') {
      metrics[lower] = val;
    }
  }

  if (matchCount === 0) return null;

  return {
    line: detectedLine ?? lineHint,
    step: detectedStep ?? stepHint,
    vars,
    metrics,
  };
}
