import React, { useState } from 'react';
import {
  Download,
  Eraser,
  Feather,
  FilePlus2,
  Grid3X3,
  Hand,
  Highlighter,
  ImagePlus,
  Lasso,
  Minus,
  MoreHorizontal,
  PanelLeft,
  Pen,
  Plus,
  Redo2,
  Save,
  Search,
  Sparkles,
  Type,
  Undo2,
  Wand2,
} from 'lucide-react';
import type {
  HandwritingFontId,
  NeatWritingMode,
  PaperStyle,
  ShapeKind,
  ToolType,
  WorkspaceTheme,
} from '../types/notes';
import { HANDWRITING_FONTS, getHandwritingFontOption } from '../utils/handwritingFonts';
import {
  normalizeSmoothingStrength,
  type SmoothingLevel,
} from '../utils/handwritingBeautifier';
import { PAPER_STYLE_LABEL_MAP, PAPER_TEMPLATE_LIST } from '../utils/templates';
import { ShapeGlyph, ShapePickerGrid } from './ShapePickerGrid';

interface AnnotationToolbarProps {
  theme: WorkspaceTheme;
  activeTool: ToolType;
  activeShapeKind: ShapeKind;
  smoothingLevel: SmoothingLevel;
  holdToShape: boolean;
  scratchOutToErase: boolean;
  neatWritingMode: NeatWritingMode;
  handwritingFont: HandwritingFontId;
  hasStrokesOnPage: boolean;
  isConvertingHandwriting: boolean;
  paperStyle: PaperStyle;
  isPdfPage: boolean;
  zoom: number;
  sidebarOpen: boolean;
  moreMenuOpen: boolean;
  canUndo: boolean;
  canRedo: boolean;
  savedNotice: boolean;
  onSelectTool: (tool: ToolType) => void;
  onSelectShapeKind: (kind: ShapeKind) => void;
  onChangeSmoothingLevel: (level: SmoothingLevel) => void;
  onToggleHoldToShape: () => void;
  onToggleScratchOutToErase: () => void;
  onChangeNeatWritingMode: (mode: NeatWritingMode) => void;
  onChangeHandwritingFont: (font: HandwritingFontId) => void;
  onBeautifyPage: () => void;
  onConvertPageToFont: () => void;
  onChangePaperStyle: (style: PaperStyle) => void;
  onToggleSidebar: () => void;
  onToggleSearch: () => void;
  onSaveNow: () => void;
  onAddPage: () => void;
  onInsertImage: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onZoomChange: (nextZoom: number) => void;
  onExportPdf: () => void;
  onExportPng: () => void;
  onToggleMoreMenu: () => void;
}

const ZOOM_PRESETS = [0.1, 0.5, 1, 2, 5, 10];
const LOG_ZOOM_RATIO = Math.log(100);
const zoomToSlider = (z: number) =>
  Math.round((Math.log(Math.max(0.1, Math.min(10, z)) / 0.1) / LOG_ZOOM_RATIO) * 1000);
const sliderToZoom = (val: number) =>
  Math.max(0.1, Math.min(10, Number((0.1 * Math.pow(100, val / 1000)).toFixed(2))));

export const AnnotationToolbar: React.FC<AnnotationToolbarProps> = React.memo(({
  theme,
  activeTool,
  activeShapeKind,
  smoothingLevel,
  holdToShape,
  scratchOutToErase,
  neatWritingMode,
  handwritingFont,
  hasStrokesOnPage,
  isConvertingHandwriting,
  paperStyle,
  isPdfPage,
  zoom,
  sidebarOpen,
  moreMenuOpen,
  canUndo,
  canRedo,
  savedNotice,
  onSelectTool,
  onSelectShapeKind,
  onChangeSmoothingLevel,
  onToggleHoldToShape,
  onToggleScratchOutToErase,
  onChangeNeatWritingMode,
  onChangeHandwritingFont,
  onBeautifyPage,
  onConvertPageToFont,
  onChangePaperStyle,
  onToggleSidebar,
  onToggleSearch,
  onSaveNow,
  onAddPage,
  onInsertImage,
  onUndo,
  onRedo,
  onZoomChange,
  onExportPdf,
  onExportPng,
  onToggleMoreMenu,
}) => {
  const [openMenu, setOpenMenu] = useState<'shapes' | 'neat' | 'paper' | 'zoom' | 'export' | null>(
    null
  );
  const isNavy = theme === 'navy';
  const smoothValue = normalizeSmoothingStrength(smoothingLevel);
  const currentFontMeta = getHandwritingFontOption(handwritingFont);

  const toolBtnClass = (isActive: boolean) =>
    `h-8 w-8 rounded-lg inline-flex items-center justify-center transition-colors shrink-0 ${
      isActive
        ? isNavy
          ? 'bg-[#DCE6F5] text-[#162C54] shadow-sm'
          : 'bg-slate-300/90 text-slate-900 shadow-inner'
        : isNavy
          ? 'text-blue-100 hover:bg-white/12'
          : 'text-slate-700 hover:bg-black/8'
    }`;

  const iconBtnClass = (disabled = false) =>
    `h-8 w-8 rounded-lg inline-flex items-center justify-center transition-colors shrink-0 ${
      disabled
        ? 'opacity-35 cursor-not-allowed'
        : isNavy
          ? 'text-blue-100 hover:bg-white/12'
          : 'text-slate-700 hover:bg-black/8'
    }`;

  const dividerClass = `h-5 w-px mx-1.5 shrink-0 ${isNavy ? 'bg-white/15' : 'bg-slate-300'}`;

  const neatModeLabel =
    neatWritingMode === 'font'
      ? `Auto Font · ${currentFontMeta.label}`
      : neatWritingMode === 'ink'
        ? 'Neat Ink'
        : 'Neat Writing: Off';

  return (
    <div
      role="toolbar"
      aria-label="Annotation tools"
      className={`h-11 px-3 flex items-center justify-between gap-2 select-none shrink-0 relative z-30 overflow-x-auto no-scrollbar ${
        isNavy
          ? 'bg-[#1D396C] text-white border-b border-black/25'
          : 'bg-[#F3F4F6] text-slate-800 border-b border-slate-300'
      }`}
    >
      {/* Left: Navigation & Undo/Redo */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label="Toggle page thumbnails sidebar"
          aria-pressed={sidebarOpen}
          title="Pages"
          className={toolBtnClass(sidebarOpen)}
        >
          <PanelLeft className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onToggleSearch}
          aria-label="Search document"
          title="Search PDF or notes"
          className={iconBtnClass()}
        >
          <Search className="w-4 h-4" />
        </button>

        <div className={dividerClass} />

        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          aria-label="Undo"
          title="Undo (Ctrl+Z)"
          className={iconBtnClass(!canUndo)}
        >
          <Undo2 className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          aria-label="Redo"
          title="Redo (Ctrl+Y)"
          className={iconBtnClass(!canRedo)}
        >
          <Redo2 className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onSaveNow}
          aria-label="Save notebook"
          title="Save notebook"
          className={`h-8 px-2 rounded-lg inline-flex items-center gap-1 text-xs font-medium transition-colors shrink-0 ${
            savedNotice
              ? isNavy
                ? 'bg-emerald-500/25 text-emerald-200'
                : 'bg-emerald-100 text-emerald-800'
              : isNavy
                ? 'text-blue-100 hover:bg-white/12'
                : 'text-slate-700 hover:bg-black/8'
          }`}
        >
          <Save className="w-4 h-4" />
          {savedNotice && <span className="hidden sm:inline">Saved</span>}
        </button>
      </div>

      {/* Center: All Core Writing & Annotation Tools (Size & Color live in the Movable Dock) */}
      <div className="flex items-center gap-1 shrink-0 py-0.5">
        <button
          type="button"
          onClick={() => {
            onSelectTool('fountain');
            setOpenMenu(null);
          }}
          aria-label="Fountain pen"
          aria-pressed={activeTool === 'fountain'}
          title="Fountain Pen"
          className={toolBtnClass(activeTool === 'fountain')}
        >
          <Feather className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => {
            onSelectTool('pen');
            setOpenMenu(null);
          }}
          aria-label="Smooth pen"
          aria-pressed={activeTool === 'pen'}
          title="Pen"
          className={toolBtnClass(activeTool === 'pen')}
        >
          <Pen className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => {
            onSelectTool('highlighter');
            setOpenMenu(null);
          }}
          aria-label="Highlighter"
          aria-pressed={activeTool === 'highlighter'}
          title="Highlighter"
          className={toolBtnClass(activeTool === 'highlighter')}
        >
          <Highlighter className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => {
            onSelectTool('eraser');
            setOpenMenu(null);
          }}
          aria-label="Eraser"
          aria-pressed={activeTool === 'eraser'}
          title="Eraser"
          className={toolBtnClass(activeTool === 'eraser')}
        >
          <Eraser className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => {
            onSelectTool('lasso');
            setOpenMenu(null);
          }}
          aria-label="Lasso select"
          aria-pressed={activeTool === 'lasso'}
          title="Lasso Select"
          className={toolBtnClass(activeTool === 'lasso')}
        >
          <Lasso className="w-4 h-4" />
        </button>

        <div className={dividerClass} />

        {/* Shapes Picker (16 Shapes in Compact Grid) */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              onSelectTool('shape');
              setOpenMenu((prev) => (prev === 'shapes' ? null : 'shapes'));
            }}
            aria-label="Shapes tool"
            aria-pressed={activeTool === 'shape'}
            aria-expanded={openMenu === 'shapes'}
            title="Shapes (16 shapes)"
            className={toolBtnClass(activeTool === 'shape')}
          >
            <ShapeGlyph kind={activeShapeKind} className="w-4 h-4" />
          </button>

          {openMenu === 'shapes' && (
            <div
              className="fixed mt-2 z-50"
              style={{ transform: 'translateX(-35%)' }}
            >
              <ShapePickerGrid
                activeShapeKind={activeShapeKind}
                onSelectShape={(kind) => {
                  onSelectShapeKind(kind);
                  onSelectTool('shape');
                  setOpenMenu(null);
                }}
              />
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            onSelectTool('text');
            setOpenMenu(null);
          }}
          aria-label="Text tool"
          aria-pressed={activeTool === 'text'}
          title="Type note with handwriting font"
          className={toolBtnClass(activeTool === 'text')}
        >
          <Type className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => {
            onInsertImage();
            setOpenMenu(null);
          }}
          aria-label="Insert image"
          title="Insert image"
          className={iconBtnClass()}
        >
          <ImagePlus className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => {
            onSelectTool('laser');
            setOpenMenu(null);
          }}
          aria-label="Laser pointer"
          aria-pressed={activeTool === 'laser'}
          title="Laser pointer"
          className={toolBtnClass(activeTool === 'laser')}
        >
          <Sparkles className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => {
            onSelectTool('pan');
            setOpenMenu(null);
          }}
          aria-label="Hand pan mode"
          aria-pressed={activeTool === 'pan'}
          title="Pan / Scroll & select images"
          className={toolBtnClass(activeTool === 'pan')}
        >
          <Hand className="w-4 h-4" />
        </button>

        <div className={dividerClass} />

        {/* GoodNotes-style Neat Writing & Auto Handwriting Font Toggle */}
        <div className="relative">
          <button
            type="button"
            data-testid="neat-writing-trigger"
            onClick={() => setOpenMenu((prev) => (prev === 'neat' ? null : 'neat'))}
            aria-label="Neat handwriting and auto-font options"
            aria-expanded={openMenu === 'neat'}
            title="Auto-convert or smooth your handwriting"
            className={`h-8 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap transition-colors shrink-0 ${
              neatWritingMode !== 'off'
                ? isNavy
                  ? 'bg-[#DCE6F5] text-[#162C54] shadow-sm font-semibold'
                  : 'bg-slate-900 text-white shadow-sm font-semibold'
                : isNavy
                  ? 'text-blue-100 hover:bg-white/12'
                  : 'text-slate-700 hover:bg-black/8'
            }`}
          >
            <Wand2 className={`w-3.5 h-3.5 ${isConvertingHandwriting ? 'animate-pulse' : ''}`} />
            <span className="hidden sm:inline">
              {isConvertingHandwriting ? 'Converting...' : neatModeLabel}
            </span>
          </button>

          {openMenu === 'neat' && (
            <div
              data-testid="neat-writing-menu"
              className="fixed mt-2 w-80 bg-white text-slate-800 border border-slate-200 rounded-xl shadow-2xl p-3.5 z-50 space-y-3.5"
              style={{ transform: 'translateX(-35%)' }}
            >
              <div>
                <div className="text-[11px] font-semibold text-slate-600 mb-1.5">
                  While Writing With Pen
                </div>
                <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-lg">
                  {(
                    [
                      { id: 'off', label: 'Off' },
                      { id: 'ink', label: 'Neat Ink' },
                      { id: 'font', label: 'Auto Font' },
                    ] as const
                  ).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      data-testid={`neat-mode-${mode.id}`}
                      onClick={() => onChangeNeatWritingMode(mode.id)}
                      className={`py-1.5 px-2 rounded-md text-[11px] font-medium transition-colors ${
                        neatWritingMode === mode.id
                          ? 'bg-white text-[#1D396C] shadow-sm font-semibold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
                <p className="mt-1.5 text-[11px] text-slate-500 leading-snug">
                  {neatWritingMode === 'font'
                    ? 'Leave Auto Font on: when you pause writing, your handwriting turns into clean, readable handwriting font.'
                    : neatWritingMode === 'ink'
                      ? 'Leave Neat Ink on: your pen strokes automatically smooth and align straight on the line.'
                      : 'Raw pen mode. Pick Neat Ink or Auto Font above for cleaner handwriting.'}
                </p>
              </div>

              <div>
                <div className="text-[11px] font-semibold text-slate-600 mb-1.5">
                  Handwriting Font Style
                </div>
                <div className="grid grid-cols-1 gap-1">
                  {HANDWRITING_FONTS.map((font) => {
                    const selected = handwritingFont === font.id;
                    return (
                      <button
                        key={font.id}
                        type="button"
                        data-testid={`font-option-${font.id}`}
                        onClick={() => onChangeHandwritingFont(font.id)}
                        className={`w-full px-2.5 py-1.5 rounded-lg border text-left flex items-center justify-between transition-colors ${
                          selected
                            ? 'bg-blue-50 border-blue-400 text-blue-900'
                            : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <span className="text-xs font-medium">{font.label}</span>
                        <span
                          className="text-sm text-slate-600"
                          style={{ fontFamily: font.cssFamily }}
                        >
                          Clean Notes
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 mb-1">
                  <span>Stroke Smoothness</span>
                  <span className="font-mono text-blue-700 tabular-nums">{smoothValue} / 500</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={500}
                  step={10}
                  value={smoothValue}
                  aria-label="Writing smoothness level 0 to 500"
                  onChange={(e) => onChangeSmoothingLevel(Number(e.target.value))}
                  className="w-full accent-[#1D396C] cursor-pointer"
                />
              </div>

              <div className="space-y-2">
                <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-2 space-y-1.5">
                  <label className="flex items-center justify-between gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                    <span>Scratch-out scribble to erase</span>
                    <input
                      type="checkbox"
                      data-testid="toggle-scratch-out"
                      checked={scratchOutToErase}
                      onChange={onToggleScratchOutToErase}
                      className="accent-blue-600 w-3.5 h-3.5"
                    />
                  </label>
                  <div className="flex items-center gap-2.5 rounded-md bg-white border border-slate-200/80 px-2 py-1.5">
                    <svg
                      width="88"
                      height="32"
                      viewBox="0 0 88 32"
                      className="shrink-0"
                      aria-hidden="true"
                    >
                      <text
                        x="8"
                        y="21"
                        fill="#94A3B8"
                        fontSize="13"
                        fontFamily="Kalam, cursive"
                      >
                        mistake
                      </text>
                      {/* Heavy multi-loop / back-and-forth dense scribble gesture */}
                      <path
                        d="M 8 24 C 12 4, 28 4, 24 26 C 20 28, 12 6, 32 6 C 48 6, 36 27, 28 24 C 24 10, 56 5, 52 25 C 48 28, 40 7, 66 7 C 78 7, 68 27, 58 24 C 54 10, 82 6, 78 24"
                        fill="none"
                        stroke="#1D396C"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    <p className="text-[10.5px] leading-tight text-slate-600">
                      Circle or scrub heavily <span className="font-semibold text-slate-800">6–10+ times</span> directly over a mistake to erase it. Fast normal writing never erases.
                    </p>
                  </div>
                </div>

                <label className="flex items-center justify-between gap-2 text-xs text-slate-700 cursor-pointer">
                  <span>Hold pen to snap shapes</span>
                  <input
                    type="checkbox"
                    checked={holdToShape}
                    onChange={onToggleHoldToShape}
                    className="accent-blue-600 w-3.5 h-3.5"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                <button
                  type="button"
                  disabled={!hasStrokesOnPage}
                  onClick={() => {
                    onBeautifyPage();
                    setOpenMenu(null);
                  }}
                  className="py-2 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-800 text-[11px] font-semibold transition-colors"
                >
                  Smooth Page Ink
                </button>
                <button
                  type="button"
                  disabled={!hasStrokesOnPage || isConvertingHandwriting}
                  onClick={() => {
                    onConvertPageToFont();
                    setOpenMenu(null);
                  }}
                  className="py-2 px-2.5 rounded-lg bg-[#1D396C] hover:bg-[#162C54] disabled:opacity-40 text-white text-[11px] font-semibold transition-colors"
                >
                  Page → Neat Font
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right: Paper, Add Page, Zoom, Export, More */}
      <div className="flex items-center gap-1 shrink-0">
        {!isPdfPage && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu((prev) => (prev === 'paper' ? null : 'paper'))}
              aria-label="Paper template"
              title="Paper template"
              className={`h-8 px-2 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                isNavy ? 'hover:bg-white/12 text-blue-100' : 'hover:bg-black/8 text-slate-700'
              }`}
            >
              <Grid3X3 className="w-4 h-4" />
              <span className="hidden lg:inline">
                {PAPER_STYLE_LABEL_MAP[paperStyle] ?? 'Paper'}
              </span>
            </button>

            {openMenu === 'paper' && (
              <div className="absolute right-0 mt-1.5 w-52 max-h-80 overflow-y-auto bg-white text-slate-800 border border-slate-200 rounded-xl shadow-2xl py-1.5 z-50">
                {(['Classic', 'Study & Planning', 'Creative'] as const).map((group) => (
                  <div key={group}>
                    <div className="px-3 pt-1.5 pb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      {group}
                    </div>
                    {PAPER_TEMPLATE_LIST.filter((t) => t.category === group).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          onChangePaperStyle(opt.id);
                          setOpenMenu(null);
                        }}
                        className={`w-full text-left px-3 py-1.5 text-xs flex items-center justify-between hover:bg-slate-100 ${
                          paperStyle === opt.id ? 'font-semibold text-blue-700 bg-blue-50/70' : ''
                        }`}
                      >
                        <span>{opt.label}</span>
                        {paperStyle === opt.id && <span aria-hidden="true">✓</span>}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={onAddPage}
          aria-label="Add blank page"
          title="Add page"
          className={iconBtnClass()}
        >
          <FilePlus2 className="w-4 h-4" />
        </button>

        {/* Zoom Controls (10% to 1000%) */}
        <div className="relative">
          <div
            className={`flex items-center rounded-lg px-1 h-8 text-xs tabular-nums ${
              isNavy ? 'bg-black/20 text-blue-100' : 'bg-white border border-slate-300 text-slate-700'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                const step = zoom <= 0.4 ? 0.05 : zoom <= 1.4 ? 0.1 : zoom <= 3 ? 0.25 : 0.5;
                onZoomChange(Math.max(0.1, Number((zoom - step).toFixed(2))));
              }}
              aria-label="Zoom out"
              title="Zoom out"
              className="p-1 hover:opacity-75"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setOpenMenu((prev) => (prev === 'zoom' ? null : 'zoom'))}
              aria-label="Zoom presets and slider"
              title="Zoom presets (10% to 1000%)"
              className="px-1 sm:px-1.5 font-mono text-[11px] min-w-[44px] text-center hover:opacity-80"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => {
                const step = zoom < 0.4 ? 0.05 : zoom < 1.4 ? 0.1 : zoom < 3 ? 0.25 : 0.5;
                onZoomChange(Math.min(10, Number((zoom + step).toFixed(2))));
              }}
              aria-label="Zoom in"
              title="Zoom in"
              className="p-1 hover:opacity-75"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          {openMenu === 'zoom' && (
            <div className="absolute right-0 mt-1.5 w-60 bg-white text-slate-800 border border-slate-200 rounded-xl shadow-2xl p-3 z-50 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                <span>Zoom Level</span>
                <span className="font-mono text-blue-700 tabular-nums">{Math.round(zoom * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1000}
                step={5}
                value={zoomToSlider(zoom)}
                aria-label="Zoom percentage slider 10 to 1000"
                aria-valuetext={`${Math.round(zoom * 100)}%`}
                onChange={(e) => onZoomChange(sliderToZoom(Number(e.target.value)))}
                className="w-full accent-[#1D396C] cursor-pointer"
              />
              <div className="grid grid-cols-3 gap-1.5">
                {ZOOM_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      onZoomChange(preset);
                      setOpenMenu(null);
                    }}
                    className={`py-1.5 rounded-lg text-[11px] font-mono font-medium transition-colors ${
                      Math.abs(zoom - preset) < 0.02
                        ? 'bg-[#1D396C] text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {Math.round(preset * 100)}%
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Export Menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu((prev) => (prev === 'export' ? null : 'export'))}
            aria-label="Export document"
            title="Export PDF or PNG"
            className={`h-8 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              isNavy
                ? 'bg-blue-500 hover:bg-blue-400 text-white'
                : 'bg-slate-900 hover:bg-slate-800 text-white'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Export</span>
          </button>

          {openMenu === 'export' && (
            <div className="absolute right-0 mt-1.5 w-48 bg-white text-slate-800 border border-slate-200 rounded-lg shadow-xl py-1 z-50">
              <button
                type="button"
                onClick={() => {
                  onExportPdf();
                  setOpenMenu(null);
                }}
                className="w-full text-left px-3 py-2 text-xs hover:bg-slate-100 font-medium"
              >
                Export Annotated PDF
              </button>
              <button
                type="button"
                onClick={() => {
                  onExportPng();
                  setOpenMenu(null);
                }}
                className="w-full text-left px-3 py-2 text-xs hover:bg-slate-100"
              >
                Download Current Page (PNG)
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            setOpenMenu(null);
            onToggleMoreMenu();
          }}
          aria-label="Page options and settings"
          aria-expanded={moreMenuOpen}
          title="Page options"
          className={toolBtnClass(moreMenuOpen)}
        >
          <MoreHorizontal className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
});
