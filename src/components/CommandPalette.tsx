import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Code2, Download, Palette, Search, Trash2 } from 'lucide-react';
import type { ProblemDefinition } from '@/types/trace';

interface CommandItem {
  id: string;
  label: string;
  hint?: string;
  icon: React.ReactNode;
  action: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  problems: ProblemDefinition[];
  theme: 'obsidian' | 'slate';
  onClose: () => void;
  onSelectProblem: (id: string) => void;
  onToggleTheme: () => void;
  onExportTrace: () => void;
  onResetProgress: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  problems,
  theme,
  onClose,
  onSelectProblem,
  onToggleTheme,
  onExportTrace,
  onResetProgress,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);

  const items: CommandItem[] = useMemo(() => {
    const problemItems: CommandItem[] = problems.map((p) => ({
      id: `problem-${p.id}`,
      label: `Switch to ${p.title}`,
      hint: p.difficulty,
      icon: <Code2 className="w-3.5 h-3.5 text-[#5EEAD4]" />,
      action: () => onSelectProblem(p.id),
    }));

    const utilityItems: CommandItem[] = [
      {
        id: 'toggle-theme',
        label: `Switch Theme (current: ${theme === 'obsidian' ? 'Obsidian Teal' : 'Midnight Slate'})`,
        hint: 'Theme',
        icon: <Palette className="w-3.5 h-3.5 text-white/60" />,
        action: onToggleTheme,
      },
      {
        id: 'export-trace',
        label: 'Export trace.json to Downloads',
        hint: '⌘E',
        icon: <Download className="w-3.5 h-3.5 text-white/60" />,
        action: onExportTrace,
      },
      {
        id: 'reset-progress',
        label: 'Clear Saved Progress & Code',
        hint: 'Reset',
        icon: <Trash2 className="w-3.5 h-3.5 text-rose-400" />,
        action: onResetProgress,
      },
    ];

    const all = [...problemItems, ...utilityItems];
    if (!query.trim()) return all;
    const q = query.toLowerCase();
    return all.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.hint && item.hint.toLowerCase().includes(q))
    );
  }, [problems, theme, query, onSelectProblem, onToggleTheme, onExportTrace, onResetProgress]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIdx(0);
    }
  }, [open]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIdx((i) => (items.length ? (i + 1) % items.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIdx((i) => (items.length ? (i - 1 + items.length) % items.length : 0));
      } else if (e.key === 'Enter' && items[selectedIdx]) {
        e.preventDefault();
        items[selectedIdx].action();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, items, selectedIdx, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.12 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-start justify-center pt-[14vh] px-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -6 }}
            transition={{ duration: 0.12 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-xl border border-white/[0.12] bg-[#13161D]/95 backdrop-blur-xl shadow-2xl overflow-hidden"
          >
            <div className="flex items-center gap-2.5 px-3.5 py-2.5 border-b border-white/[0.08]">
              <Search className="w-4 h-4 text-white/40" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Type a command or problem name…"
                className="w-full bg-transparent text-xs text-white placeholder-white/35 outline-none"
              />
              <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/[0.07] text-white/45">
                ESC
              </kbd>
            </div>

            <div className="max-h-72 overflow-y-auto p-1.5 space-y-0.5">
              {items.length === 0 ? (
                <div className="py-6 text-center text-xs text-white/35">No matching commands</div>
              ) : (
                items.map((item, idx) => {
                  const active = idx === selectedIdx;
                  return (
                    <button
                      key={item.id}
                      onMouseEnter={() => setSelectedIdx(idx)}
                      onClick={() => {
                        item.action();
                        onClose();
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-left transition-colors ${
                        active ? 'bg-[#5EEAD4]/15 text-white' : 'text-white/70 hover:bg-white/[0.05]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {item.icon}
                        <span className="text-xs truncate">{item.label}</span>
                      </div>
                      {item.hint && (
                        <span className="text-[10.5px] font-mono text-white/40 ml-2 shrink-0">
                          {item.hint}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
