import React, { useEffect, useRef } from 'react';
import Editor, { loader, type OnMount } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import { Code2, RotateCcw } from 'lucide-react';
import { LANGUAGE_CONFIGS, LANGUAGE_MAP } from '@/lib/languages';
import type { LanguageId, RuntimeAvailability } from '@/types/trace';

// Use local bundled monaco-editor so the app works 100% offline
loader.config({ monaco });

interface CodeEditorPaneProps {
  code: string;
  language: LanguageId;
  availabilities: Record<LanguageId, RuntimeAvailability>;
  activeLine: number | null;
  onChange: (value: string) => void;
  onChangeLanguage: (lang: LanguageId) => void;
  onReset: () => void;
  onRun: () => void;
}

export const CodeEditorPane: React.FC<CodeEditorPaneProps> = ({
  code,
  language,
  availabilities,
  activeLine,
  onChange,
  onChangeLanguage,
  onReset,
  onRun,
}) => {
  const langConfig = LANGUAGE_MAP[language];
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const decorationsRef = useRef<monaco.editor.IEditorDecorationsCollection | null>(null);

  const handleMount: OnMount = (editor, monacoInstance) => {
    editorRef.current = editor;
    decorationsRef.current = editor.createDecorationsCollection([]);

    monacoInstance.editor.defineTheme('ml-obsidian', {
      base: 'vs-dark',
      inherit: true,
      rules: [
        { token: 'comment', foreground: '5C6370', fontStyle: 'italic' },
        { token: 'keyword', foreground: '5EEAD4' },
        { token: 'number', foreground: 'FBBF24' },
        { token: 'string', foreground: 'A7F3D0' },
      ],
      colors: {
        'editor.background': '#0B0D11',
        'editor.lineHighlightBackground': '#FFFFFF06',
        'editorLineNumber.foreground': '#4B5263',
        'editorLineNumber.activeForeground': '#5EEAD4',
        'editor.selectionBackground': '#5EEAD425',
      },
    });
    monacoInstance.editor.setTheme('ml-obsidian');

    editor.addCommand(monacoInstance.KeyMod.CtrlCmd | monacoInstance.KeyCode.Enter, () => {
      onRun();
    });
  };

  useEffect(() => {
    const editor = editorRef.current;
    const collection = decorationsRef.current;
    if (!editor || !collection) return;

    if (activeLine && activeLine > 0) {
      const model = editor.getModel();
      const maxLine = model ? model.getLineCount() : activeLine;
      const safeLine = Math.min(activeLine, maxLine);

      collection.set([
        {
          range: new monaco.Range(safeLine, 1, safeLine, 1),
          options: {
            isWholeLine: true,
            className: 'trace-active-line',
            linesDecorationsClassName: 'trace-active-gutter',
          },
        },
      ]);
      editor.revealLineInCenterIfOutsideViewport(safeLine);
    } else {
      collection.set([]);
    }
  }, [activeLine]);

  return (
    <section className="flex-1 min-w-[320px] flex flex-col border-r border-white/[0.08] bg-[var(--bg-base)] overflow-hidden">
      <div className="h-9 shrink-0 px-3.5 border-b border-white/[0.06] flex items-center justify-between bg-[var(--bg-elevated)]/40">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-mono text-white/65">{langConfig.filename}</span>
          {activeLine ? (
            <span className="text-[10.5px] font-mono px-1.5 py-0.5 rounded bg-[#5EEAD4]/15 text-[#5EEAD4] transition-opacity duration-120">
              L{activeLine}
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-1.5">
          <div className="flex items-center gap-1 px-2 py-0.5 rounded bg-white/[0.04] border border-white/[0.08]">
            <Code2 className="w-3 h-3 text-[#5EEAD4]" />
            <select
              value={language}
              onChange={(e) => onChangeLanguage(e.target.value as LanguageId)}
              aria-label="Select Language"
              className="bg-transparent text-[11px] font-mono text-white/80 outline-none cursor-pointer"
            >
              {LANGUAGE_CONFIGS.map((cfg) => {
                const avail = availabilities[cfg.id];
                const tag =
                  cfg.runtimeKind !== 'native'
                    ? cfg.badge
                    : avail?.available
                    ? 'Native ✓'
                    : 'Native (not found)';
                return (
                  <option
                    key={cfg.id}
                    value={cfg.id}
                    className="bg-[#13161D] text-white"
                  >
                    {cfg.label} · {tag}
                  </option>
                );
              })}
            </select>
          </div>
          <button
            onClick={onReset}
            title="Reset to starter code"
            className="flex items-center gap-1 px-2 py-1 rounded text-[11px] text-white/45 hover:text-white/85 hover:bg-white/[0.05] transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0">
        <Editor
          height="100%"
          language={langConfig.monacoLanguage}
          value={code}
          onChange={(val) => onChange(val ?? '')}
          onMount={handleMount}
          options={{
            fontFamily: '"JetBrains Mono", monospace',
            fontSize: 13,
            lineHeight: 21,
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            padding: { top: 14, bottom: 14 },
            renderLineHighlight: 'line',
            smoothScrolling: true,
            cursorBlinking: 'smooth',
            automaticLayout: true,
            tabSize: 4,
          }}
        />
      </div>
    </section>
  );
};
