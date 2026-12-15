import type { LanguageId, ProblemProgress, RuntimeAvailability } from '@/types/trace';

export interface PersistedState {
  activeProblemId: string;
  theme: 'obsidian' | 'slate';
  progress: Record<string, ProblemProgress>;
}

const STORAGE_KEY = 'ml-code-visualizer-state-v1';

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export async function loadPersistedState(): Promise<PersistedState | null> {
  if (isTauriRuntime()) {
    try {
      const { LazyStore } = await import('@tauri-apps/plugin-store');
      const store = new LazyStore('progress.json');
      const data = await store.get<PersistedState>('state');
      if (data) return data;
    } catch {
      // Fallback to localStorage
    }
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as PersistedState) : null;
  } catch {
    return null;
  }
}

export async function savePersistedState(state: PersistedState): Promise<void> {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }

  if (isTauriRuntime()) {
    try {
      const { LazyStore } = await import('@tauri-apps/plugin-store');
      const store = new LazyStore('progress.json');
      await store.set('state', state);
      await store.save();
    } catch {
      // Ignore Tauri store errors
    }
  }
}

export async function exportTraceJson(filename: string, content: string): Promise<string> {
  if (isTauriRuntime()) {
    const { invoke } = await import('@tauri-apps/api/core');
    return await invoke<string>('export_trace_to_downloads', { filename, content });
  }

  // Browser dev fallback: trigger file download
  const blob = new Blob([content], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  return `Downloads/${filename}`;
}

export async function subscribeMenuActions(
  handler: (action: string) => void
): Promise<() => void> {
  if (!isTauriRuntime()) return () => {};
  try {
    const { listen } = await import('@tauri-apps/api/event');
    const unlisten = await listen<string>('menu-action', (event) => {
      handler(event.payload);
    });
    return unlisten;
  } catch {
    return () => {};
  }
}

export async function windowMinimize(): Promise<void> {
  if (!isTauriRuntime()) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().minimize();
}

export async function windowToggleMaximize(): Promise<void> {
  if (!isTauriRuntime()) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().toggleMaximize();
}

export async function windowClose(): Promise<void> {
  if (!isTauriRuntime()) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().close();
}

export async function detectAvailableRuntimes(): Promise<RuntimeAvailability[]> {
  if (!isTauriRuntime()) return [];
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    return await invoke<RuntimeAvailability[]>('detect_available_runtimes');
  } catch {
    return [];
  }
}

export interface NativeRunCallbacks {
  onStdoutLine: (line: string, isStderr: boolean) => void;
  onDone: (durationMs: number, error?: string) => void;
}

export async function startNativeRun(
  runId: number,
  language: LanguageId,
  code: string,
  callbacks: NativeRunCallbacks
): Promise<() => void> {
  if (!isTauriRuntime()) {
    throw new Error('Native language execution requires the Tauri desktop app (Python & JS/TS work in browser).');
  }

  const { invoke } = await import('@tauri-apps/api/core');
  const { listen } = await import('@tauri-apps/api/event');

  const unlistenStdout = await listen<{ run_id: number; line: string; is_stderr: boolean }>(
    'native-run-stdout',
    (event) => {
      if (event.payload.run_id === runId) {
        callbacks.onStdoutLine(event.payload.line, event.payload.is_stderr);
      }
    }
  );

  const unlistenDone = await listen<{ run_id: number; duration_ms: number; error?: string | null }>(
    'native-run-done',
    (event) => {
      if (event.payload.run_id === runId) {
        unlistenStdout();
        unlistenDone();
        callbacks.onDone(event.payload.duration_ms, event.payload.error ?? undefined);
      }
    }
  );

  try {
    await invoke('run_native_code', { runId, language, code });
  } catch (err) {
    unlistenStdout();
    unlistenDone();
    throw err;
  }

  return () => {
    unlistenStdout();
    unlistenDone();
  };
}

export async function stopNativeRun(): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('stop_native_run');
  } catch {
    // Ignore stop errors
  }
}
