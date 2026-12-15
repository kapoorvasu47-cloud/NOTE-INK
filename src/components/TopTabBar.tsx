import React, { useState } from 'react';
import { Columns2, FileUp, Home, Moon, Plus, Sun, X } from 'lucide-react';
import type { NotebookDocument, WorkspaceTheme } from '../types/notes';
import { PWAInstallButton } from './PWAInstallButton';

interface TopTabBarProps {
  notebooks: NotebookDocument[];
  openTabIds: string[];
  activeTabId: string;
  theme: WorkspaceTheme;
  splitEnabled: boolean;
  splitPdfCount: number;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  onCreateNotebook: () => void;
  onOpenLibrary: () => void;
  onOpenPdfPicker: () => void;
  onToggleSplit: () => void;
  onRenameNotebook: (id: string, title: string) => void;
  onToggleTheme: () => void;
}

export const TopTabBar: React.FC<TopTabBarProps> = React.memo(({
  notebooks,
  openTabIds,
  activeTabId,
  theme,
  splitEnabled,
  splitPdfCount,
  onSelectTab,
  onCloseTab,
  onCreateNotebook,
  onOpenLibrary,
  onOpenPdfPicker,
  onToggleSplit,
  onRenameNotebook,
  onToggleTheme,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');

  const isNavy = theme === 'navy';
  const openDocs = openTabIds
    .map((id) => notebooks.find((n) => n.id === id))
    .filter((n): n is NotebookDocument => Boolean(n));

  const commitRename = (id: string) => {
    const trimmed = draftTitle.trim();
    if (trimmed) {
      onRenameNotebook(id, trimmed);
    }
    setEditingId(null);
  };

  return (
    <header
      className={`h-10 px-2.5 flex items-center justify-between gap-4 select-none shrink-0 ${
        isNavy
          ? 'bg-[#162C54] text-slate-100 border-b border-white/10'
          : 'bg-[#E2E4E8] text-slate-800 border-b border-slate-300'
      }`}
    >
      {/* Left: Home + Document Tabs + New Tab */}
      <div className="flex items-center gap-1 min-w-0 flex-1 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={onOpenLibrary}
          aria-label="Back to folders and journals"
          title="Folders & Journals Home"
          className={`h-7 px-2 rounded-md inline-flex items-center gap-1.5 text-xs font-medium shrink-0 transition-colors ${
            isNavy
              ? 'text-blue-100 hover:bg-white/10'
              : 'text-slate-700 hover:bg-black/5'
          }`}
        >
          <Home className="w-4 h-4" />
          <span className="hidden sm:inline">Journals</span>
        </button>

        <div className="flex items-end gap-1 ml-1 min-w-0 overflow-x-auto no-scrollbar">
          {openDocs.map((doc) => {
            const isActive = doc.id === activeTabId;
            const isEditing = editingId === doc.id;

            return (
              <div
                key={doc.id}
                className={`group h-8 max-w-[200px] rounded-t-lg px-2.5 flex items-center gap-1.5 text-xs transition-colors shrink-0 ${
                  isActive
                    ? isNavy
                      ? 'bg-[#1D396C] text-white font-semibold'
                      : 'bg-[#F3F4F6] text-slate-900 font-semibold border-t border-x border-slate-300'
                    : isNavy
                      ? 'text-blue-200/80 hover:bg-white/10'
                      : 'text-slate-600 hover:bg-black/5'
                }`}
              >
                {isEditing ? (
                  <input
                    autoFocus
                    value={draftTitle}
                    aria-label="Rename notebook"
                    onChange={(e) => setDraftTitle(e.target.value)}
                    onBlur={() => commitRename(doc.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitRename(doc.id);
                      if (e.key === 'Escape') setEditingId(null);
                    }}
                    className="w-28 bg-white text-slate-900 px-1.5 py-0.5 rounded text-xs outline-none"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => onSelectTab(doc.id)}
                    onDoubleClick={() => {
                      setEditingId(doc.id);
                      setDraftTitle(doc.title);
                    }}
                    title="Click to switch, double-click to rename"
                    className="truncate max-w-[140px] text-left py-1 whitespace-nowrap"
                  >
                    {doc.title}
                  </button>
                )}

                {openDocs.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCloseTab(doc.id);
                    }}
                    aria-label={`Close tab ${doc.title}`}
                    className={`p-0.5 rounded opacity-70 hover:opacity-100 transition-opacity ${
                      isNavy ? 'hover:bg-white/15' : 'hover:bg-black/10'
                    }`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onCreateNotebook}
          aria-label="New notebook tab"
          title="New blank notebook"
          className={`h-7 w-7 ml-0.5 rounded-md inline-flex items-center justify-center shrink-0 transition-colors ${
            isNavy ? 'text-blue-100 hover:bg-white/10' : 'text-slate-700 hover:bg-black/5'
          }`}
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>

      {/* Right: Split Screen + Open PDF + Theme Switcher */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <button
          type="button"
          onClick={onToggleSplit}
          data-testid="toggle-split-view-btn"
          aria-pressed={splitEnabled}
          title="Split Screen: Read PDFs on one side and write notes on the other"
          className={`h-7 px-2.5 rounded-md inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
            splitEnabled
              ? 'bg-blue-500 text-white shadow-sm hover:bg-blue-400'
              : isNavy
                ? 'bg-white/12 hover:bg-white/22 text-blue-100'
                : 'bg-white hover:bg-slate-50 text-slate-800 border border-slate-300'
          }`}
        >
          <Columns2 className="w-3.5 h-3.5" />
          <span>Split View</span>
          {splitEnabled && splitPdfCount > 0 && (
            <span className="px-1 py-0.2 rounded bg-white/20 text-[10px] font-mono tabular-nums">
              {splitPdfCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onOpenPdfPicker}
          title="Open one or multiple PDF files (or drag & drop PDFs anywhere)"
          className={`h-7 px-2.5 rounded-md inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
            isNavy
              ? 'bg-white/15 hover:bg-white/25 text-white'
              : 'bg-white hover:bg-slate-50 text-slate-800 border border-slate-300'
          }`}
        >
          <FileUp className="w-3.5 h-3.5" />
          <span>Open PDFs</span>
        </button>

        <PWAInstallButton theme={theme} />

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={isNavy ? 'Switch to Classic Light theme' : 'Switch to Navy Studio theme'}
          title={isNavy ? 'Switch to Classic Light theme' : 'Switch to Navy Studio theme'}
          className={`h-7 px-2.5 rounded-md inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
            isNavy
              ? 'hover:bg-white/10 text-blue-100'
              : 'hover:bg-black/5 text-slate-700'
          }`}
        >
          {isNavy ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          <span className="hidden md:inline">{isNavy ? 'Light Bar' : 'Navy Bar'}</span>
        </button>
      </div>
    </header>
  );
});
