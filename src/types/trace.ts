export interface SampledArray {
  __sampled__: true;
  shape: number[];
  sample: number[];
  min: number;
  max: number;
}

export type TraceValue =
  | number
  | string
  | boolean
  | null
  | number[]
  | number[][]
  | SampledArray;

export interface TraceFrame {
  line: number;
  step: number;
  vars: Record<string, TraceValue>;
  metrics: Record<string, number>;
  shapes?: Record<string, number[]>;
}

export interface FrameDelta {
  line: number;
  step: number;
  varsChanged: Record<string, TraceValue>;
  varsRemoved?: string[];
  metricsChanged: Record<string, number>;
  shapesChanged?: Record<string, number[]>;
}

export interface CompressedTrace {
  totalFrames: number;
  keyframeInterval: number;
  keyframes: Record<number, TraceFrame>;
  deltas: Record<number, FrameDelta>;
}

export type LanguageId =
  | 'python'
  | 'javascript'
  | 'typescript'
  | 'cpp'
  | 'c'
  | 'rust'
  | 'go'
  | 'java'
  | 'ruby'
  | 'php'
  | 'shell';

export type RuntimeKind = 'worker-pyodide' | 'worker-js' | 'native';

export type RuntimeStatus =
  | 'idle'
  | 'loading-runtime'
  | 'loading-numpy'
  | 'ready'
  | 'running'
  | 'error';

export interface RuntimeAvailability {
  id: LanguageId;
  available: boolean;
  kind: RuntimeKind;
  command?: string;
  version?: string;
}

export type ProblemType = 'gradient-descent' | 'linear-regression' | 'kmeans' | 'universal' | string;

export interface ProblemDefinition {
  id: string;
  title: string;
  subtitle: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  type: ProblemType;
  description: string;
  starterCode: string;
  defaultLanguage?: LanguageId;
  starterCodes?: Partial<Record<LanguageId, string>>;
  passCondition: {
    metric: string;
    op: '<' | '<=' | '>' | '>=';
    target: number;
    description: string;
  };
  tags: string[];
}

export interface ProblemProgress {
  code: string;
  language?: LanguageId;
  codeByLanguage?: Partial<Record<LanguageId, string>>;
  passed: boolean;
  lastRunAt?: number;
  bestMetric?: number;
}

export interface WorkerRunResult {
  frames: TraceFrame[];
  rawCount: number;
  downsampled: boolean;
  stdout: string;
  durationMs: number;
  error?: string;
}
