import React, { useEffect, useRef, useState } from 'react';
import {
  GripHorizontal,
  GripVertical,
  Minus,
  Plus,
  Trash2,
} from 'lucide-react';
import type { ShapeKind, ToolType } from '../types/notes';
import {
  MAX_THICKNESS,
  MIN_THICKNESS,
  formatThickness,
  stepThicknessLevel,
  thicknessToLevel,
} from '../utils/thicknessMeter';
import {
  clampDockCoordinates,
  getDockedCoordinates,
  resolveDockPlacement,
  type DockBounds,
  type DockEdge,
  type ToolDockPosition,
} from '../utils/toolDock';
import { ShapeGlyph, ShapePickerGrid } from './ShapePickerGrid';

interface FloatingToolDockProps {
  workspaceRef: React.RefObject<HTMLDivElement | null>;
  sidebarOpen: boolean;
  position: ToolDockPosition;
  activeTool: ToolType;
  activeShapeKind: ShapeKind;
  penColor: string;
  strokeWidth: number;
  highlighterWidth: number;
  eraserRadius: number;
  hasContentOnPage: boolean;
  onPositionChange: (next: ToolDockPosition) => void;
  onSelectTool: (tool: ToolType) => void;
  onSelectShapeKind: (kind: ShapeKind) => void;
  onSelectColor: (color: string) => void;
  onSelectWidth: (width: number) => void;
  onSelectHighlighterWidth: (width: number) => void;
  onSelectEraserRadius: (radius: number) => void;
  onClearPage: () => void;
}

const PEN_WIDTH_PRESETS = [
  { label: 'Fine stroke', value: 2, visualPx: 1.5 },
  { label: 'Medium stroke', value: 3.5, visualPx: 3 },
  { label: 'Bold stroke', value: 6, visualPx: 5 },
];

const HIGHLIGHTER_WIDTH_PRESETS = [
  { label: 'Narrow highlighter', value: 12, visualPx: 2.5 },
  { label: 'Medium highlighter', value: 18, visualPx: 4 },
  { label: 'Wide highlighter', value: 26, visualPx: 6 },
];

const ERASER_SIZE_PRESETS = [
  { label: 'Small eraser', value: 8, dotPx: 9 },
  { label: 'Medium eraser', value: 16, dotPx: 14 },
  { label: 'Large eraser', value: 28, dotPx: 20 },
];

const DOCK_COLORS = [
  { name: 'Ink Black', value: '#1E293B' },
  { name: 'Royal Blue', value: '#2563EB' },
  { name: 'Crimson Red', value: '#EF4444' },
  { name: 'Highlight Yellow', value: '#FACC15' },
];

const VERT_SIZE = { width: 52, height: 356 };
const HORIZ_SIZE = { width: 376, height: 52 };

export const FloatingToolDock: React.FC<FloatingToolDockProps> = React.memo(({
  workspaceRef,
  sidebarOpen,
  position,
  activeTool,
  activeShapeKind,
  penColor,
  strokeWidth,
  highlighterWidth,
  eraserRadius,
  hasContentOnPage,
  onPositionChange,
  onSelectTool,
  onSelectShapeKind,
  onSelectColor,
  onSelectWidth,
  onSelectHighlighterWidth,
  onSelectEraserRadius,
  onClearPage,
}) => {
  const dockRef = useRef<HTMLDivElement | null>(null);
  const [draggingCoords, setDraggingCoords] = useState<{ x: number; y: number } | null>(null);
  const [snapPreviewEdge, setSnapPreviewEdge] = useState<DockEdge | null>(null);
  const [shapeMenuOpen, setShapeMenuOpen] = useState(false);
  const [, setMeasureTick] = useState(0);
  const [bounds, setBounds] = useState<DockBounds>({
    width: 1200,
    height: 760,
    leftInset: sidebarOpen ? 208 : 0,
    topInset: 0,
  });

  const dragMetaRef = useRef<{
    pointerId: number;
    offsetX: number;
    offsetY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    const updateBounds = () => {
      const el = workspaceRef.current;
      if (!el) return;
      setBounds({
        width: el.clientWidth,
        height: el.clientHeight,
        leftInset: sidebarOpen ? 208 : 0,
        topInset: 0,
      });
    };
    updateBounds();
    const el = workspaceRef.current;
    if (!el || typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateBounds);
      return () => window.removeEventListener('resize', updateBounds);
    }
    const ro = new ResizeObserver(updateBounds);
    ro.observe(el);
    return () => ro.disconnect();
  }, [workspaceRef, sidebarOpen]);

  useEffect(() => {
    setMeasureTick((t) => t + 1);
  }, [position.orientation, position.edge, activeTool]);

  useEffect(() => {
    if (activeTool !== 'shape') {
      setShapeMenuOpen(false);
    }
  }, [activeTool]);

  const isHorizontal = position.orientation === 'horizontal';
  const measuredSize = dockRef.current
    ? {
        width: dockRef.current.offsetWidth || (isHorizontal ? HORIZ_SIZE.width : VERT_SIZE.width),
        height: dockRef.current.offsetHeight || (isHorizontal ? HORIZ_SIZE.height : VERT_SIZE.height),
      }
    : isHorizontal
      ? HORIZ_SIZE
      : VERT_SIZE;

  const resolvedCoords = draggingCoords ?? getDockedCoordinates(position, measuredSize, bounds);

  const handleGripPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.stopPropagation();

    const wsRect = workspaceRef.current?.getBoundingClientRect();
    const dockRect = dockRef.current?.getBoundingClientRect();
    if (!wsRect || !dockRect) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    dragMetaRef.current = {
      pointerId: e.pointerId,
      offsetX: e.clientX - dockRect.left,
      offsetY: e.clientY - dockRect.top,
      lastX: resolvedCoords.x,
      lastY: resolvedCoords.y,
      moved: false,
    };
    setDraggingCoords({ x: resolvedCoords.x, y: resolvedCoords.y });
    setShapeMenuOpen(false);
  };

  const handleGripPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const meta = dragMetaRef.current;
    const wsRect = workspaceRef.current?.getBoundingClientRect();
    if (!meta || !wsRect) return;

    const rawX = e.clientX - wsRect.left - meta.offsetX;
    const rawY = e.clientY - wsRect.top - meta.offsetY;
    const clamped = clampDockCoordinates(
      rawX,
      rawY,
      measuredSize.width,
      measuredSize.height,
      bounds
    );

    if (Math.hypot(clamped.x - meta.lastX, clamped.y - meta.lastY) > 2) {
      meta.moved = true;
    }
    meta.lastX = clamped.x;
    meta.lastY = clamped.y;
    setDraggingCoords(clamped);

    const pointerWsX = e.clientX - wsRect.left;
    const pointerWsY = e.clientY - wsRect.top;
    const preview = resolveDockPlacement(
      pointerWsX,
      pointerWsY,
      VERT_SIZE,
      HORIZ_SIZE,
      bounds,
      position.orientation
    );
    setSnapPreviewEdge(preview.edge === 'float' ? null : preview.edge);
  };

  const handleGripPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const meta = dragMetaRef.current;
    const wsRect = workspaceRef.current?.getBoundingClientRect();
    if (!meta) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragMetaRef.current = null;

    const pointerWsX = wsRect ? e.clientX - wsRect.left : meta.lastX + measuredSize.width / 2;
    const pointerWsY = wsRect ? e.clientY - wsRect.top : meta.lastY + measuredSize.height / 2;
    const nextPos = resolveDockPlacement(
      pointerWsX,
      pointerWsY,
      VERT_SIZE,
      HORIZ_SIZE,
      bounds,
      position.orientation
    );

    setDraggingCoords(null);
    setSnapPreviewEdge(null);

    if (meta.moved) {
      onPositionChange(nextPos);
    }
  };

  const handleToggleOrientation = () => {
    const nextOrientation = isHorizontal ? 'vertical' : 'horizontal';
    const nextSize = nextOrientation === 'horizontal' ? HORIZ_SIZE : VERT_SIZE;
    const clamped = clampDockCoordinates(
      resolvedCoords.x,
      resolvedCoords.y,
      nextSize.width,
      nextSize.height,
      bounds
    );
    onPositionChange({
      edge: 'float',
      orientation: nextOrientation,
      x: clamped.x,
      y: clamped.y,
    });
  };

  const isEraser = activeTool === 'eraser';
  const isShape = activeTool === 'shape';
  const isHighlighter = activeTool === 'highlighter';
  const isPenLike = activeTool === 'pen' || activeTool === 'fountain';
  const isCustomColor = !DOCK_COLORS.some(
    (c) => c.value.toLowerCase() === penColor.toLowerCase()
  );

  const divider = (
    <div
      className={
        isHorizontal
          ? 'w-px h-5 bg-white/15 mx-0.5 shrink-0'
          : 'h-px w-5 bg-white/15 my-0.5 shrink-0'
      }
    />
  );

  const shapePopoverStyle: React.CSSProperties =
    position.edge === 'right'
      ? {
          right: `${bounds.width - resolvedCoords.x + 10}px`,
          top: `${Math.max(12, Math.min(bounds.height - 210, resolvedCoords.y + 18))}px`,
        }
      : position.edge === 'bottom'
        ? {
            left: `${Math.max(12, Math.min(bounds.width - 188, resolvedCoords.x + 16))}px`,
            bottom: `${bounds.height - resolvedCoords.y + 10}px`,
          }
        : position.edge === 'top'
          ? {
              left: `${Math.max(12, Math.min(bounds.width - 188, resolvedCoords.x + 16))}px`,
              top: `${resolvedCoords.y + measuredSize.height + 10}px`,
            }
          : {
              left: `${Math.min(bounds.width - 188, resolvedCoords.x + measuredSize.width + 10)}px`,
              top: `${Math.max(12, Math.min(bounds.height - 210, resolvedCoords.y + 18))}px`,
            };

  const renderColorSwatches = () => (
    <>
      {DOCK_COLORS.map((swatch) => {
        const selected = penColor.toLowerCase() === swatch.value.toLowerCase();
        return (
          <button
            key={swatch.value}
            type="button"
            onClick={() => onSelectColor(swatch.value)}
            aria-label={`Dock color ${swatch.name}`}
            title={swatch.name}
            className={`w-7 h-7 rounded-full inline-flex items-center justify-center transition-transform shrink-0 ${
              selected ? 'ring-2 ring-white scale-110' : 'hover:scale-105'
            }`}
          >
            <span
              className="w-5 h-5 rounded-full border border-white/25 block"
              style={{ backgroundColor: swatch.value }}
            />
          </button>
        );
      })}

      <label
        title="Custom ink color"
        aria-label="Dock custom color"
        className={`w-7 h-7 rounded-full border border-dashed border-slate-400 hover:border-white cursor-pointer inline-flex items-center justify-center shrink-0 transition-transform ${
          isCustomColor ? 'ring-2 ring-white scale-110' : ''
        }`}
        style={isCustomColor ? { backgroundColor: penColor } : undefined}
      >
        <Plus className="w-3.5 h-3.5 text-white drop-shadow" />
        <input
          type="color"
          value={penColor}
          onChange={(e) => onSelectColor(e.target.value)}
          aria-label="Dock custom color picker"
          className="opacity-0 w-0 h-0"
        />
      </label>
    </>
  );

  const renderSizeControls = () => {
    const cur = isHighlighter ? highlighterWidth : strokeWidth;
    const setCur = isHighlighter ? onSelectHighlighterWidth : onSelectWidth;
    const presets = isHighlighter ? HIGHLIGHTER_WIDTH_PRESETS : PEN_WIDTH_PRESETS;
    const lv = thicknessToLevel(cur);

    return (
      <>
        {presets.map((preset) => {
          const isSelected = Math.abs(cur - preset.value) < 0.05;
          return (
            <button
              key={preset.value}
              type="button"
              onClick={() => setCur(preset.value)}
              aria-label={`Dock ${preset.label}`}
              aria-pressed={isSelected}
              title={preset.label}
              className={`w-8 h-7 rounded-full inline-flex items-center justify-center transition-colors shrink-0 ${
                isSelected ? 'bg-white/20 ring-1 ring-white/40' : 'hover:bg-white/10'
              }`}
            >
              <span
                className="w-4 rounded-full bg-white block"
                style={{ height: `${preset.visualPx}px` }}
              />
            </button>
          );
        })}

        <div
          className={`flex items-center gap-0.5 shrink-0 ${
            isHorizontal ? 'flex-row px-0.5' : 'flex-col py-0.5'
          }`}
        >
          <button
            type="button"
            onClick={() => setCur(stepThicknessLevel(cur, -1))}
            disabled={cur <= MIN_THICKNESS}
            aria-label="Dock decrease thickness"
            title={`Decrease thickness (Lv ${lv}/200 · ${formatThickness(cur)}px)`}
            className="w-6 h-5 rounded-full inline-flex items-center justify-center text-slate-300 hover:bg-white/15 hover:text-white disabled:opacity-30 transition-colors"
          >
            <Minus className="w-3 h-3" />
          </button>
          <span
            title={`Level ${lv}/200 · ${formatThickness(cur)}px`}
            className="text-[9px] font-mono tabular-nums text-cyan-300 leading-none px-0.5"
          >
            {formatThickness(cur)}
          </span>
          <button
            type="button"
            onClick={() => setCur(stepThicknessLevel(cur, 1))}
            disabled={cur >= MAX_THICKNESS}
            aria-label="Dock increase thickness"
            title={`Increase thickness (Lv ${lv}/200 · ${formatThickness(cur)}px)`}
            className="w-6 h-5 rounded-full inline-flex items-center justify-center text-slate-300 hover:bg-white/15 hover:text-white disabled:opacity-30 transition-colors"
          >
            <Plus className="w-3 h-3" />
          </button>
        </div>
      </>
    );
  };

  return (
    <>
      {snapPreviewEdge && (
        <div
          aria-hidden="true"
          className="absolute z-20 pointer-events-none border-2 border-dashed border-cyan-400/70 bg-cyan-400/10 rounded-2xl transition-all"
          style={
            snapPreviewEdge === 'top'
              ? {
                  top: '12px',
                  left: `${Math.round((bounds.width + (bounds.leftInset ?? 0) - HORIZ_SIZE.width) / 2)}px`,
                  width: `${HORIZ_SIZE.width}px`,
                  height: `${HORIZ_SIZE.height}px`,
                }
              : snapPreviewEdge === 'bottom'
                ? {
                    bottom: '12px',
                    left: `${Math.round((bounds.width + (bounds.leftInset ?? 0) - HORIZ_SIZE.width) / 2)}px`,
                    width: `${HORIZ_SIZE.width}px`,
                    height: `${HORIZ_SIZE.height}px`,
                  }
                : snapPreviewEdge === 'left'
                  ? {
                      left: `${(bounds.leftInset ?? 0) + 14}px`,
                      top: '68px',
                      width: `${VERT_SIZE.width}px`,
                      height: '280px',
                    }
                  : {
                      right: '14px',
                      top: '68px',
                      width: `${VERT_SIZE.width}px`,
                      height: '280px',
                    }
          }
        />
      )}

      {/* Compact Small Shape Grid Popover */}
      {shapeMenuOpen && (
        <div
          className="absolute z-40"
          style={shapePopoverStyle}
          onClick={(e) => e.stopPropagation()}
        >
          <ShapePickerGrid
            dark
            activeShapeKind={activeShapeKind}
            onSelectShape={(kind) => {
              onSelectShapeKind(kind);
              onSelectTool('shape');
              setShapeMenuOpen(false);
            }}
          />
        </div>
      )}

      {/* Movable Tool Settings Dock (Size & Color only) */}
      <div
        ref={dockRef}
        data-testid="floating-tool-dock"
        data-dock-edge={position.edge}
        data-dock-orientation={position.orientation}
        style={{
          left: `${resolvedCoords.x}px`,
          top: `${resolvedCoords.y}px`,
        }}
        className={`absolute z-30 flex items-center gap-1.5 p-1.5 rounded-[22px] bg-[#191A1F] text-white border border-white/12 shadow-[0_14px_34px_rgba(0,0,0,0.48)] select-none ${
          isHorizontal
            ? 'flex-row max-w-[calc(100%-28px)] overflow-x-auto no-scrollbar'
            : 'flex-col max-h-[calc(100%-28px)] overflow-y-auto no-scrollbar'
        } ${draggingCoords ? 'ring-2 ring-cyan-400/60 scale-[1.02]' : 'transition-[left,top] duration-150 ease-out'}`}
      >
        <div
          role="button"
          tabIndex={0}
          data-testid="floating-dock-grip"
          aria-label="Drag writing toolbar to top, left, right, or bottom"
          title="Drag to move · Double-click to rotate"
          onPointerDown={handleGripPointerDown}
          onPointerMove={handleGripPointerMove}
          onPointerUp={handleGripPointerUp}
          onPointerCancel={handleGripPointerUp}
          onDoubleClick={handleToggleOrientation}
          className={`flex items-center justify-center rounded-full text-slate-400 hover:text-white hover:bg-white/10 cursor-grab active:cursor-grabbing touch-none shrink-0 ${
            isHorizontal ? 'w-6 h-8' : 'w-8 h-5'
          }`}
        >
          {isHorizontal ? (
            <GripVertical className="w-3.5 h-3.5" />
          ) : (
            <GripHorizontal className="w-3.5 h-3.5" />
          )}
        </div>

        {/* Eraser: ONLY eraser sizes + clear */}
        {isEraser && (
          <>
            {ERASER_SIZE_PRESETS.map((preset) => {
              const active = eraserRadius === preset.value;
              return (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => onSelectEraserRadius(preset.value)}
                  aria-label={preset.label}
                  aria-pressed={active}
                  title={`${preset.label} (${preset.value}px)`}
                  className={`w-8 h-8 rounded-full inline-flex items-center justify-center transition-all shrink-0 ${
                    active ? 'bg-white/18 ring-2 ring-cyan-400' : 'hover:bg-white/10'
                  }`}
                >
                  <span
                    className="rounded-full bg-slate-200 border border-slate-400 block"
                    style={{ width: `${preset.dotPx}px`, height: `${preset.dotPx}px` }}
                  />
                </button>
              );
            })}

            {divider}

            <button
              type="button"
              disabled={!hasContentOnPage}
              onClick={onClearPage}
              aria-label="Clear ink on current page"
              title="Clear current page ink"
              className="w-8 h-8 rounded-full inline-flex items-center justify-center text-red-300 hover:bg-red-500/20 disabled:opacity-30 transition-colors shrink-0"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </>
        )}

        {/* Pen / Fountain / Highlighter: ONLY size + color */}
        {(isPenLike || isHighlighter) && (
          <>
            {renderSizeControls()}
            {divider}
            {renderColorSwatches()}
          </>
        )}

        {/* Shapes: compact shapes popover button + size + color */}
        {isShape && (
          <>
            <button
              type="button"
              onClick={() => setShapeMenuOpen((v) => !v)}
              aria-label="Dock shapes"
              aria-expanded={shapeMenuOpen}
              title="Choose shape"
              className="w-8 h-8 rounded-full inline-flex items-center justify-center bg-[#197B8C] text-white shadow-sm ring-1 ring-cyan-300/40 shrink-0"
            >
              <ShapeGlyph kind={activeShapeKind} className="w-4 h-4" />
            </button>
            {divider}
            {renderSizeControls()}
            {divider}
            {renderColorSwatches()}
          </>
        )}

        {/* Text / Pan / Lasso / Laser: color swatches only */}
        {!isEraser && !isPenLike && !isHighlighter && !isShape && renderColorSwatches()}
      </div>
    </>
  );
});
