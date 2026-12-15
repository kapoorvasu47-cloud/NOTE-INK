import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  FileText,
  FileUp,
  FolderOpen,
  Plus,
  X,
} from 'lucide-react';
import type {
  HandwritingFontId,
  NeatWritingMode,
  NotebookDocument,
  PageData,
  SelectionState,
  ShapeKind,
  ToolType,
  WorkspaceTheme,
} from '../types/notes';
import type { SmoothingLevel } from '../utils/handwritingBeautifier';
import type { SplitPdfSide } from '../utils/splitWorkspace';
import { NotePageCanvas } from './NotePageCanvas';

interface SplitPdfPaneProps {
  theme: WorkspaceTheme;
  pdfSide: SplitPdfSide;
  openPdfDocs: NotebookDocument[];
  allPdfDocs: NotebookDocument[];
  activePdfId: string;
  activeSplitPageId: string;
  isFocused: boolean;
  zoom: number;
  scrollDirection: 'vertical' | 'horizontal';
  activeTool: ToolType;
  activeShapeKind: ShapeKind;
  penColor: string;
  strokeWidth: number;
  highlighterWidth: number;
  eraserRadius: number;
  smoothingLevel: SmoothingLevel;
  holdToShape: boolean;
  scratchOutToErase: boolean;
  neatWritingMode: NeatWritingMode;
  handwritingFont: HandwritingFontId;
  alignObjects: boolean;
  pdfBytesMap: Map<string, Uint8Array>;
  selection: SelectionState | null;
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
  onFocusPane: () => void;
  onSelectPdf: (id: string) => void;
  onClosePdf: (id: string) => void;
  onAddExistingPdf: (id: string) => void;
  onUploadPdfs: () => void;
  onLoadSamplePdf: () => void;
  onSwapSide: () => void;
  onCloseSplit: () => void;
  onFocusPage: (pageId: string) => void;
  onUpdatePage: (pageId: string, updater: (prev: PageData) => PageData, recordHistory?: boolean) => void;
  onSetSelection: (sel: SelectionState | null) => void;
  onConvertStrokesToFont: (pageId: string, strokeIds: string[]) => Promise<void>;
}

export const SplitPdfPane: React.FC<SplitPdfPaneProps> = React.memo(({
  theme,
  pdfSide,
  openPdfDocs,
  allPdfDocs,
  activePdfId,
  activeSplitPageId,
  isFocused,
  zoom,
  scrollDirection,
  activeTool,
  activeShapeKind,
  penColor,
  strokeWidth,
  highlighterWidth,
  eraserRadius,
  smoothingLevel,
  holdToShape,
  scratchOutToErase,
  neatWritingMode,
  handwritingFont,
  alignObjects,
  pdfBytesMap,
  selection,
  scrollContainerRef,
  onFocusPane,
  onSelectPdf,
  onClosePdf,
  onAddExistingPdf,
  onUploadPdfs,
  onLoadSamplePdf,
  onSwapSide,
  onCloseSplit,
  onFocusPage,
  onUpdatePage,
  onSetSelection,
  onConvertStrokesToFont,
}) => {
  const [libraryMenuOpen, setLibraryMenuOpen] = useState<boolean>(false);

  const isNavy = theme === 'navy';
  const activePdfDoc = useMemo(
    () => openPdfDocs.find((d) => d.id === activePdfId) ?? openPdfDocs[0] ?? null,
    [openPdfDocs, activePdfId]
  );

  const unaddedLibraryPdfs = useMemo(() => {
    const openSet = new Set(openPdfDocs.map((d) => d.id));
    return allPdfDocs.filter((d) => !openSet.has(d.id));
  }, [allPdfDocs, openPdfDocs]);

  return (
    <section
      aria-label="Split PDF Workspace"
      data-testid="split-pdf-pane"
      data-pdf-side={pdfSide}
      data-focused={isFocused ? 'true' : 'false'}
      onPointerDownCapture={onFocusPane}
      className={`h-full flex flex-col min-w-0 overflow-hidden border-t-2 transition-colors ${
        isFocused ? 'border-blue-400' : 'border-transparent'
      } ${
        isNavy
          ? 'bg-[#1A1C22] text-slate-100'
          : 'bg-[#D9DCE2] text-slate-800'
      }`}
    >
      {/* Slim Multi-PDF Tab Strip (all writing/zoom/undo tools remain unified in main toolbar & movable dock) */}
      <div
        className={`h-9 px-2 flex items-center justify-between gap-1.5 shrink-0 border-b select-none ${
          isNavy
            ? 'bg-[#142343] border-white/10'
            : 'bg-[#ECEEF2] border-slate-300'
        }`}
      >
        <div className="flex items-center gap-1 min-w-0 flex-1 overflow-x-auto no-scrollbar">
          <span
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide shrink-0 ${
              isNavy ? 'bg-blue-500/20 text-blue-200' : 'bg-blue-100 text-blue-800'
            }`}
          >
            <BookOpen className="w-3 h-3" />
            PDFs ({openPdfDocs.length})
          </span>

          {openPdfDocs.map((doc) => {
            const isSelected = activePdfDoc?.id === doc.id;
            return (
              <div
                key={doc.id}
                className={`h-7 max-w-[165px] px-2 rounded-md flex items-center gap-1 text-[11px] shrink-0 transition-colors ${
                  isSelected
                    ? isNavy
                      ? 'bg-[#254580] text-white font-semibold shadow-sm'
                      : 'bg-white text-slate-900 font-semibold shadow-sm border border-slate-300'
                    : isNavy
                      ? 'text-blue-200/80 hover:bg-white/10'
                      : 'text-slate-600 hover:bg-black/5'
                }`}
              >
                <FileText className="w-3 h-3 shrink-0 opacity-80" />
                <button
                  type="button"
                  onClick={() => {
                    onFocusPane();
                    onSelectPdf(doc.id);
                  }}
                  title={doc.title}
                  className="truncate max-w-[110px] text-left"
                >
                  {doc.title}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onClosePdf(doc.id);
                  }}
                  aria-label={`Close split PDF ${doc.title}`}
                  className="p-0.5 rounded opacity-70 hover:opacity-100 hover:bg-black/15"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </div>
            );
          })}

          <button
            type="button"
            onClick={onUploadPdfs}
            data-testid="split-add-pdf-btn"
            title="Open one or more PDFs here"
            className={`h-7 px-2 rounded-md inline-flex items-center gap-1 text-[11px] font-medium shrink-0 transition-colors ${
              isNavy
                ? 'bg-white/10 hover:bg-white/20 text-blue-100'
                : 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-300'
            }`}
          >
            <Plus className="w-3 h-3" />
            <span>Add PDF</span>
          </button>

          {unaddedLibraryPdfs.length > 0 && (
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setLibraryMenuOpen((v) => !v)}
                title="Open another PDF from your library"
                className={`h-7 px-2 rounded-md inline-flex items-center gap-1 text-[11px] font-medium transition-colors ${
                  isNavy
                    ? 'hover:bg-white/10 text-blue-200'
                    : 'hover:bg-black/5 text-slate-700'
                }`}
              >
                <FolderOpen className="w-3 h-3" />
                <span>Library</span>
              </button>

              {libraryMenuOpen && (
                <div className="absolute left-0 mt-1 w-56 max-h-64 overflow-y-auto bg-white text-slate-800 border border-slate-200 rounded-xl shadow-2xl py-1.5 z-50">
                  <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    Open Existing PDF in Split
                  </div>
                  {unaddedLibraryPdfs.map((doc) => (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => {
                        onFocusPane();
                        onAddExistingPdf(doc.id);
                        setLibraryMenuOpen(false);
                      }}
                      className="w-full text-left px-3 py-1.5 text-xs hover:bg-blue-50 flex items-center gap-2 truncate"
                    >
                      <FileText className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      <span className="truncate">{doc.title}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Swap Sides & Close Split */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onSwapSide}
            data-testid="split-swap-sides-btn"
            title={pdfSide === 'left' ? 'Move PDFs to Right side' : 'Move PDFs to Left side'}
            className={`h-7 px-2 rounded-md inline-flex items-center gap-1 text-[11px] font-medium transition-colors ${
              isNavy
                ? 'bg-white/10 hover:bg-white/20 text-blue-100'
                : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-300'
            }`}
          >
            <ArrowLeftRight className="w-3 h-3" />
            <span className="hidden sm:inline">
              {pdfSide === 'left' ? 'PDF Left' : 'PDF Right'}
            </span>
          </button>

          <button
            type="button"
            onClick={onCloseSplit}
            data-testid="split-close-btn"
            aria-label="Close split screen"
            title="Exit Split Screen"
            className={`h-7 w-7 rounded-md inline-flex items-center justify-center transition-colors ${
              isNavy
                ? 'text-slate-300 hover:bg-white/15 hover:text-white'
                : 'text-slate-600 hover:bg-black/10'
            }`}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Interactive Annotatable PDF Pages (shares all pen, highlight, underline, shape, text, eraser tools) */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-auto workspace-scroll"
      >
        {activePdfDoc ? (
          <div
            className={`min-h-full py-6 px-5 flex gap-6 ${
              scrollDirection === 'horizontal'
                ? 'flex-row items-start w-max min-w-full'
                : 'flex-col items-center'
            }`}
          >
            {activePdfDoc.pages.map((page, idx) => (
              <NotePageCanvas
                key={page.id}
                page={page}
                pageNumber={idx + 1}
                zoom={zoom}
                activeTool={activeTool}
                activeShapeKind={activeShapeKind}
                penColor={penColor}
                strokeWidth={strokeWidth}
                highlighterWidth={highlighterWidth}
                eraserRadius={eraserRadius}
                smoothingLevel={smoothingLevel}
                holdToShape={holdToShape}
                scratchOutToErase={scratchOutToErase}
                neatWritingMode={neatWritingMode}
                handwritingFont={handwritingFont}
                alignObjects={alignObjects}
                pdfBytes={page.pdfSourceId ? pdfBytesMap.get(page.pdfSourceId) ?? null : null}
                selection={selection && selection.pageId === page.id ? selection : null}
                isActivePage={page.id === activeSplitPageId}
                onFocusPage={(pid) => {
                  onFocusPane();
                  onFocusPage(pid);
                }}
                onUpdatePage={onUpdatePage}
                onSetSelection={onSetSelection}
                onConvertStrokesToFont={onConvertStrokesToFont}
              />
            ))}
          </div>
        ) : (
          <div className="h-full flex items-center justify-center p-6">
            <div
              className={`max-w-xs w-full rounded-2xl border p-5 text-center space-y-3 ${
                isNavy
                  ? 'bg-[#1D283E] border-white/10 text-slate-100'
                  : 'bg-white border-slate-200 text-slate-800 shadow-sm'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-blue-500/15 text-blue-500 flex items-center justify-center mx-auto">
                <BookOpen className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold">Read &amp; Annotate PDFs Side-by-Side</h3>
                <p className={`mt-1 text-xs ${isNavy ? 'text-slate-300' : 'text-slate-500'}`}>
                  Open 1, 2, or 3+ PDFs here to read, highlight, underline, and write on them while taking notes on the other side.
                </p>
              </div>
              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  onClick={onUploadPdfs}
                  className="w-full py-2 px-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <FileUp className="w-3.5 h-3.5" />
                  Upload PDF(s)
                </button>
                {allPdfDocs.length > 0 ? (
                  <div className="space-y-1 pt-1">
                    <div className="text-[10px] uppercase tracking-wide opacity-60 font-semibold">
                      Or open from your library
                    </div>
                    {allPdfDocs.slice(0, 3).map((doc) => (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => onAddExistingPdf(doc.id)}
                        className={`w-full py-1.5 px-2.5 rounded-lg text-xs font-medium truncate text-left flex items-center gap-2 transition-colors ${
                          isNavy
                            ? 'bg-white/10 hover:bg-white/15 text-blue-100'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                        }`}
                      >
                        <FileText className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                        <span className="truncate">{doc.title}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={onLoadSamplePdf}
                    className={`w-full py-2 px-3 rounded-lg text-xs font-medium transition-colors ${
                      isNavy
                        ? 'bg-white/10 hover:bg-white/15 text-slate-200'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    Load Sample Study PDF
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
});
