import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  FileUp,
  Folder,
  FolderOpen,
  FolderPlus,
  Moon,
  Palette,
  Pencil,
  Plus,
  Search,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CoverStyle,
  FolderItem,
  NotebookDocument,
  PaperStyle,
  WorkspaceTheme,
} from '../types/notes';
import {
  countNotebooksInSubtree,
  filterNotebooksForFolder,
  getChildFolders,
  getFolderPath,
} from '../utils/folderTree';
import {
  COVER_LAYOUT_LIST,
  EXPANDED_COVER_COLORS,
  PAPER_STYLE_LABEL_MAP,
  PAPER_TEMPLATE_LIST,
} from '../utils/templates';
import { CoverArtwork } from './CoverArtwork';

interface JournalHomeViewProps {
  folders: FolderItem[];
  notebooks: NotebookDocument[];
  activeFolderId: string | null;
  theme: WorkspaceTheme;
  onSelectFolder: (folderId: string | null) => void;
  onOpenNotebook: (notebookId: string) => void;
  onCreateNotebook: (
    title: string,
    paperStyle: PaperStyle,
    folderId: string | null,
    coverColor: string,
    coverStyle: CoverStyle
  ) => void;
  onUpdateNotebookCover: (notebookId: string, coverStyle: CoverStyle, coverColor: string) => void;
  onDeleteNotebook: (notebookId: string) => void;
  onRenameNotebook: (notebookId: string, title: string) => void;
  onMoveNotebook: (notebookId: string, folderId: string | null) => void;
  onCreateFolder: (name: string, parentId: string | null, color: string) => void;
  onRenameFolder: (folderId: string, name: string) => void;
  onDeleteFolder: (folderId: string) => void;
  onOpenPdfPicker: () => void;
  onLoadSamplePdf: () => void;
  onToggleTheme: () => void;
}

const FOLDER_COLORS = ['#2563EB', '#0284C7', '#16A34A', '#D97706', '#DC2626', '#7C3AED'];

export const JournalHomeView: React.FC<JournalHomeViewProps> = ({
  folders,
  notebooks,
  activeFolderId,
  theme,
  onSelectFolder,
  onOpenNotebook,
  onCreateNotebook,
  onUpdateNotebookCover,
  onDeleteNotebook,
  onRenameNotebook,
  onMoveNotebook,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onOpenPdfPicker,
  onLoadSamplePdf,
  onToggleTheme,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedFolderIds, setExpandedFolderIds] = useState<Set<string>>(
    () => new Set(folders.map((f) => f.id))
  );

  // Create Folder / Subfolder dialog state
  const [folderDialog, setFolderDialog] = useState<{
    open: boolean;
    parentId: string | null;
    name: string;
    color: string;
  }>({ open: false, parentId: null, name: '', color: FOLDER_COLORS[0] });

  // Create Journal dialog state
  const [journalDialog, setJournalDialog] = useState<{
    open: boolean;
    title: string;
    paperStyle: PaperStyle;
    coverColor: string;
    coverStyle: CoverStyle;
  }>({
    open: false,
    title: '',
    paperStyle: theme === 'navy' ? 'cream-grid' : 'dot',
    coverColor: EXPANDED_COVER_COLORS[0],
    coverStyle: 'classic-spine',
  });

  // Edit Cover dialog state for existing journals
  const [coverDialog, setCoverDialog] = useState<{
    notebookId: string;
    title: string;
    subtitle: string;
    metaText: string;
    coverColor: string;
    coverStyle: CoverStyle;
  } | null>(null);

  // Inline rename states
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [folderDraftName, setFolderDraftName] = useState('');
  const [renamingNotebookId, setRenamingNotebookId] = useState<string | null>(null);
  const [notebookDraftTitle, setNotebookDraftTitle] = useState('');

  const isNavy = theme === 'navy';

  const breadcrumbPath = useMemo(
    () => getFolderPath(folders, activeFolderId),
    [folders, activeFolderId]
  );

  const currentSubfolders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      return folders.filter((f) => f.name.toLowerCase().includes(q));
    }
    return getChildFolders(folders, activeFolderId);
  }, [folders, activeFolderId, searchQuery]);

  const visibleNotebooks = useMemo(
    () => filterNotebooksForFolder(notebooks, activeFolderId, searchQuery),
    [notebooks, activeFolderId, searchQuery]
  );

  // Flat indented list for "Move to folder" selects
  const flatFolderOptions = useMemo(() => {
    const out: Array<{ id: string; label: string }> = [];
    const walk = (parentId: string | null, depth: number) => {
      const children = getChildFolders(folders, parentId);
      for (const child of children) {
        const prefix = depth > 0 ? `${'— '.repeat(depth)}` : '';
        out.push({ id: child.id, label: `${prefix}${child.name}` });
        walk(child.id, depth + 1);
      }
    };
    walk(null, 0);
    return out;
  }, [folders]);

  const toggleExpand = (folderId: string) => {
    setExpandedFolderIds((prev) => {
      const next = new Set(prev);
      if (next.has(folderId)) next.delete(folderId);
      else next.add(folderId);
      return next;
    });
  };

  const openNewFolderModal = (parentId: string | null) => {
    if (parentId) {
      setExpandedFolderIds((prev) => new Set(prev).add(parentId));
    }
    setFolderDialog({
      open: true,
      parentId,
      name: '',
      color: FOLDER_COLORS[folders.length % FOLDER_COLORS.length],
    });
  };

  const handleSubmitFolder = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = folderDialog.name.trim();
    if (!trimmed) return;
    onCreateFolder(trimmed, folderDialog.parentId, folderDialog.color);
    setFolderDialog((prev) => ({ ...prev, open: false, name: '' }));
  };

  const handleSubmitJournal = (e: React.FormEvent) => {
    e.preventDefault();
    const title = journalDialog.title.trim() || `Journal ${notebooks.length + 1}`;
    onCreateNotebook(
      title,
      journalDialog.paperStyle,
      activeFolderId,
      journalDialog.coverColor,
      journalDialog.coverStyle
    );
    setJournalDialog((prev) => ({ ...prev, open: false, title: '' }));
  };

  const renderFolderTree = (parentId: string | null, depth = 0): React.ReactNode => {
    const children = getChildFolders(folders, parentId);
    if (children.length === 0) return null;

    return children.map((folder) => {
      const hasChildren = folders.some((f) => f.parentId === folder.id);
      const isExpanded = expandedFolderIds.has(folder.id);
      const isSelected = activeFolderId === folder.id;
      const totalItems = countNotebooksInSubtree(folders, notebooks, folder.id);

      return (
        <div key={folder.id}>
          <div
            className={`group flex items-center gap-1 rounded-lg pr-1.5 py-1.5 text-xs transition-colors ${
              isSelected
                ? isNavy
                  ? 'bg-[#1D396C] text-white font-semibold'
                  : 'bg-blue-50 text-blue-900 font-semibold'
                : isNavy
                  ? 'text-slate-300 hover:bg-white/8'
                  : 'text-slate-700 hover:bg-slate-200/70'
            }`}
            style={{ paddingLeft: `${8 + depth * 14}px` }}
          >
            {hasChildren ? (
              <button
                type="button"
                onClick={(ev) => {
                  ev.stopPropagation();
                  toggleExpand(folder.id);
                }}
                aria-label={isExpanded ? `Collapse ${folder.name}` : `Expand ${folder.name}`}
                className="w-4 h-4 flex items-center justify-center rounded shrink-0 opacity-80 hover:opacity-100"
              >
                {isExpanded ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
              </button>
            ) : (
              <span className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}

            <button
              type="button"
              onClick={() => onSelectFolder(folder.id)}
              className="flex-1 flex items-center gap-2 min-w-0 text-left"
            >
              {isSelected ? (
                <FolderOpen className="w-4 h-4 shrink-0" style={{ color: folder.color }} />
              ) : (
                <Folder className="w-4 h-4 shrink-0" style={{ color: folder.color }} />
              )}
              <span className="truncate">{folder.name}</span>
            </button>

            <span
              className={`text-[11px] tabular-nums shrink-0 mr-1 ${
                isSelected
                  ? isNavy
                    ? 'text-blue-200'
                    : 'text-blue-700'
                  : 'text-slate-400'
              }`}
            >
              {totalItems}
            </span>

            <button
              type="button"
              onClick={(ev) => {
                ev.stopPropagation();
                openNewFolderModal(folder.id);
              }}
              aria-label={`New subfolder in ${folder.name}`}
              title={`Add subfolder in ${folder.name}`}
              className={`opacity-0 group-hover:opacity-100 focus:opacity-100 p-0.5 rounded transition-opacity ${
                isNavy ? 'hover:bg-white/15 text-blue-200' : 'hover:bg-slate-300 text-slate-700'
              }`}
            >
              <FolderPlus className="w-3.5 h-3.5" />
            </button>
          </div>

          {hasChildren && isExpanded && <div>{renderFolderTree(folder.id, depth + 1)}</div>}
        </div>
      );
    });
  };

  const parentFolderName = folderDialog.parentId
    ? folders.find((f) => f.id === folderDialog.parentId)?.name ?? 'Folder'
    : 'All Journals';

  return (
    <div
      data-testid="journal-home-view"
      data-theme={theme}
      className={`h-screen w-screen flex flex-col overflow-hidden ${
        isNavy ? 'bg-[#16181D] text-slate-100' : 'bg-[#F5F4F0] text-slate-900'
      }`}
    >
      {/* Top Bar (Clean 3-Zone Microsoft Journal Header) */}
      <header
        className={`h-14 px-3 sm:px-5 flex items-center justify-between gap-2 sm:gap-6 border-b shrink-0 ${
          isNavy
            ? 'bg-[#162C54] border-white/10 text-white'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div className="flex items-center gap-2 sm:gap-3 shrink-0 min-w-0">
          <div
            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
              isNavy ? 'bg-white/15 text-blue-100' : 'bg-[#1D396C] text-white'
            }`}
          >
            <BookOpen className="w-4 h-4" />
          </div>
          <span className="text-sm sm:text-base font-bold tracking-tight whitespace-nowrap truncate">
            NoteInk Journal
          </span>
        </div>

        <div className="flex-1 max-w-md hidden sm:flex items-center relative">
          <Search
            className={`w-4 h-4 absolute left-3 pointer-events-none ${
              isNavy ? 'text-blue-200/70' : 'text-slate-400'
            }`}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search folders, journals, or PDFs..."
            aria-label="Search journals and folders"
            className={`w-full h-9 pl-9 pr-8 rounded-lg text-xs outline-none transition-colors ${
              isNavy
                ? 'bg-white/12 text-white placeholder:text-blue-200/70 focus:bg-white/18'
                : 'bg-slate-100 text-slate-900 placeholder:text-slate-500 focus:bg-white focus:ring-2 focus:ring-blue-500/30'
            }`}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2 p-1 opacity-70 hover:opacity-100"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenPdfPicker}
            aria-label="Import PDFs"
            title="Import PDFs"
            className={`h-8 sm:h-9 px-2.5 sm:px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              isNavy
                ? 'bg-white/12 hover:bg-white/20 text-white'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
            }`}
          >
            <FileUp className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Import PDFs</span>
          </button>

          <button
            type="button"
            onClick={() => openNewFolderModal(activeFolderId)}
            aria-label={activeFolderId ? 'New Subfolder' : 'New Folder'}
            title={activeFolderId ? 'New Subfolder' : 'New Folder'}
            className={`hidden md:inline-flex h-9 px-3 rounded-lg items-center gap-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              isNavy
                ? 'bg-white/12 hover:bg-white/20 text-white'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
            }`}
          >
            <FolderPlus className="w-3.5 h-3.5" />
            <span>{activeFolderId ? 'New Subfolder' : 'New Folder'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setJournalDialog({
                open: true,
                title: '',
                paperStyle: theme === 'navy' ? 'cream-grid' : 'dot',
                coverColor: EXPANDED_COVER_COLORS[notebooks.length % EXPANDED_COVER_COLORS.length],
                coverStyle:
                  COVER_LAYOUT_LIST[notebooks.length % COVER_LAYOUT_LIST.length].id,
              })
            }
            aria-label="New Journal"
            className={`h-8 sm:h-9 px-2.5 sm:px-3.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
              isNavy
                ? 'bg-blue-500 hover:bg-blue-400 text-white'
                : 'bg-[#1D396C] hover:bg-[#162C54] text-white'
            }`}
          >
            <Plus className="w-4 h-4" />
            <span className="sm:hidden">Journal</span>
            <span className="hidden sm:inline">New Journal</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isNavy ? 'Switch to Light theme' : 'Switch to Navy theme'}
            title={isNavy ? 'Switch to Light theme' : 'Switch to Navy theme'}
            className={`h-8 w-8 sm:h-9 sm:w-9 rounded-lg inline-flex items-center justify-center transition-colors ${
              isNavy ? 'hover:bg-white/15 text-blue-100' : 'hover:bg-slate-100 text-slate-700'
            }`}
          >
            {isNavy ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Split: Folder Tree Sidebar + Microsoft Journal Library Canvas */}
      <div className="flex-1 flex min-h-0">
        {/* Left Folder & Subfolder Tree */}
        <aside
          aria-label="Folders navigation"
          className={`w-64 shrink-0 border-r flex flex-col hidden md:flex ${
            isNavy ? 'bg-[#1B1D24] border-white/10' : 'bg-[#ECEAE4] border-slate-200'
          }`}
        >
          <div className="p-3 flex items-center justify-between">
            <span
              className={`text-xs font-semibold ${
                isNavy ? 'text-slate-400' : 'text-slate-600'
              }`}
            >
              Folders
            </span>
            <button
              type="button"
              onClick={() => openNewFolderModal(null)}
              aria-label="Create root folder"
              title="New top-level folder"
              className={`p-1 rounded-md transition-colors ${
                isNavy
                  ? 'hover:bg-white/10 text-blue-300'
                  : 'hover:bg-black/5 text-blue-700'
              }`}
            >
              <FolderPlus className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto workspace-scroll px-2 pb-4 space-y-1">
            <button
              type="button"
              onClick={() => onSelectFolder(null)}
              className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs transition-colors ${
                activeFolderId === null
                  ? isNavy
                    ? 'bg-[#1D396C] text-white font-semibold'
                    : 'bg-blue-50 text-blue-900 font-semibold'
                  : isNavy
                    ? 'text-slate-200 hover:bg-white/8'
                    : 'text-slate-800 hover:bg-slate-200/70'
              }`}
            >
              <span className="flex items-center gap-2">
                <BookOpen className="w-4 h-4" />
                <span>All Journals</span>
              </span>
              <span className="text-[11px] tabular-nums opacity-75">{notebooks.length}</span>
            </button>

            <div className="pt-1 space-y-0.5">{renderFolderTree(null)}</div>
          </div>

          <div
            className={`p-3 border-t ${
              isNavy ? 'border-white/10' : 'border-slate-300/70'
            }`}
          >
            <button
              type="button"
              onClick={onLoadSamplePdf}
              className={`w-full py-2 px-3 rounded-lg text-xs font-medium text-center transition-colors ${
                isNavy
                  ? 'bg-white/8 hover:bg-white/14 text-blue-200'
                  : 'bg-white hover:bg-slate-50 text-slate-800 border border-slate-300'
              }`}
            >
              Open Sample Study PDF
            </button>
          </div>
        </aside>

        {/* Right Stage: Breadcrumbs + Subfolders + Journal Covers Grid */}
        <main className="flex-1 overflow-y-auto workspace-scroll p-6 lg:p-8">
          <div className="max-w-6xl mx-auto space-y-8">
            {/* Breadcrumbs & Context Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <nav aria-label="Folder breadcrumb" className="flex items-center flex-wrap gap-1.5 text-sm">
                <button
                  type="button"
                  onClick={() => onSelectFolder(null)}
                  className={`font-semibold hover:underline ${
                    activeFolderId === null
                      ? isNavy
                        ? 'text-white'
                        : 'text-slate-900'
                      : isNavy
                        ? 'text-blue-300'
                        : 'text-blue-700'
                  }`}
                >
                  All Journals
                </button>
                {breadcrumbPath.map((crumb, idx) => {
                  const isLast = idx === breadcrumbPath.length - 1;
                  return (
                    <React.Fragment key={crumb.id}>
                      <ChevronRight className="w-4 h-4 opacity-50" />
                      <button
                        type="button"
                        onClick={() => onSelectFolder(crumb.id)}
                        className={`font-semibold hover:underline ${
                          isLast
                            ? isNavy
                              ? 'text-white'
                              : 'text-slate-900'
                            : isNavy
                              ? 'text-blue-300'
                              : 'text-blue-700'
                        }`}
                      >
                        {crumb.name}
                      </button>
                    </React.Fragment>
                  );
                })}
              </nav>

              <div className="flex items-center gap-2 md:hidden">
                <button
                  type="button"
                  onClick={() => openNewFolderModal(activeFolderId)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 ${
                    isNavy ? 'bg-white/10 text-white' : 'bg-white border border-slate-300 text-slate-800'
                  }`}
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  <span>{activeFolderId ? 'Subfolder' : 'Folder'}</span>
                </button>
              </div>
            </div>

            {/* Folders / Subfolders Section */}
            <section aria-label="Folders and subfolders">
              <div className="flex items-center justify-between mb-3">
                <h2
                  className={`text-xs font-semibold tracking-wide ${
                    isNavy ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  {activeFolderId ? 'Subfolders' : 'Folders'} ({currentSubfolders.length})
                </h2>
                <button
                  type="button"
                  onClick={() => openNewFolderModal(activeFolderId)}
                  className={`text-xs font-medium inline-flex items-center gap-1 hover:underline ${
                    isNavy ? 'text-blue-300' : 'text-blue-700'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{activeFolderId ? 'Add Subfolder' : 'Add Folder'}</span>
                </button>
              </div>

              {currentSubfolders.length === 0 ? (
                <div
                  className={`rounded-xl border border-dashed px-4 py-5 text-xs flex items-center justify-between ${
                    isNavy
                      ? 'border-white/15 text-slate-400 bg-white/[0.02]'
                      : 'border-slate-300 text-slate-500 bg-white/60'
                  }`}
                >
                  <span>
                    {activeFolderId
                      ? 'No subfolders inside this folder yet.'
                      : 'No folders match your search.'}
                  </span>
                  <button
                    type="button"
                    onClick={() => openNewFolderModal(activeFolderId)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                      isNavy
                        ? 'bg-white/10 hover:bg-white/15 text-white'
                        : 'bg-white hover:bg-slate-100 text-slate-800 border border-slate-300'
                    }`}
                  >
                    + Create {activeFolderId ? 'Subfolder' : 'Folder'}
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                  {currentSubfolders.map((folder) => {
                    const childCount = getChildFolders(folders, folder.id).length;
                    const docCount = countNotebooksInSubtree(folders, notebooks, folder.id);
                    const isRenaming = renamingFolderId === folder.id;

                    return (
                      <div
                        key={folder.id}
                        className={`group rounded-xl border p-3.5 flex flex-col justify-between transition-all ${
                          isNavy
                            ? 'bg-[#20232B] border-white/10 hover:border-white/25'
                            : 'bg-white border-slate-200 hover:border-slate-300 shadow-xs'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          {isRenaming ? (
                            <input
                              autoFocus
                              value={folderDraftName}
                              aria-label="Rename folder"
                              onChange={(e) => setFolderDraftName(e.target.value)}
                              onBlur={() => {
                                if (folderDraftName.trim()) {
                                  onRenameFolder(folder.id, folderDraftName.trim());
                                }
                                setRenamingFolderId(null);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  if (folderDraftName.trim()) {
                                    onRenameFolder(folder.id, folderDraftName.trim());
                                  }
                                  setRenamingFolderId(null);
                                }
                                if (e.key === 'Escape') setRenamingFolderId(null);
                              }}
                              className="flex-1 bg-white text-slate-900 border border-blue-500 rounded px-2 py-1 text-xs outline-none"
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => onSelectFolder(folder.id)}
                              className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                            >
                              <Folder
                                className="w-6 h-6 shrink-0"
                                style={{ color: folder.color }}
                              />
                              <div className="min-w-0">
                                <div className="text-sm font-semibold truncate">{folder.name}</div>
                                <div
                                  className={`text-[11px] tabular-nums mt-0.5 ${
                                    isNavy ? 'text-slate-400' : 'text-slate-500'
                                  }`}
                                >
                                  {docCount} {docCount === 1 ? 'item' : 'items'}
                                  {childCount > 0
                                    ? ` · ${childCount} ${childCount === 1 ? 'subfolder' : 'subfolders'}`
                                    : ''}
                                </div>
                              </div>
                            </button>
                          )}
                        </div>

                        <div
                          className={`mt-3 pt-2 border-t flex items-center justify-end gap-1 ${
                            isNavy ? 'border-white/8' : 'border-slate-100'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => openNewFolderModal(folder.id)}
                            aria-label={`Add subfolder inside ${folder.name}`}
                            title="New subfolder"
                            className={`p-1.5 rounded-md text-xs transition-colors ${
                              isNavy
                                ? 'hover:bg-white/10 text-blue-300'
                                : 'hover:bg-slate-100 text-blue-700'
                            }`}
                          >
                            <FolderPlus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingFolderId(folder.id);
                              setFolderDraftName(folder.name);
                            }}
                            aria-label={`Rename folder ${folder.name}`}
                            title="Rename folder"
                            className={`p-1.5 rounded-md text-xs transition-colors ${
                              isNavy
                                ? 'hover:bg-white/10 text-slate-300'
                                : 'hover:bg-slate-100 text-slate-600'
                            }`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteFolder(folder.id)}
                            aria-label={`Delete folder ${folder.name}`}
                            title="Delete folder (moves items up)"
                            className={`p-1.5 rounded-md text-xs transition-colors ${
                              isNavy
                                ? 'hover:bg-red-500/20 text-slate-400 hover:text-red-300'
                                : 'hover:bg-red-50 text-slate-500 hover:text-red-600'
                            }`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Journals & PDFs Shelf (Microsoft Journal Book Covers) */}
            <section aria-label="Journals and PDFs">
              <div className="flex items-center justify-between mb-3">
                <h2
                  className={`text-xs font-semibold tracking-wide ${
                    isNavy ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  Journals &amp; PDFs ({visibleNotebooks.length})
                </h2>
              </div>

              {visibleNotebooks.length === 0 ? (
                <div
                  className={`rounded-xl border border-dashed p-10 text-center space-y-3 ${
                    isNavy
                      ? 'border-white/15 bg-white/[0.02] text-slate-400'
                      : 'border-slate-300 bg-white/70 text-slate-600'
                  }`}
                >
                  <p className="text-sm font-medium">No journals or PDFs in this folder yet.</p>
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setJournalDialog({
                          open: true,
                          title: '',
                          paperStyle: theme === 'navy' ? 'cream-grid' : 'dot',
                          coverColor: EXPANDED_COVER_COLORS[0],
                          coverStyle: 'classic-spine',
                        })
                      }
                      className="px-3.5 py-2 rounded-lg bg-[#1D396C] hover:bg-[#162C54] text-white text-xs font-medium"
                    >
                      + Create Journal Here
                    </button>
                    <button
                      type="button"
                      onClick={onOpenPdfPicker}
                      className={`px-3.5 py-2 rounded-lg text-xs font-medium ${
                        isNavy
                          ? 'bg-white/10 hover:bg-white/15 text-white'
                          : 'bg-white hover:bg-slate-100 border border-slate-300 text-slate-800'
                      }`}
                    >
                      Import PDFs
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                  {visibleNotebooks.map((nb) => {
                    const isPdf = Boolean(nb.pdfSourceId);
                    const coverColor = nb.coverColor || (isPdf ? '#334155' : '#1D396C');
                    const coverStyle = nb.coverStyle ?? 'classic-spine';
                    const isRenaming = renamingNotebookId === nb.id;
                    const marksCount = nb.pages.reduce(
                      (acc, p) => acc + p.strokes.length + p.shapes.length + p.texts.length,
                      0
                    );
                    const folderName = nb.folderId
                      ? folders.find((f) => f.id === nb.folderId)?.name
                      : null;
                    const subtitle = isPdf
                      ? 'PDF Document'
                      : PAPER_STYLE_LABEL_MAP[nb.defaultPaperStyle] ?? 'Note Page';
                    const metaText = `${nb.pages.length} ${nb.pages.length === 1 ? 'page' : 'pages'} · ${marksCount} ${marksCount === 1 ? 'mark' : 'marks'}`;

                    return (
                      <div
                        key={nb.id}
                        className={`group rounded-xl border overflow-hidden flex flex-col transition-all ${
                          isNavy
                            ? 'bg-[#20232B] border-white/10 hover:border-white/25'
                            : 'bg-white border-slate-200 hover:border-slate-300 shadow-xs'
                        }`}
                      >
                        {/* Tactile Microsoft Journal Book Cover */}
                        <button
                          type="button"
                          onClick={() => onOpenNotebook(nb.id)}
                          aria-label={`Open journal ${nb.title}`}
                          className="w-full block transition-opacity hover:opacity-95"
                        >
                          <CoverArtwork
                            title={nb.title}
                            subtitle={subtitle}
                            metaText={metaText}
                            coverColor={coverColor}
                            coverStyle={coverStyle}
                            isPdf={isPdf}
                            isNavy={isNavy}
                          />
                        </button>

                        {/* Metadata & Folder Move / Rename / Delete */}
                        <div className="p-3 space-y-2.5 flex-1 flex flex-col justify-between">
                          <div>
                            {isRenaming ? (
                              <input
                                autoFocus
                                value={notebookDraftTitle}
                                aria-label="Rename journal"
                                onChange={(e) => setNotebookDraftTitle(e.target.value)}
                                onBlur={() => {
                                  if (notebookDraftTitle.trim()) {
                                    onRenameNotebook(nb.id, notebookDraftTitle.trim());
                                  }
                                  setRenamingNotebookId(null);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    if (notebookDraftTitle.trim()) {
                                      onRenameNotebook(nb.id, notebookDraftTitle.trim());
                                    }
                                    setRenamingNotebookId(null);
                                  }
                                  if (e.key === 'Escape') setRenamingNotebookId(null);
                                }}
                                className="w-full bg-white text-slate-900 border border-blue-500 rounded px-2 py-1 text-xs outline-none"
                              />
                            ) : (
                              <div className="flex items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => onOpenNotebook(nb.id)}
                                  className="text-xs font-semibold truncate hover:underline text-left"
                                >
                                  {nb.title}
                                </button>
                                <span
                                  className={`text-[10px] tabular-nums shrink-0 ${
                                    isNavy ? 'text-slate-400' : 'text-slate-500'
                                  }`}
                                >
                                  {new Date(nb.updatedAt).toLocaleDateString()}
                                </span>
                              </div>
                            )}

                            {folderName && (
                              <div
                                className={`mt-1 text-[11px] truncate ${
                                  isNavy ? 'text-slate-400' : 'text-slate-500'
                                }`}
                              >
                                In {folderName}
                              </div>
                            )}
                          </div>

                          <div
                            className={`pt-2 border-t flex items-center justify-between gap-1.5 opacity-95 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 transition-opacity ${
                              isNavy ? 'border-white/8' : 'border-slate-100'
                            }`}
                          >
                            <select
                              aria-label={`Move ${nb.title} to folder`}
                              value={nb.folderId ?? ''}
                              onChange={(e) =>
                                onMoveNotebook(nb.id, e.target.value ? e.target.value : null)
                              }
                              className={`flex-1 min-w-0 h-7 px-1.5 rounded text-[11px] outline-none ${
                                isNavy
                                  ? 'bg-white/8 text-slate-200 border border-white/10'
                                  : 'bg-slate-50 text-slate-700 border border-slate-200'
                              }`}
                            >
                              <option value="" className="text-slate-900">
                                Unfiled (Root)
                              </option>
                              {flatFolderOptions.map((opt) => (
                                <option key={opt.id} value={opt.id} className="text-slate-900">
                                  {opt.label}
                                </option>
                              ))}
                            </select>

                            {!isPdf && (
                              <button
                                type="button"
                                onClick={() =>
                                  setCoverDialog({
                                    notebookId: nb.id,
                                    title: nb.title,
                                    subtitle,
                                    metaText,
                                    coverColor,
                                    coverStyle,
                                  })
                                }
                                aria-label={`Customize cover for ${nb.title}`}
                                title="Change cover layout & color"
                                className={`p-1 rounded transition-colors ${
                                  isNavy
                                    ? 'hover:bg-white/10 text-slate-300'
                                    : 'hover:bg-slate-100 text-slate-600'
                                }`}
                              >
                                <Palette className="w-3.5 h-3.5" />
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                setRenamingNotebookId(nb.id);
                                setNotebookDraftTitle(nb.title);
                              }}
                              aria-label={`Rename ${nb.title}`}
                              title="Rename"
                              className={`p-1 rounded transition-colors ${
                                isNavy
                                  ? 'hover:bg-white/10 text-slate-300'
                                  : 'hover:bg-slate-100 text-slate-600'
                              }`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>

                            {notebooks.length > 1 && (
                              <button
                                type="button"
                                onClick={() => onDeleteNotebook(nb.id)}
                                aria-label={`Delete ${nb.title}`}
                                title="Delete"
                                className={`p-1 rounded transition-colors ${
                                  isNavy
                                    ? 'hover:bg-red-500/20 text-slate-400 hover:text-red-300'
                                    : 'hover:bg-red-50 text-slate-500 hover:text-red-600'
                                }`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </main>
      </div>

      {/* Create Folder / Subfolder Modal */}
      {folderDialog.open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create folder"
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setFolderDialog((prev) => ({ ...prev, open: false }))}
        >
          <form
            onSubmit={handleSubmitFolder}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white text-slate-900 rounded-xl border border-slate-200 shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">
                {folderDialog.parentId
                  ? `New Subfolder in "${parentFolderName}"`
                  : 'New Folder'}
              </h3>
              <button
                type="button"
                onClick={() => setFolderDialog((prev) => ({ ...prev, open: false }))}
                aria-label="Close folder dialog"
                className="p-1 rounded hover:bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label htmlFor="folder-name-input" className="block text-xs font-medium text-slate-700 mb-1">
                Folder Name
              </label>
              <input
                id="folder-name-input"
                autoFocus
                required
                type="text"
                value={folderDialog.name}
                onChange={(e) => setFolderDialog((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="e.g. Organic Chemistry, Lecture Slides..."
                className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-700 mb-1.5">Folder Color</span>
              <div className="flex items-center gap-2">
                {FOLDER_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setFolderDialog((prev) => ({ ...prev, color: c }))}
                    aria-label={`Folder color ${c}`}
                    className={`w-6 h-6 rounded-full transition-transform ${
                      folderDialog.color === c ? 'scale-110 ring-2 ring-offset-2 ring-blue-500' : ''
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setFolderDialog((prev) => ({ ...prev, open: false }))}
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#1D396C] hover:bg-[#162C54] text-white"
              >
                Create Folder
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create New Journal Modal with Live Cover Preview & Expanded Templates */}
      {journalDialog.open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create journal"
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setJournalDialog((prev) => ({ ...prev, open: false }))}
        >
          <form
            onSubmit={handleSubmitJournal}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white text-slate-900 rounded-xl border border-slate-200 shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Create New Journal</h3>
              <button
                type="button"
                onClick={() => setJournalDialog((prev) => ({ ...prev, open: false }))}
                aria-label="Close journal dialog"
                className="p-1 rounded hover:bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Live Book Cover Preview */}
            <div className="rounded-xl overflow-hidden border border-slate-200 shadow-xs">
              <CoverArtwork
                title={journalDialog.title.trim() || `Journal ${notebooks.length + 1}`}
                subtitle={PAPER_STYLE_LABEL_MAP[journalDialog.paperStyle]}
                metaText="1 page · New Journal"
                coverColor={journalDialog.coverColor}
                coverStyle={journalDialog.coverStyle}
                compact
              />
            </div>

            <div>
              <label htmlFor="journal-title-input" className="block text-xs font-medium text-slate-700 mb-1">
                Journal Title
              </label>
              <input
                id="journal-title-input"
                autoFocus
                type="text"
                value={journalDialog.title}
                onChange={(e) => setJournalDialog((prev) => ({ ...prev, title: e.target.value }))}
                placeholder="e.g. Week 4 Lecture Notes"
                className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label htmlFor="journal-paper-select" className="block text-xs font-medium text-slate-700 mb-1">
                Page Template (11 Originals)
              </label>
              <select
                id="journal-paper-select"
                value={journalDialog.paperStyle}
                onChange={(e) =>
                  setJournalDialog((prev) => ({
                    ...prev,
                    paperStyle: e.target.value as PaperStyle,
                  }))
                }
                className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg outline-none focus:border-blue-600"
              >
                {(['Classic', 'Study & Planning', 'Creative'] as const).map((group) => (
                  <optgroup key={group} label={group}>
                    {PAPER_TEMPLATE_LIST.filter((t) => t.category === group).map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-700 mb-1.5">Cover Layout</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {COVER_LAYOUT_LIST.map((layout) => {
                  const selected = journalDialog.coverStyle === layout.id;
                  return (
                    <button
                      key={layout.id}
                      type="button"
                      onClick={() =>
                        setJournalDialog((prev) => ({ ...prev, coverStyle: layout.id }))
                      }
                      className={`px-2 py-1.5 rounded-lg text-[11px] font-medium border text-left transition-colors ${
                        selected
                          ? 'bg-[#1D396C] text-white border-[#1D396C]'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {layout.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-700 mb-1.5">Cover Color</span>
              <div className="flex flex-wrap items-center gap-2">
                {EXPANDED_COVER_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setJournalDialog((prev) => ({ ...prev, coverColor: c }))}
                    aria-label={`Cover color ${c}`}
                    className={`w-6 h-6 rounded-md transition-transform ${
                      journalDialog.coverColor === c ? 'scale-110 ring-2 ring-offset-2 ring-blue-500' : ''
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setJournalDialog((prev) => ({ ...prev, open: false }))}
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#1D396C] hover:bg-[#162C54] text-white"
              >
                Create &amp; Open
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Customize Existing Journal Cover Modal */}
      {coverDialog && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Customize book cover"
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setCoverDialog(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white text-slate-900 rounded-xl border border-slate-200 shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Customize Cover</h3>
              <button
                type="button"
                onClick={() => setCoverDialog(null)}
                aria-label="Close cover customization"
                className="p-1 rounded hover:bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl overflow-hidden border border-slate-200 shadow-xs">
              <CoverArtwork
                title={coverDialog.title}
                subtitle={coverDialog.subtitle}
                metaText={coverDialog.metaText}
                coverColor={coverDialog.coverColor}
                coverStyle={coverDialog.coverStyle}
                compact
              />
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-700 mb-1.5">Cover Layout</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {COVER_LAYOUT_LIST.map((layout) => {
                  const selected = coverDialog.coverStyle === layout.id;
                  return (
                    <button
                      key={layout.id}
                      type="button"
                      onClick={() =>
                        setCoverDialog((prev) =>
                          prev ? { ...prev, coverStyle: layout.id } : null
                        )
                      }
                      className={`px-2 py-1.5 rounded-lg text-[11px] font-medium border text-left transition-colors ${
                        selected
                          ? 'bg-[#1D396C] text-white border-[#1D396C]'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {layout.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-700 mb-1.5">Cover Color</span>
              <div className="flex flex-wrap items-center gap-2">
                {EXPANDED_COVER_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() =>
                      setCoverDialog((prev) => (prev ? { ...prev, coverColor: c } : null))
                    }
                    aria-label={`Select cover color ${c}`}
                    className={`w-6 h-6 rounded-md transition-transform ${
                      coverDialog.coverColor === c ? 'scale-110 ring-2 ring-offset-2 ring-blue-500' : ''
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCoverDialog(null)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onUpdateNotebookCover(
                    coverDialog.notebookId,
                    coverDialog.coverStyle,
                    coverDialog.coverColor
                  );
                  setCoverDialog(null);
                }}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#1D396C] hover:bg-[#162C54] text-white"
              >
                Apply Cover
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
