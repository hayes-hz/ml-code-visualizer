import type { ProblemProgress } from '@/types/trace';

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
