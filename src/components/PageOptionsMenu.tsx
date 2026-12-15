import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  Copy,
  CopyPlus,
  Eraser,
  FileText,
  Grid,
  LayoutGrid,
  ListTree,
  MoveVertical,
  RotateCw,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import type { PageData, PaperStyle } from '../types/notes';
import type { DockEdge } from '../utils/toolDock';
import { PAPER_STYLE_LABEL_MAP, PAPER_TEMPLATE_LIST } from '../utils/templates';

interface PageOptionsMenuProps {
  open: boolean;
  pages: PageData[];
  activePage: PageData;
  pageNumber: number;
  hasCopiedPage: boolean;
  alignObjects: boolean;
  scrollDirection: 'vertical' | 'horizontal';
  currentDockEdge: DockEdge;
  onClose: () => void;
  onToggleBookmark: () => void;
  onCopyPage: () => void;
  onPastePage: () => void;
  onDuplicatePage: () => void;
  onRotatePage: (dir: 'cw' | 'ccw') => void;
  onSetOutlineTitle: (title: string | undefined) => void;
  onJumpToPage: (pageId: string) => void;
  onChangePaperStyle: (style: PaperStyle) => void;
  onDeleteSpecificItems: (kind: 'strokes' | 'shapes' | 'texts' | 'images') => void;
  onClearPage: () => void;
  onMovePageToTrash: () => void;
  onToggleAlignObjects: () => void;
  onChangeScrollDirection: (dir: 'vertical' | 'horizontal') => void;
  onSnapDockEdge: (edge: DockEdge) => void;
}

type SubPanel = 'rotate' | 'outline' | 'template' | 'goto' | 'specific' | 'toolbar' | null;

export const PageOptionsMenu: React.FC<PageOptionsMenuProps> = ({
  open,
  pages,
  activePage,
  pageNumber,
  hasCopiedPage,
  alignObjects,
  scrollDirection,
  currentDockEdge,
  onClose,
  onToggleBookmark,
  onCopyPage,
  onPastePage,
  onDuplicatePage,
  onRotatePage,
  onSetOutlineTitle,
  onJumpToPage,
  onChangePaperStyle,
  onDeleteSpecificItems,
  onClearPage,
  onMovePageToTrash,
  onToggleAlignObjects,
  onChangeScrollDirection,
  onSnapDockEdge,
}) => {
  const [subPanel, setSubPanel] = useState<SubPanel>(null);
  const [outlineDraft, setOutlineDraft] = useState(activePage.outlineTitle ?? '');
  const [gotoValue, setGotoValue] = useState(String(pageNumber));

  useEffect(() => {
    if (open) {
      setSubPanel(null);
      setOutlineDraft(activePage.outlineTitle ?? '');
      setGotoValue(String(pageNumber));
    }
  }, [open, activePage.id, activePage.outlineTitle, pageNumber]);

  if (!open) return null;

  const isPdfPage = Boolean(activePage.pdfSourceId);
  const outlinePages = pages
    .map((p, idx) => ({ id: p.id, title: p.outlineTitle, num: idx + 1 }))
    .filter((item) => Boolean(item.title));

  const rowClass =
    'w-full px-3.5 py-2.5 text-left text-[13px] flex items-center justify-between gap-3 text-slate-100 hover:bg-white/8 transition-colors';

  const sectionHeaderClass =
    'px-3.5 pt-3 pb-1.5 text-[11px] font-semibold tracking-wide text-slate-400 border-t border-white/10';

  return (
    <div
      className="fixed inset-0 z-50"
      onClick={onClose}
      aria-label="Page options menu backdrop"
    >
      <div
        role="dialog"
        aria-label="Page options and settings"
        data-testid="page-options-menu"
        onClick={(e) => e.stopPropagation()}
        className="absolute top-20 right-3 sm:right-5 w-[300px] sm:w-[320px] max-h-[calc(100vh-96px)] overflow-y-auto workspace-scroll rounded-2xl bg-[#1D1E22] text-slate-100 border border-white/12 shadow-[0_20px_50px_rgba(0,0,0,0.55)]"
      >
        {/* Header */}
        <div className="px-3.5 py-2.5 flex items-center justify-between border-b border-white/10 sticky top-0 bg-[#1D1E22] z-10">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-white">Page {pageNumber}</span>
            {activePage.bookmarked && (
              <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-300">
                Bookmarked
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close page options"
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Page Actions */}
        <div className="py-1">
          <button
            type="button"
            onClick={() => {
              onToggleBookmark();
              onClose();
            }}
            className={rowClass}
          >
            <span className="flex items-center gap-2.5">
              <Bookmark
                className={`w-4 h-4 ${
                  activePage.bookmarked ? 'text-amber-400 fill-amber-400' : 'text-slate-300'
                }`}
              />
              <span>{activePage.bookmarked ? 'Remove Bookmark' : 'Bookmark Page'}</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onCopyPage();
              onClose();
            }}
            className={rowClass}
          >
            <span className="flex items-center gap-2.5">
              <Copy className="w-4 h-4 text-slate-300" />
              <span>Copy Page</span>
            </span>
          </button>

          {hasCopiedPage && (
            <button
              type="button"
              onClick={() => {
                onPastePage();
                onClose();
              }}
              className={rowClass}
            >
              <span className="flex items-center gap-2.5 text-blue-300">
                <ClipboardPaste className="w-4 h-4" />
                <span>Paste Copied Page After</span>
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              onDuplicatePage();
              onClose();
            }}
            className={rowClass}
          >
            <span className="flex items-center gap-2.5">
              <CopyPlus className="w-4 h-4 text-slate-300" />
              <span>Duplicate Page</span>
            </span>
          </button>

          {/* Rotate Page */}
          <button
            type="button"
            onClick={() => setSubPanel((p) => (p === 'rotate' ? null : 'rotate'))}
            className={rowClass}
          >
            <span className="flex items-center gap-2.5">
              <RotateCw className="w-4 h-4 text-slate-300" />
              <span>Rotate Page</span>
            </span>
            {subPanel === 'rotate' ? (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronRight className="w-4 h-4 text-slate-400" />
            )}
          </button>
          {subPanel === 'rotate' && (
            <div className="px-3.5 pb-2.5 pt-1 flex items-center gap-2 bg-black/25">
              <button
                type="button"
                onClick={() => {
                  onRotatePage('cw');
                  onClose();
                }}
                className="flex-1 py-1.5 rounded-lg bg-white/10 hover:bg-white/18 text-xs font-medium text-white"
              >
                Rotate 90° CW
              </button>
              <button
                type="button"
                onClick={() => {
                  onRotatePage('ccw');
                  onClose();
                }}
                className="flex-1 py-1.5 rounded-lg bg-white/10 hover:bg-white/18 text-xs font-medium text-white"
              >
                Rotate 90° CCW
              </button>
            </div>
          )}

          {/* Add page to Outline */}
          <button
            type="button"
            onClick={() => setSubPanel((p) => (p === 'outline' ? null : 'outline'))}
            className={rowClass}
          >
            <span className="flex items-center gap-2.5">
              <ListTree className="w-4 h-4 text-slate-300" />
              <span>{activePage.outlineTitle ? 'Edit Page Outline' : 'Add page to Outline'}</span>
            </span>
            {activePage.outlineTitle ? (
              <span className="text-[11px] text-blue-300 truncate max-w-[90px]">
                {activePage.outlineTitle}
              </span>
            ) : (
              <ChevronRight className="w-4 h-4 text-slate-400" />
            )}
          </button>
          {subPanel === 'outline' && (
            <div className="px-3.5 py-2.5 bg-black/25 space-y-2 border-y border-white/8">
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={outlineDraft}
                  onChange={(e) => setOutlineDraft(e.target.value)}
                  placeholder="Section title..."
                  aria-label="Outline section title"
                  className="flex-1 h-8 px-2.5 rounded-lg bg-white/10 border border-white/15 text-xs text-white placeholder:text-slate-400 outline-none focus:border-blue-400"
                />
                <button
                  type="button"
                  onClick={() => {
                    onSetOutlineTitle(outlineDraft.trim() || `Section ${pageNumber}`);
                    setSubPanel(null);
                  }}
                  className="h-8 px-2.5 rounded-lg bg-blue-500 hover:bg-blue-400 text-xs font-semibold text-white"
                >
                  Save
                </button>
              </div>
              {activePage.outlineTitle && (
                <button
                  type="button"
                  onClick={() => {
                    onSetOutlineTitle(undefined);
                    setOutlineDraft('');
                    setSubPanel(null);
                  }}
                  className="text-[11px] text-red-400 hover:underline"
                >
                  Remove from Outline
                </button>
              )}
              {outlinePages.length > 0 && (
                <div className="pt-1 border-t border-white/10 space-y-1">
                  <div className="text-[10px] text-slate-400 font-semibold">Notebook Outline</div>
                  {outlinePages.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onJumpToPage(item.id);
                        onClose();
                      }}
                      className="w-full text-left px-2 py-1 rounded text-xs text-slate-200 hover:bg-white/10 flex items-center justify-between"
                    >
                      <span className="truncate">{item.title}</span>
                      <span className="text-[10px] text-slate-400 tabular-nums">p.{item.num}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Change Template */}
          <button
            type="button"
            disabled={isPdfPage}
            onClick={() => setSubPanel((p) => (p === 'template' ? null : 'template'))}
            className={`${rowClass} ${isPdfPage ? 'opacity-45 cursor-not-allowed' : ''}`}
          >
            <span className="flex items-center gap-2.5">
              <FileText className="w-4 h-4 text-slate-300" />
              <span>Change Template</span>
            </span>
            <span className="text-[11px] text-slate-400 truncate max-w-[105px]">
              {isPdfPage ? 'PDF Fixed' : PAPER_STYLE_LABEL_MAP[activePage.paperStyle]}
            </span>
          </button>
          {subPanel === 'template' && !isPdfPage && (
            <div className="px-3 py-2 bg-black/25 border-y border-white/8 grid grid-cols-2 gap-1.5">
              {PAPER_TEMPLATE_LIST.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    onChangePaperStyle(tpl.id);
                    onClose();
                  }}
                  className={`px-2 py-1.5 rounded-lg text-[11px] text-left font-medium transition-colors ${
                    activePage.paperStyle === tpl.id
                      ? 'bg-blue-500 text-white'
                      : 'bg-white/8 text-slate-200 hover:bg-white/15'
                  }`}
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          )}

          {/* Go to Page */}
          <button
            type="button"
            onClick={() => setSubPanel((p) => (p === 'goto' ? null : 'goto'))}
            className={rowClass}
          >
            <span className="flex items-center gap-2.5">
              <ArrowRight className="w-4 h-4 text-slate-300" />
              <span>Go to Page</span>
            </span>
            <span className="text-[12px] text-slate-400 tabular-nums">
              {pageNumber} of {pages.length}
            </span>
          </button>
          {subPanel === 'goto' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const targetNum = Math.max(
                  1,
                  Math.min(pages.length, parseInt(gotoValue, 10) || pageNumber)
                );
                const target = pages[targetNum - 1];
                if (target) {
                  onJumpToPage(target.id);
                  onClose();
                }
              }}
              className="px-3.5 py-2 bg-black/25 flex items-center gap-2 border-y border-white/8"
            >
              <input
                type="number"
                min={1}
                max={pages.length}
                value={gotoValue}
                onChange={(e) => setGotoValue(e.target.value)}
                aria-label="Go to page number"
                className="w-20 h-8 px-2 rounded-lg bg-white/10 border border-white/15 text-xs text-white tabular-nums outline-none"
              />
              <span className="text-xs text-slate-400 flex-1">/ {pages.length}</span>
              <button
                type="submit"
                className="h-8 px-3 rounded-lg bg-blue-500 hover:bg-blue-400 text-xs font-semibold text-white"
              >
                Go
              </button>
            </form>
          )}
        </div>

        {/* Clear or Trash Page */}
        <div className={sectionHeaderClass}>Clear or Trash Page</div>
        <div className="py-1">
          <button
            type="button"
            onClick={() => setSubPanel((p) => (p === 'specific' ? null : 'specific'))}
            className={rowClass}
          >
            <span className="flex items-center gap-2.5">
              <LayoutGrid className="w-4 h-4 text-slate-300" />
              <span>Delete Specific Items</span>
            </span>
            {subPanel === 'specific' ? (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronRight className="w-4 h-4 text-slate-400" />
            )}
          </button>
          {subPanel === 'specific' && (
            <div className="px-3.5 py-2 bg-black/25 grid grid-cols-2 gap-1.5 border-y border-white/8">
              <button
                type="button"
                disabled={activePage.strokes.length === 0}
                onClick={() => {
                  onDeleteSpecificItems('strokes');
                  onClose();
                }}
                className="px-2 py-1.5 rounded-lg bg-white/10 hover:bg-red-500/25 disabled:opacity-35 text-[11px] text-left"
              >
                Strokes ({activePage.strokes.length})
              </button>
              <button
                type="button"
                disabled={activePage.shapes.length === 0}
                onClick={() => {
                  onDeleteSpecificItems('shapes');
                  onClose();
                }}
                className="px-2 py-1.5 rounded-lg bg-white/10 hover:bg-red-500/25 disabled:opacity-35 text-[11px] text-left"
              >
                Shapes ({activePage.shapes.length})
              </button>
              <button
                type="button"
                disabled={activePage.texts.length === 0}
                onClick={() => {
                  onDeleteSpecificItems('texts');
                  onClose();
                }}
                className="px-2 py-1.5 rounded-lg bg-white/10 hover:bg-red-500/25 disabled:opacity-35 text-[11px] text-left"
              >
                Text ({activePage.texts.length})
              </button>
              <button
                type="button"
                disabled={activePage.images.length === 0}
                onClick={() => {
                  onDeleteSpecificItems('images');
                  onClose();
                }}
                className="px-2 py-1.5 rounded-lg bg-white/10 hover:bg-red-500/25 disabled:opacity-35 text-[11px] text-left"
              >
                Images ({activePage.images.length})
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              onClearPage();
              onClose();
            }}
            className="w-full px-3.5 py-2.5 text-left text-[13px] flex items-center gap-2.5 text-red-400 hover:bg-red-500/12 transition-colors"
          >
            <Eraser className="w-4 h-4" />
            <span>Clear Page</span>
          </button>

          <button
            type="button"
            disabled={pages.length <= 1}
            onClick={() => {
              onMovePageToTrash();
              onClose();
            }}
            className="w-full px-3.5 py-2.5 text-left text-[13px] flex items-center gap-2.5 text-red-400 hover:bg-red-500/12 disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            <span>Move to Trash</span>
          </button>
        </div>

        {/* Object Alignment */}
        <div className={sectionHeaderClass}>Object Alignment</div>
        <div className="py-1">
          <button
            type="button"
            role="switch"
            aria-checked={alignObjects}
            onClick={onToggleAlignObjects}
            className={rowClass}
          >
            <span className="flex items-center gap-2.5">
              <Grid className="w-4 h-4 text-slate-300" />
              <span>Align Objects</span>
            </span>
            <span
              className={`w-10 h-5 rounded-full p-0.5 transition-colors flex items-center ${
                alignObjects ? 'bg-blue-500 justify-end' : 'bg-white/20 justify-start'
              }`}
            >
              <span className="w-4 h-4 rounded-full bg-white shadow-xs block" />
            </span>
          </button>
        </div>

        {/* Settings */}
        <div className={sectionHeaderClass}>Settings</div>
        <div className="py-1 pb-2">
          <button
            type="button"
            onClick={() =>
              onChangeScrollDirection(scrollDirection === 'vertical' ? 'horizontal' : 'vertical')
            }
            className={rowClass}
          >
            <span className="flex items-center gap-2.5">
              <MoveVertical className="w-4 h-4 text-slate-300" />
              <span>Scrolling Direction</span>
            </span>
            <span className="text-[12px] text-slate-300 flex items-center gap-1 capitalize">
              <span>{scrollDirection}</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSubPanel((p) => (p === 'toolbar' ? null : 'toolbar'))}
            className={rowClass}
          >
            <span className="flex items-center gap-2.5">
              <SlidersHorizontal className="w-4 h-4 text-slate-300" />
              <span>Toolbar Customization</span>
            </span>
            {subPanel === 'toolbar' ? (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronRight className="w-4 h-4 text-slate-400" />
            )}
          </button>
          {subPanel === 'toolbar' && (
            <div className="px-3.5 py-2.5 bg-black/25 space-y-2 border-t border-white/8">
              <div className="text-[11px] text-slate-400">Snap Floating Pen Dock To</div>
              <div className="grid grid-cols-4 gap-1.5">
                {(['left', 'top', 'right', 'bottom'] as const).map((edge) => (
                  <button
                    key={edge}
                    type="button"
                    onClick={() => onSnapDockEdge(edge)}
                    className={`py-1.5 rounded-lg text-[11px] font-medium capitalize ${
                      currentDockEdge === edge
                        ? 'bg-blue-500 text-white'
                        : 'bg-white/10 text-slate-200 hover:bg-white/18'
                    }`}
                  >
                    {edge}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
