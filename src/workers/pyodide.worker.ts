/// <reference lib="webworker" />

interface PyodideInterface {
  loadPackage(packages: string | string[]): Promise<void>;
  runPythonAsync(code: string): Promise<unknown>;
  globals: {
    set(key: string, value: unknown): void;
    get(key: string): unknown;
  };
  setStdout(options: { batched: (msg: string) => void }): void;
  setStderr(options: { batched: (msg: string) => void }): void;
}

const PYODIDE_VERSION = '0.27.3';
const PYODIDE_CDN = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;

let pyodideInstance: PyodideInterface | null = null;
let initPromise: Promise<PyodideInterface> | null = null;

const TRACER_PRELUDE = `
import ast
import json
import math
import numpy as np

__TRACE_FRAMES__ = []
__MAX_RAW_FRAMES__ = 2500
__STEP_COUNTER__ = 0
__ON_FRAME_CB__ = None
__METRIC_KEYS__ = {"loss", "mse", "mae", "inertia", "cost", "error", "accuracy", "r2"}
__IGNORED_VARS__ = {"np", "math", "json", "ast", "emit"}

def __serialize_val__(val):
    if isinstance(val, (bool,)):
        return bool(val)
    if isinstance(val, (int, np.integer)):
        return int(val)
    if isinstance(val, (float, np.floating)):
        f = float(val)
        if math.isnan(f) or math.isinf(f):
            return None
        return round(f, 4)
    if isinstance(val, str):
        return val[:120]
    if isinstance(val, np.ndarray):
        arr = val
        shape = list(arr.shape)
        if arr.size <= 300:
            if arr.ndim == 1:
                return [round(float(x), 4) if not (math.isnan(float(x)) or math.isinf(float(x))) else None for x in arr.tolist()]
            elif arr.ndim == 2:
                return [[round(float(x), 4) if not (math.isnan(float(x)) or math.isinf(float(x))) else None for x in row] for row in arr.tolist()]
        flat = arr.ravel()
        indices = np.linspace(0, flat.size - 1, num=min(200, flat.size), dtype=int)
        sample = [round(float(flat[i]), 4) for i in indices]
        return {
            "__sampled__": True,
            "shape": shape,
            "sample": sample,
            "min": round(float(np.min(flat)), 4),
            "max": round(float(np.max(flat)), 4),
        }
    if isinstance(val, (list, tuple)):
        if len(val) <= 300 and all(isinstance(x, (int, float, np.integer, np.floating)) for x in val):
            return [round(float(x), 4) for x in val]
        if len(val) <= 300 and all(isinstance(x, (list, tuple)) and len(x) <= 10 for x in val):
            return [[round(float(c), 4) if isinstance(c, (int, float, np.integer, np.floating)) else c for c in row] for row in val]
        return str(val)[:120]
    return None

def __capture_frame__(line, step_val, local_dict, explicit_kwargs=None):
    global __STEP_COUNTER__
    if len(__TRACE_FRAMES__) >= __MAX_RAW_FRAMES__:
        return
    __STEP_COUNTER__ += 1
    actual_step = int(step_val) if step_val is not None else __STEP_COUNTER__
    vars_out = {}
    metrics_out = {}
    shapes_out = {}

    source = dict(local_dict)
    if explicit_kwargs:
        source.update(explicit_kwargs)

    for k, v in source.items():
        if k.startswith("_") or k in __IGNORED_VARS__:
            continue
        if isinstance(v, np.ndarray):
            shapes_out[k] = list(v.shape)
        sv = __serialize_val__(v)
        if sv is not None:
            vars_out[k] = sv
            if k.lower() in __METRIC_KEYS__ and isinstance(sv, (int, float)):
                metrics_out[k.lower()] = sv

    frame = {
        "line": int(line),
        "step": actual_step,
        "vars": vars_out,
        "metrics": metrics_out,
    }
    if shapes_out:
        frame["shapes"] = shapes_out
    __TRACE_FRAMES__.append(frame)
    if __ON_FRAME_CB__ is not None:
        try:
            __ON_FRAME_CB__(json.dumps(frame))
        except Exception:
            pass

def emit(line=0, step=None, **kwargs):
    __capture_frame__(line, step, {}, kwargs)

class __AutoInstrumentor__(ast.NodeTransformer):
    def __init__(self):
        self.loop_depth = 0

    def _has_explicit_emit(self, node):
        for child in ast.walk(node):
            if isinstance(child, ast.Call) and isinstance(child.func, ast.Name) and child.func.id == "emit":
                return True
        return False

    def _make_emit_stmt(self, lineno, step_expr=None):
        step_node = step_expr if step_expr is not None else ast.Constant(value=None)
        call = ast.Call(
            func=ast.Name(id="__capture_frame__", ctx=ast.Load()),
            args=[
                ast.Constant(value=lineno),
                step_node,
                ast.Call(func=ast.Name(id="locals", ctx=ast.Load()), args=[], keywords=[]),
            ],
            keywords=[],
        )
        return ast.Expr(value=call)

    def visit_For(self, node):
        self.loop_depth += 1
        self.generic_visit(node)
        if self.loop_depth == 1 and not self._has_explicit_emit(node) and node.body:
            last_line = getattr(node.body[-1], "lineno", node.lineno)
            step_expr = None
            if isinstance(node.target, ast.Name) and node.target.id in ("step", "i", "iter", "epoch"):
                step_expr = ast.BinOp(
                    left=ast.Name(id=node.target.id, ctx=ast.Load()),
                    op=ast.Add(),
                    right=ast.Constant(value=1),
                )
            emit_stmt = self._make_emit_stmt(last_line, step_expr)
            ast.fix_missing_locations(emit_stmt)
            node.body.append(emit_stmt)
        self.loop_depth -= 1
        return node

    def visit_While(self, node):
        self.loop_depth += 1
        self.generic_visit(node)
        if self.loop_depth == 1 and not self._has_explicit_emit(node) and node.body:
            last_line = getattr(node.body[-1], "lineno", node.lineno)
            emit_stmt = self._make_emit_stmt(last_line, None)
            ast.fix_missing_locations(emit_stmt)
            node.body.append(emit_stmt)
        self.loop_depth -= 1
        return node

def __run_traced__(user_code):
    global __TRACE_FRAMES__, __STEP_COUNTER__
    __TRACE_FRAMES__ = []
    __STEP_COUNTER__ = 0
    tree = ast.parse(user_code, mode="exec")
    has_emit = any(
        isinstance(n, ast.Call) and isinstance(n.func, ast.Name) and n.func.id == "emit"
        for n in ast.walk(tree)
    )
    if not has_emit:
        tree = __AutoInstrumentor__().visit(tree)
        ast.fix_missing_locations(tree)
    compiled = compile(tree, "<user_code>", "exec")
    exec_env = {"np": np, "math": math, "emit": emit, "__capture_frame__": __capture_frame__}
    exec(compiled, exec_env, exec_env)
    if len(__TRACE_FRAMES__) == 0 and tree.body:
        last_line = getattr(tree.body[-1], "lineno", 1)
        __capture_frame__(last_line, 1, exec_env)
    return json.dumps(__TRACE_FRAMES__)
`;

const CACHE_NAME = `pyodide-cdn-${PYODIDE_VERSION}`;
let cacheInstalled = false;

/**
 * Cache-first fetch for every Pyodide CDN resource.
 *
 * Pyodide itself fetches pyodide.asm.wasm, python_stdlib.zip and the numpy
 * wheel through fetch(), so patching fetch inside this worker is the only
 * single point that intercepts all of them. The previous implementation only
 * cached pyodide.js, which was never loaded, so offline reuse did not work.
 */
function installCdnCache(): void {
  if (cacheInstalled || !('caches' in self)) return;
  cacheInstalled = true;

  const nativeFetch = self.fetch.bind(self);
  self.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url =
      typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (!url.startsWith(PYODIDE_CDN)) return nativeFetch(input, init);

    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(url);
    if (cached) return cached;

    const response = await nativeFetch(input, init);
    if (response.ok) await cache.put(url, response.clone());
    return response;
  };
}

/**
 * Module imports bypass a patched fetch, so fetch the entry manually and
 * import it from a blob URL. pyodide.mjs is self-contained (no relative
 * imports), which makes this safe.
 */
async function loadPyodideModule(): Promise<{
  loadPyodide: (options: { indexURL: string }) => Promise<PyodideInterface>;
}> {
  const moduleUrl = `${PYODIDE_CDN}pyodide.mjs`;
  const response = await fetch(moduleUrl);
  if (!response.ok) {
    throw new Error(`Failed to fetch Pyodide runtime: HTTP ${response.status}`);
  }
  const blobUrl = URL.createObjectURL(new Blob([await response.text()], { type: 'text/javascript' }));
  try {
    return (await import(/* @vite-ignore */ blobUrl)) as {
      loadPyodide: (options: { indexURL: string }) => Promise<PyodideInterface>;
    };
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

async function ensurePyodide(): Promise<PyodideInterface> {
  if (pyodideInstance) return pyodideInstance;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    self.postMessage({ type: 'status', status: 'loading-runtime' });

    installCdnCache();
    const mod = await loadPyodideModule();
    const pyodide: PyodideInterface = await mod.loadPyodide({
      indexURL: PYODIDE_CDN,
    });

    self.postMessage({ type: 'status', status: 'loading-numpy' });
    await pyodide.loadPackage('numpy');
    await pyodide.runPythonAsync(TRACER_PRELUDE);

    pyodideInstance = pyodide;
    self.postMessage({ type: 'status', status: 'ready' });
    return pyodide;
  })();

  return initPromise;
}

self.onmessage = async (event: MessageEvent) => {
  const msg = event.data;
  if (msg.type === 'preload') {
    try {
      await ensurePyodide();
    } catch (err) {
      self.postMessage({
        type: 'error',
        error: err instanceof Error ? err.message : String(err),
      });
    }
    return;
  }

  if (msg.type === 'run') {
    const start = performance.now();
    const stdoutLines: string[] = [];
    let lastStreamAt = 0;
    try {
      const pyodide = await ensurePyodide();
      pyodide.setStdout({
        batched: (text: string) => {
          stdoutLines.push(text);
          self.postMessage({ type: 'stdout', runId: msg.runId, line: text });
        },
      });
      pyodide.setStderr({
        batched: (text: string) => {
          const line = `[stderr] ${text}`;
          stdoutLines.push(line);
          self.postMessage({ type: 'stdout', runId: msg.runId, line });
        },
      });

      pyodide.globals.set('__ON_FRAME_CB__', (frameJson: string) => {
        const now = performance.now();
        if (lastStreamAt === 0 || now - lastStreamAt >= 32) {
          lastStreamAt = now;
          try {
            const frame = JSON.parse(frameJson);
            self.postMessage({ type: 'frame', runId: msg.runId, frame });
          } catch {
            // Ignore malformed streaming frame
          }
        }
      });

      pyodide.globals.set('__USER_CODE__', msg.code);
      const rawJson = (await pyodide.runPythonAsync('__run_traced__(__USER_CODE__)')) as string;
      const frames = JSON.parse(rawJson);
      const durationMs = Math.round(performance.now() - start);

      self.postMessage({
        type: 'result',
        runId: msg.runId,
        frames,
        stdout: stdoutLines.join('\n'),
        durationMs,
      });
    } catch (err) {
      self.postMessage({
        type: 'result',
        runId: msg.runId,
        frames: [],
        stdout: stdoutLines.join('\n'),
        durationMs: Math.round(performance.now() - start),
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
};
