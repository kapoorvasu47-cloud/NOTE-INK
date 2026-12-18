import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Trash2, Wand2 } from 'lucide-react';
import type {
  HandwritingFontId,
  ImageItem,
  InkStroke,
  NeatWritingMode,
  PageData,
  SelectionState,
  ShapeItem,
  ShapeKind,
  StrokePoint,
  TextItem,
  ToolType,
} from '../types/notes';
import { drawPaperBackground, drawShape, drawStroke } from '../utils/exportDocument';
import {
  DEFAULT_TEXT_SIZE,
  HANDWRITING_FONTS,
  clampTextFontSize,
  getFontCssFamily,
} from '../utils/handwritingFonts';
import { buildInkCursorCss } from '../utils/inkCursor';
import {
  beautifyStrokePoints,
  detectHeldShape,
  normalizeSmoothingStrength,
  straightenAndBeautifyStrokes,
  type SmoothingLevel,
} from '../utils/handwritingBeautifier';
import {
  computeVelocityPressure,
  createId,
  hitTestShape,
  hitTestStroke,
  selectByLassoPolygon,
  translatePageSelection,
} from '../utils/inkGeometry';
import { snapValueToGrid } from '../utils/pageOperations';
import { renderPdfPageToCanvas } from '../utils/pdfEngine';
import { applyScratchOutErase } from '../utils/scratchOutErase';

interface NotePageCanvasProps {
  page: PageData;
  pageNumber: number;
  zoom: number;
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
  pdfBytes: Uint8Array | null;
  selection: SelectionState | null;
  isActivePage: boolean;
  onFocusPage: (pageId: string) => void;
  onUpdatePage: (pageId: string, updater: (prev: PageData) => PageData, recordHistory?: boolean) => void;
  onSetSelection: (sel: SelectionState | null) => void;
  onConvertStrokesToFont: (pageId: string, strokeIds: string[]) => Promise<void>;
}

interface LaserSample {
  x: number;
  y: number;
  t: number;
}

function normalizePoliteStylusPressure(raw: number): number {
  const clamped = Math.max(0.12, Math.min(1, raw));
  const curved = Math.pow(clamped, 0.72);
  return 0.36 + curved * 0.56;
}

export const NotePageCanvas: React.FC<NotePageCanvasProps> = React.memo(({
  page,
  pageNumber,
  zoom,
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
  pdfBytes,
  selection,
  isActivePage,
  onFocusPage,
  onUpdatePage,
  onSetSelection,
  onConvertStrokesToFont,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const inkCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const liveCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const activeStrokeRef = useRef<InkStroke | null>(null);
  const snappedHeldShapeRef = useRef<ShapeItem | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const liveDrawRafRef = useRef<number | null>(null);
  const lastSampleTimeRef = useRef<number>(0);

  const pendingNeatIdsRef = useRef<string[]>([]);
  const neatTimerRef = useRef<number | null>(null);
  const latestPageRef = useRef<PageData>(page);
  latestPageRef.current = page;

  const activeShapeRef = useRef<ShapeItem | null>(null);
  const lassoPointsRef = useRef<Array<{ x: number; y: number }>>([]);
  const isErasingRef = useRef(false);
  const erasedDuringDragRef = useRef(false);
  const draggingSelectionRef = useRef<{
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
  } | null>(null);

  const imageGestureRef = useRef<{
    imageId: string;
    mode: 'move' | 'resize';
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
    moved: boolean;
  } | null>(null);

  const laserTrailRef = useRef<LaserSample[]>([]);
  const laserRafRef = useRef<number | null>(null);

  const [isNearViewport, setIsNearViewport] = useState(pageNumber <= 3);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [selectedImageId, setSelectedImageId] = useState<string | null>(null);
  const prevImageCountRef = useRef<number>(page.images.length);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [loadedImagesVersion, setLoadedImagesVersion] = useState(0);
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());

  const [devicePixelRatio, setDevicePixelRatio] = useState<number>(() =>
    typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
  );

  const [settledZoom, setSettledZoom] = useState<number>(zoom);
  const zoomSettleTimerRef = useRef<number | null>(null);

  // Auto-select newly inserted image so user can immediately drag/resize/delete it
  useEffect(() => {
    if (page.images.length > prevImageCountRef.current) {
      const newest = page.images[page.images.length - 1];
      if (newest) {
        setSelectedImageId(newest.id);
      }
    } else if (
      selectedImageId &&
      !page.images.some((im) => im.id === selectedImageId)
    ) {
      setSelectedImageId(null);
    }
    prevImageCountRef.current = page.images.length;
  }, [page.images, selectedImageId]);

  // Clear image selection when switching to drawing/erasing tools so drawing on images works freely
  useEffect(() => {
    if (
      activeTool === 'pen' ||
      activeTool === 'fountain' ||
      activeTool === 'highlighter' ||
      activeTool === 'eraser' ||
      activeTool === 'shape'
    ) {
      setSelectedImageId(null);
    }
  }, [activeTool]);

  useEffect(() => {
    if (zoom === settledZoom) return;
    if (zoomSettleTimerRef.current !== null) {
      window.clearTimeout(zoomSettleTimerRef.current);
    }
    zoomSettleTimerRef.current = window.setTimeout(() => {
      zoomSettleTimerRef.current = null;
      setSettledZoom(zoom);
    }, 180);
    return () => {
      if (zoomSettleTimerRef.current !== null) {
        window.clearTimeout(zoomSettleTimerRef.current);
      }
    };
  }, [zoom, settledZoom]);

  useEffect(() => {
    const updateDpr = () => setDevicePixelRatio(window.devicePixelRatio || 1);
    window.addEventListener('resize', updateDpr);
    return () => window.removeEventListener('resize', updateDpr);
  }, []);

  const scaledW = Math.round(page.width * zoom);
  const scaledH = Math.round(page.height * zoom);
  const settledW = Math.max(1, Math.round(page.width * settledZoom));
  const settledH = Math.max(1, Math.round(page.height * settledZoom));

  const MAX_CANVAS_SIDE = 2560;
  const maxSafeDpr = MAX_CANVAS_SIDE / Math.max(1, Math.max(settledW, settledH));
  const effectiveDpr = Math.min(
    2,
    maxSafeDpr,
    Math.max(devicePixelRatio, 1.5 / Math.max(0.15, settledZoom))
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setIsNearViewport(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          setIsNearViewport(entry.isIntersecting);
        }
      },
      { rootMargin: '900px 900px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    for (const img of page.images) {
      if (!imageCacheRef.current.has(img.dataUrl)) {
        const el = new Image();
        el.onload = () => {
          imageCacheRef.current.set(img.dataUrl, el);
          setLoadedImagesVersion((v) => v + 1);
        };
        el.src = img.dataUrl;
      }
    }
  }, [page.images]);

  useEffect(() => {
    if (!isNearViewport) return;
    const canvas = bgCanvasRef.current;
    if (!canvas) return;
    let cancelled = false;

    if (page.pdfSourceId && page.pdfPageIndex && pdfBytes) {
      setPdfError(null);
      renderPdfPageToCanvas(
        page.pdfSourceId,
        pdfBytes,
        page.pdfPageIndex,
        canvas,
        settledW,
        settledH,
        effectiveDpr
      ).catch((err) => {
        if (!cancelled) {
          console.error('PDF page render error:', err);
          setPdfError('Unable to render this PDF page.');
        }
      });
    } else {
      canvas.width = Math.max(1, Math.round(settledW * effectiveDpr));
      canvas.height = Math.max(1, Math.round(settledH * effectiveDpr));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(effectiveDpr * settledZoom, 0, 0, effectiveDpr * settledZoom, 0, 0);
        drawPaperBackground(ctx, page.width, page.height, page.paperStyle);
      }
    }

    return () => {
      cancelled = true;
    };
  }, [
    isNearViewport,
    page.id,
    page.paperStyle,
    page.pdfSourceId,
    page.pdfPageIndex,
    page.width,
    page.height,
    pdfBytes,
    settledW,
    settledH,
    settledZoom,
    effectiveDpr,
  ]);

  useEffect(() => {
    if (!isNearViewport) return;
    const canvas = inkCanvasRef.current;
    if (!canvas) return;
    canvas.width = Math.max(1, Math.round(settledW * effectiveDpr));
    canvas.height = Math.max(1, Math.round(settledH * effectiveDpr));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(effectiveDpr * settledZoom, 0, 0, effectiveDpr * settledZoom, 0, 0);
    ctx.clearRect(0, 0, page.width, page.height);

    for (const img of page.images) {
      const el = imageCacheRef.current.get(img.dataUrl);
      if (el) {
        ctx.drawImage(el, img.x, img.y, img.width, img.height);
      }
    }

    for (const shape of page.shapes) {
      drawShape(ctx, shape);
    }

    for (const stroke of page.strokes) {
      drawStroke(ctx, stroke);
    }
  }, [
    isNearViewport,
    page.strokes,
    page.shapes,
    page.images,
    page.width,
    page.height,
    settledW,
    settledH,
    settledZoom,
    effectiveDpr,
    loadedImagesVersion,
  ]);

  useEffect(() => {
    const canvas = liveCanvasRef.current;
    if (!canvas) return;
    canvas.width = Math.max(1, Math.round(settledW * effectiveDpr));
    canvas.height = Math.max(1, Math.round(settledH * effectiveDpr));
  }, [settledW, settledH, effectiveDpr]);

  const clearHoldTimer = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  const clearNeatTimer = useCallback(() => {
    if (neatTimerRef.current !== null) {
      window.clearTimeout(neatTimerRef.current);
      neatTimerRef.current = null;
    }
  }, []);

  const scheduleNeatConversion = useCallback(() => {
    clearNeatTimer();
    if (neatWritingMode === 'off' || pendingNeatIdsRef.current.length === 0) return;

    const delayMs = neatWritingMode === 'font' ? 1200 : 900;
    neatTimerRef.current = window.setTimeout(() => {
      neatTimerRef.current = null;
      const batchIds = [...pendingNeatIdsRef.current];
      pendingNeatIdsRef.current = [];
      if (batchIds.length === 0) return;

      const current = latestPageRef.current;
      const idSet = new Set(batchIds);
      const presentIds = current.strokes.filter((s) => idSet.has(s.id)).map((s) => s.id);
      if (presentIds.length === 0) return;

      if (neatWritingMode === 'ink') {
        onUpdatePage(
          current.id,
          (prev) => {
            const pSet = new Set(presentIds);
            const targetStrokes = prev.strokes.filter((s) => pSet.has(s.id));
            if (targetStrokes.length === 0) return prev;
            const neat = straightenAndBeautifyStrokes(targetStrokes);
            const byId = new Map(neat.map((s) => [s.id, s]));
            return {
              ...prev,
              strokes: prev.strokes.map((s) => byId.get(s.id) ?? s),
            };
          },
          false
        );
      } else if (neatWritingMode === 'font') {
        void onConvertStrokesToFont(current.id, presentIds);
      }
    }, delayMs);
  }, [clearNeatTimer, neatWritingMode, onUpdatePage, onConvertStrokesToFont]);

  const clearLiveCanvas = useCallback(() => {
    if (liveDrawRafRef.current !== null) {
      cancelAnimationFrame(liveDrawRafRef.current);
      liveDrawRafRef.current = null;
    }
    const canvas = liveCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }, []);

  const drawLiveOverlayNow = useCallback(() => {
    liveDrawRafRef.current = null;
    const canvas = liveCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(effectiveDpr * settledZoom, 0, 0, effectiveDpr * settledZoom, 0, 0);

    if (snappedHeldShapeRef.current) {
      drawShape(ctx, snappedHeldShapeRef.current);
    } else if (activeStrokeRef.current) {
      drawStroke(ctx, activeStrokeRef.current);
    }

    if (activeShapeRef.current) {
      drawShape(ctx, activeShapeRef.current);
    }
    if (lassoPointsRef.current.length > 1) {
      ctx.save();
      ctx.strokeStyle = '#2563EB';
      ctx.fillStyle = 'rgba(37, 99, 235, 0.08)';
      ctx.lineWidth = 1.75;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(lassoPointsRef.current[0].x, lassoPointsRef.current[0].y);
      for (let i = 1; i < lassoPointsRef.current.length; i++) {
        ctx.lineTo(lassoPointsRef.current[i].x, lassoPointsRef.current[i].y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }, [settledZoom, effectiveDpr]);

  const scheduleLiveOverlay = useCallback(() => {
    if (liveDrawRafRef.current === null) {
      liveDrawRafRef.current = requestAnimationFrame(drawLiveOverlayNow);
    }
  }, [drawLiveOverlayNow]);

  const animateLaser = useCallback(() => {
    const now = performance.now();
    laserTrailRef.current = laserTrailRef.current.filter((pt) => now - pt.t < 900);

    const canvas = liveCanvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.setTransform(effectiveDpr * settledZoom, 0, 0, effectiveDpr * settledZoom, 0, 0);

        const pts = laserTrailRef.current;
        for (let i = 1; i < pts.length; i++) {
          const age = (now - pts[i].t) / 900;
          const alpha = Math.max(0, 1 - age);
          ctx.save();
          ctx.strokeStyle = `rgba(239, 68, 68, ${alpha})`;
          ctx.lineWidth = 5 * alpha + 1.5;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
          ctx.lineTo(pts[i].x, pts[i].y);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    if (laserTrailRef.current.length > 0) {
      laserRafRef.current = requestAnimationFrame(animateLaser);
    } else {
      laserRafRef.current = null;
    }
  }, [settledZoom, effectiveDpr]);

  useEffect(() => {
    return () => {
      clearHoldTimer();
      clearNeatTimer();
      if (liveDrawRafRef.current !== null) cancelAnimationFrame(liveDrawRafRef.current);
      if (laserRafRef.current !== null) cancelAnimationFrame(laserRafRef.current);
    };
  }, [clearHoldTimer, clearNeatTimer]);

  const clientToLogical = (
    clientX: number,
    clientY: number,
    rect: DOMRect
  ): { x: number; y: number } => {
    const rawX = rect.width > 0 ? ((clientX - rect.left) / rect.width) * page.width : (clientX - rect.left) / zoom;
    const rawY = rect.height > 0 ? ((clientY - rect.top) / rect.height) * page.height : (clientY - rect.top) / zoom;
    const x = Math.max(0, Math.min(page.width, rawX));
    const y = Math.max(0, Math.min(page.height, rawY));
    return { x, y };
  };

  const eraseAtPoint = (x: number, y: number) => {
    const r = Math.max(6, eraserRadius);
    const hitStrokes = page.strokes.some((s) => hitTestStroke(s, x, y, r));
    const hitShapes = page.shapes.some((sh) => hitTestShape(sh, x, y, r));
    if (!hitStrokes && !hitShapes) return;

    erasedDuringDragRef.current = true;
    onUpdatePage(
      page.id,
      (prev) => ({
        ...prev,
        strokes: prev.strokes.filter((s) => !hitTestStroke(s, x, y, r)),
        shapes: prev.shapes.filter((sh) => !hitTestShape(sh, x, y, r)),
      }),
      false
    );
  };

  const armHoldToShape = useCallback(() => {
    clearHoldTimer();
    if (!holdToShape || !activeStrokeRef.current) return;
    if (activeStrokeRef.current.tool === 'highlighter') return;

    holdTimerRef.current = window.setTimeout(() => {
      const stroke = activeStrokeRef.current;
      if (!stroke) return;
      const detected = detectHeldShape(stroke.points, stroke.color, stroke.width);
      if (detected) {
        snappedHeldShapeRef.current = detected;
        drawLiveOverlayNow();
      }
    }, 750);
  }, [clearHoldTimer, holdToShape, drawLiveOverlayNow]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    onFocusPage(page.id);
    setSelectedImageId(null);

    const rect = e.currentTarget.getBoundingClientRect();
    const { x, y } = clientToLogical(e.clientX, e.clientY, rect);

    if (activeTool === 'pan' || activeTool === 'text') {
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);

    if (activeTool === 'laser') {
      laserTrailRef.current.push({ x, y, t: performance.now() });
      if (laserRafRef.current === null) {
        laserRafRef.current = requestAnimationFrame(animateLaser);
      }
      return;
    }

    if (activeTool === 'eraser') {
      onSetSelection(null);
      isErasingRef.current = true;
      erasedDuringDragRef.current = false;
      eraseAtPoint(x, y);
      return;
    }

    if (activeTool === 'lasso') {
      if (
        selection &&
        selection.pageId === page.id &&
        x >= selection.bounds.x &&
        x <= selection.bounds.x + selection.bounds.width &&
        y >= selection.bounds.y &&
        y <= selection.bounds.y + selection.bounds.height
      ) {
        const snapX = alignObjects ? snapValueToGrid(x, 12) : x;
        const snapY = alignObjects ? snapValueToGrid(y, 12) : y;
        draggingSelectionRef.current = {
          startX: snapX,
          startY: snapY,
          lastX: snapX,
          lastY: snapY,
          moved: false,
        };
        return;
      }
      onSetSelection(null);
      lassoPointsRef.current = [{ x, y }];
      scheduleLiveOverlay();
      return;
    }

    if (activeTool === 'shape') {
      onSetSelection(null);
      const sx = alignObjects ? snapValueToGrid(x, 12) : x;
      const sy = alignObjects ? snapValueToGrid(y, 12) : y;
      activeShapeRef.current = {
        id: createId('shape'),
        kind: activeShapeKind,
        color: penColor,
        width: strokeWidth,
        x1: sx,
        y1: sy,
        x2: sx,
        y2: sy,
      };
      scheduleLiveOverlay();
      return;
    }

    if (activeTool === 'pen' || activeTool === 'fountain' || activeTool === 'highlighter') {
      onSetSelection(null);
      clearNeatTimer();
      snappedHeldShapeRef.current = null;
      const isStylus = e.pointerType === 'pen' && e.pressure > 0;
      const pressure = isStylus ? normalizePoliteStylusPressure(e.pressure) : 0.6;
      lastSampleTimeRef.current = performance.now();

      const pt: StrokePoint = { x, y, pressure };
      activeStrokeRef.current = {
        id: createId('stroke'),
        tool: activeTool,
        color: penColor,
        width: activeTool === 'highlighter' ? highlighterWidth : strokeWidth,
        opacity: activeTool === 'highlighter' ? 0.34 : 1,
        points: [pt],
      };
      scheduleLiveOverlay();
      armHoldToShape();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const { x, y } = clientToLogical(e.clientX, e.clientY, rect);

    if (activeTool === 'laser' && e.buttons > 0) {
      laserTrailRef.current.push({ x, y, t: performance.now() });
      if (laserRafRef.current === null) {
        laserRafRef.current = requestAnimationFrame(animateLaser);
      }
      return;
    }

    if (isErasingRef.current) {
      eraseAtPoint(x, y);
      return;
    }

    if (draggingSelectionRef.current && selection && selection.pageId === page.id) {
      const targetX = alignObjects ? snapValueToGrid(x, 12) : x;
      const targetY = alignObjects ? snapValueToGrid(y, 12) : y;
      const dx = targetX - draggingSelectionRef.current.lastX;
      const dy = targetY - draggingSelectionRef.current.lastY;
      if (Math.abs(dx) > 0.2 || Math.abs(dy) > 0.2) {
        draggingSelectionRef.current.moved = true;
        draggingSelectionRef.current.lastX = targetX;
        draggingSelectionRef.current.lastY = targetY;
        onUpdatePage(
          page.id,
          (prev) => translatePageSelection(prev, selection, dx, dy),
          false
        );
        onSetSelection({
          ...selection,
          bounds: {
            ...selection.bounds,
            x: selection.bounds.x + dx,
            y: selection.bounds.y + dy,
          },
        });
      }
      return;
    }

    if (activeTool === 'lasso' && lassoPointsRef.current.length > 0) {
      const last = lassoPointsRef.current[lassoPointsRef.current.length - 1];
      if (Math.hypot(x - last.x, y - last.y) >= 4) {
        lassoPointsRef.current.push({ x, y });
        scheduleLiveOverlay();
      }
      return;
    }

    if (activeShapeRef.current) {
      const sx2 = alignObjects ? snapValueToGrid(x, 12) : x;
      const sy2 = alignObjects ? snapValueToGrid(y, 12) : y;
      activeShapeRef.current = {
        ...activeShapeRef.current,
        x2: sx2,
        y2: sy2,
      };
      scheduleLiveOverlay();
      return;
    }

    if (activeStrokeRef.current) {
      const nativeEv = e.nativeEvent as PointerEvent;
      const coalesced =
        typeof nativeEv.getCoalescedEvents === 'function' ? nativeEv.getCoalescedEvents() : null;
      const eventsToProcess = coalesced && coalesced.length > 0 ? coalesced : [nativeEv];

      const pts = activeStrokeRef.current.points;
      let added = false;

      const smoothStrength = normalizeSmoothingStrength(smoothingLevel);
      const blend = (smoothStrength / 500) * 0.68;

      for (const sample of eventsToProcess) {
        const ptCoords = clientToLogical(sample.clientX, sample.clientY, rect);
        const last = pts[pts.length - 1];
        const dist = Math.hypot(ptCoords.x - last.x, ptCoords.y - last.y);
        if (dist < 1.0) continue;

        snappedHeldShapeRef.current = null;
        armHoldToShape();

        const now = performance.now();
        const dt = now - lastSampleTimeRef.current;
        lastSampleTimeRef.current = now;

        const isStylus = sample.pointerType === 'pen' && sample.pressure > 0;
        const rawPressure = isStylus
          ? normalizePoliteStylusPressure(sample.pressure)
          : computeVelocityPressure(last, ptCoords, dt);

        const smoothX = last.x * blend + ptCoords.x * (1 - blend);
        const smoothY = last.y * blend + ptCoords.y * (1 - blend);
        const smoothP = last.pressure * 0.65 + rawPressure * 0.35;

        pts.push({ x: smoothX, y: smoothY, pressure: smoothP });
        added = true;
      }

      if (added) {
        scheduleLiveOverlay();
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    clearHoldTimer();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (isErasingRef.current) {
      isErasingRef.current = false;
      if (erasedDuringDragRef.current) {
        onUpdatePage(page.id, (prev) => ({ ...prev }), true);
      }
      erasedDuringDragRef.current = false;
      return;
    }

    if (draggingSelectionRef.current) {
      const moved = draggingSelectionRef.current.moved;
      draggingSelectionRef.current = null;
      if (moved) {
        onUpdatePage(page.id, (prev) => ({ ...prev }), true);
      }
      return;
    }

    if (activeTool === 'lasso' && lassoPointsRef.current.length > 2) {
      const polygon = lassoPointsRef.current;
      lassoPointsRef.current = [];
      clearLiveCanvas();

      const res = selectByLassoPolygon(page, polygon);
      if (
        res.bounds &&
        (res.strokeIds.length > 0 ||
          res.shapeIds.length > 0 ||
          res.textIds.length > 0 ||
          res.imageIds.length > 0)
      ) {
        onSetSelection({
          pageId: page.id,
          strokeIds: res.strokeIds,
          shapeIds: res.shapeIds,
          textIds: res.textIds,
          imageIds: res.imageIds,
          bounds: res.bounds,
        });
      }
      return;
    }
    lassoPointsRef.current = [];

    if (activeShapeRef.current) {
      const shape = activeShapeRef.current;
      activeShapeRef.current = null;
      clearLiveCanvas();
      if (Math.hypot(shape.x2 - shape.x1, shape.y2 - shape.y1) > 4) {
        onUpdatePage(
          page.id,
          (prev) => ({
            ...prev,
            shapes: [...prev.shapes, shape],
          }),
          true
        );
      }
      return;
    }

    if (snappedHeldShapeRef.current) {
      const snapped = snappedHeldShapeRef.current;
      snappedHeldShapeRef.current = null;
      activeStrokeRef.current = null;
      clearLiveCanvas();
      onUpdatePage(
        page.id,
        (prev) => ({
          ...prev,
          shapes: [...prev.shapes, snapped],
        }),
        true
      );
      return;
    }

    if (activeStrokeRef.current) {
      const rawStroke = activeStrokeRef.current;
      activeStrokeRef.current = null;
      clearLiveCanvas();

      // Journal-style Scratch-Out to Erase: scribbling back-and-forth across existing ink/shapes/text
      // erases ONLY the scratched-out area without switching tools.
      if (
        scratchOutToErase &&
        (rawStroke.tool === 'pen' || rawStroke.tool === 'fountain')
      ) {
        const scratchRes = applyScratchOutErase(latestPageRef.current, rawStroke.points);
        if (scratchRes.triggered) {
          const survivingIds = new Set(scratchRes.nextPage.strokes.map((s) => s.id));
          pendingNeatIdsRef.current = pendingNeatIdsRef.current.filter((id) =>
            survivingIds.has(id)
          );
          if (pendingNeatIdsRef.current.length === 0) {
            clearNeatTimer();
          } else if (neatWritingMode !== 'off') {
            scheduleNeatConversion();
          }

          onUpdatePage(
            page.id,
            (prev) => {
              const res = applyScratchOutErase(prev, rawStroke.points);
              return res.triggered ? res.nextPage : prev;
            },
            true
          );
          return;
        }
      }

      const finalStroke: InkStroke = {
        ...rawStroke,
        points: beautifyStrokePoints(rawStroke.points, smoothingLevel),
      };

      onUpdatePage(
        page.id,
        (prev) => ({
          ...prev,
          strokes: [...prev.strokes, finalStroke],
        }),
        true
      );

      if (finalStroke.tool !== 'highlighter' && neatWritingMode !== 'off') {
        pendingNeatIdsRef.current.push(finalStroke.id);
        scheduleNeatConversion();
      }
    }
  };

  const handleBeautifySelection = () => {
    if (!selection || selection.pageId !== page.id || selection.strokeIds.length === 0) return;
    const strokeSet = new Set(selection.strokeIds);
    onUpdatePage(
      page.id,
      (prev) => {
        const selectedStrokes = prev.strokes.filter((s) => strokeSet.has(s.id));
        const beautified = straightenAndBeautifyStrokes(selectedStrokes);
        const byId = new Map(beautified.map((s) => [s.id, s]));
        return {
          ...prev,
          strokes: prev.strokes.map((s) => byId.get(s.id) ?? s),
        };
      },
      true
    );
  };

  const handleConvertSelectionToFont = () => {
    if (!selection || selection.pageId !== page.id || selection.strokeIds.length === 0) return;
    const ids = [...selection.strokeIds];
    onSetSelection(null);
    void onConvertStrokesToFont(page.id, ids);
  };

  const handleDeleteSelection = () => {
    if (!selection || selection.pageId !== page.id) return;
    const strokeSet = new Set(selection.strokeIds);
    const shapeSet = new Set(selection.shapeIds);
    const textSet = new Set(selection.textIds);
    const imageSet = new Set(selection.imageIds);

    onUpdatePage(
      page.id,
      (prev) => ({
        ...prev,
        strokes: prev.strokes.filter((s) => !strokeSet.has(s.id)),
        shapes: prev.shapes.filter((sh) => !shapeSet.has(sh.id)),
        texts: prev.texts.filter((t) => !textSet.has(t.id)),
        images: prev.images.filter((im) => !imageSet.has(im.id)),
      }),
      true
    );
    onSetSelection(null);
  };

  const handleDuplicateSelection = () => {
    if (!selection || selection.pageId !== page.id) return;
    const strokeSet = new Set(selection.strokeIds);
    const shapeSet = new Set(selection.shapeIds);
    const textSet = new Set(selection.textIds);
    const imageSet = new Set(selection.imageIds);
    const offset = 24;

    const newStrokes: InkStroke[] = page.strokes
      .filter((s) => strokeSet.has(s.id))
      .map((s) => ({
        ...s,
        id: createId('stroke'),
        points: s.points.map((pt) => ({ ...pt, x: pt.x + offset, y: pt.y + offset })),
      }));
    const newShapes: ShapeItem[] = page.shapes
      .filter((sh) => shapeSet.has(sh.id))
      .map((sh) => ({
        ...sh,
        id: createId('shape'),
        x1: sh.x1 + offset,
        y1: sh.y1 + offset,
        x2: sh.x2 + offset,
        y2: sh.y2 + offset,
      }));
    const newTexts: TextItem[] = page.texts
      .filter((t) => textSet.has(t.id))
      .map((t) => ({
        ...t,
        id: createId('txt'),
        x: t.x + offset,
        y: t.y + offset,
      }));
    const newImages: ImageItem[] = page.images
      .filter((im) => imageSet.has(im.id))
      .map((im) => ({
        ...im,
        id: createId('img'),
        x: im.x + offset,
        y: im.y + offset,
      }));

    onUpdatePage(
      page.id,
      (prev) => ({
        ...prev,
        strokes: [...prev.strokes, ...newStrokes],
        shapes: [...prev.shapes, ...newShapes],
        texts: [...prev.texts, ...newTexts],
        images: [...prev.images, ...newImages],
      }),
      true
    );
    onSetSelection({
      pageId: page.id,
      strokeIds: newStrokes.map((s) => s.id),
      shapeIds: newShapes.map((sh) => sh.id),
      textIds: newTexts.map((t) => t.id),
      imageIds: newImages.map((im) => im.id),
      bounds: {
        ...selection.bounds,
        x: selection.bounds.x + offset,
        y: selection.bounds.y + offset,
      },
    });
  };

  // Image direct move / proportional resize pointer handlers
  const handleImageBoxPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    img: ImageItem,
    mode: 'move' | 'resize'
  ) => {
    e.stopPropagation();
    e.preventDefault();
    onFocusPage(page.id);
    setSelectedImageId(img.id);
    e.currentTarget.setPointerCapture(e.pointerId);
    imageGestureRef.current = {
      imageId: img.id,
      mode,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: img.x,
      origY: img.y,
      origW: img.width,
      origH: img.height,
      moved: false,
    };
  };

  const handleImageBoxPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = imageGestureRef.current;
    if (!g) return;
    const dx = (e.clientX - g.startClientX) / zoom;
    const dy = (e.clientY - g.startClientY) / zoom;
    if (Math.hypot(dx, dy) > 1.5) g.moved = true;

    onUpdatePage(
      page.id,
      (prev) => ({
        ...prev,
        images: prev.images.map((im) => {
          if (im.id !== g.imageId) return im;
          if (g.mode === 'move') {
            return {
              ...im,
              x: Math.max(0, Math.min(page.width - im.width, Math.round(g.origX + dx))),
              y: Math.max(0, Math.min(page.height - im.height, Math.round(g.origY + dy))),
            };
          }
          const aspect = g.origH / Math.max(1, g.origW);
          const nextW = Math.max(48, Math.min(page.width - g.origX, Math.round(g.origW + dx)));
          const nextH = Math.max(36, Math.round(nextW * aspect));
          return {
            ...im,
            width: nextW,
            height: nextH,
          };
        }),
      }),
      false
    );
  };

  const handleImageBoxPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = imageGestureRef.current;
    if (!g) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    imageGestureRef.current = null;
    if (g.moved) {
      onUpdatePage(page.id, (prev) => ({ ...prev }), true);
    }
  };

  const cursorClass =
    activeTool === 'pan'
      ? 'cursor-grab active:cursor-grabbing'
      : activeTool === 'text'
        ? 'cursor-text'
        : '';

  const customCursor = useMemo(
    () => buildInkCursorCss(activeTool, penColor, strokeWidth, highlighterWidth, settledZoom),
    [activeTool, penColor, strokeWidth, highlighterWidth, settledZoom]
  );

  const pageSelection = selection && selection.pageId === page.id ? selection : null;
  const isZoomScaling = Math.abs(zoom - settledZoom) > 0.001;
  const gpuScale = isZoomScaling ? zoom / settledZoom : 1;
  const canInteractWithImages =
    activeTool === 'pan' ||
    activeTool === 'lasso' ||
    activeTool === 'text' ||
    activeTool === 'image';

  return (
    <div
      ref={containerRef}
      id={`page-container-${page.id}`}
      data-testid={`note-page-${pageNumber}`}
      data-stroke-count={page.strokes.length}
      data-shape-count={page.shapes.length}
      data-text-count={page.texts.length}
      data-image-count={page.images.length}
      onClick={() => {
        onFocusPage(page.id);
        setSelectedImageId(null);
      }}
      className={`relative shrink-0 bg-white shadow-[0_10px_34px_rgba(0,0,0,0.28)] overflow-hidden ${
        isActivePage ? 'ring-1 ring-black/15' : ''
      }`}
      style={{
        width: `${scaledW}px`,
        height: `${scaledH}px`,
        contain: 'layout style paint',
      }}
    >
      <div
        className="relative"
        style={{
          width: `${settledW}px`,
          height: `${settledH}px`,
          transform: isZoomScaling ? `scale(${gpuScale})` : undefined,
          transformOrigin: 'top left',
          willChange: isZoomScaling ? 'transform' : undefined,
        }}
      >
        {/* Layer 1: Paper background or PDF page */}
        <canvas
          ref={bgCanvasRef}
          className="absolute inset-0 w-full h-full pointer-events-none block"
        />

        {/* Layer 2: Committed strokes, shapes, and embedded images */}
        <canvas
          ref={inkCanvasRef}
          className="absolute inset-0 w-full h-full pointer-events-none block"
        />

        {/* Layer 3: Live active stroke / shape / lasso / laser pointer */}
        <canvas
          ref={liveCanvasRef}
          data-testid={`drawing-canvas-${pageNumber}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onClick={(e) => {
            if (activeTool !== 'text') return;
            e.stopPropagation();
            const rect = e.currentTarget.getBoundingClientRect();
            const { x, y } = clientToLogical(e.clientX, e.clientY, rect);
            const newTextId = createId('txt');
            const newItem: TextItem = {
              id: newTextId,
              x,
              y: Math.max(8, y - 14),
              text: '',
              color: penColor,
              fontSize: DEFAULT_TEXT_SIZE,
              fontFamily: handwritingFont,
            };
            onUpdatePage(
              page.id,
              (prev) => ({
                ...prev,
                texts: [...prev.texts, newItem],
              }),
              true
            );
            setEditingTextId(newTextId);
            onSetSelection(null);
          }}
          style={customCursor ? { cursor: customCursor } : undefined}
          className={`absolute inset-0 w-full h-full block ${cursorClass} ${
            activeTool === 'pan' ? 'pointer-events-none' : 'touch-none'
          }`}
        />

        {/* Layer 3.5: Simple Direct Image Manipulation Overlay */}
        {page.images.map((img) => {
          const isSelected = selectedImageId === img.id;
          if (!isSelected && !canInteractWithImages) return null;
          return (
            <div
              key={img.id}
              data-testid={`image-box-${img.id}`}
              onClick={(ev) => {
                ev.stopPropagation();
                setSelectedImageId(img.id);
              }}
              onPointerDown={(ev) => {
                if (!isSelected) return;
                handleImageBoxPointerDown(ev, img, 'move');
              }}
              onPointerMove={handleImageBoxPointerMove}
              onPointerUp={handleImageBoxPointerUp}
              onPointerCancel={handleImageBoxPointerUp}
              style={{
                left: `${img.x * settledZoom}px`,
                top: `${img.y * settledZoom}px`,
                width: `${img.width * settledZoom}px`,
                height: `${img.height * settledZoom}px`,
              }}
              className={`absolute z-15 ${
                isSelected
                  ? 'border-2 border-blue-500 rounded-sm cursor-move bg-blue-500/5'
                  : 'border border-transparent hover:border-blue-400/60 cursor-pointer'
              }`}
            >
              {isSelected && (
                <>
                  {/* Simple top-right action strip: Done & Delete */}
                  <div
                    onPointerDown={(ev) => ev.stopPropagation()}
                    className="absolute -top-9 right-0 flex items-center gap-1 bg-slate-900 text-white px-1.5 py-1 rounded-lg shadow-md"
                  >
                    <button
                      type="button"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        setSelectedImageId(null);
                      }}
                      aria-label="Done editing image"
                      title="Done"
                      className="p-1 hover:bg-white/15 rounded text-emerald-300 transition-colors"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        onUpdatePage(
                          page.id,
                          (prev) => ({
                            ...prev,
                            images: prev.images.filter((im) => im.id !== img.id),
                          }),
                          true
                        );
                        setSelectedImageId(null);
                      }}
                      aria-label="Delete image"
                      title="Delete image"
                      className="p-1 hover:bg-red-500/30 rounded text-red-300 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Single bottom-right proportional resize handle */}
                  <div
                    role="slider"
                    aria-label="Resize image"
                    aria-valuenow={Math.round(img.width)}
                    tabIndex={0}
                    onPointerDown={(ev) => handleImageBoxPointerDown(ev, img, 'resize')}
                    onPointerMove={handleImageBoxPointerMove}
                    onPointerUp={handleImageBoxPointerUp}
                    onPointerCancel={handleImageBoxPointerUp}
                    className="absolute -bottom-2 -right-2 w-4 h-4 rounded-full bg-blue-600 border-2 border-white shadow cursor-nwse-resize touch-none"
                  />
                </>
              )}
            </div>
          );
        })}

        {/* Layer 4: Editable Text Annotations with Handwriting Fonts & Readable Sizing */}
        {page.texts.map((item) => {
          const isEditing = editingTextId === item.id;
          const activeFontId = item.fontFamily ?? handwritingFont;
          const cssFont = getFontCssFamily(activeFontId);
          return (
            <div
              key={item.id}
              data-testid={`text-item-${item.id}`}
              style={{
                left: `${item.x * settledZoom}px`,
                top: `${item.y * settledZoom}px`,
                color: item.color,
                fontSize: `${item.fontSize * settledZoom}px`,
                fontFamily: cssFont,
                lineHeight: 1.35,
              }}
              className="absolute z-10"
              onDoubleClick={(ev) => {
                ev.stopPropagation();
                setEditingTextId(item.id);
              }}
            >
              {isEditing ? (
                <div
                  className="relative"
                  onBlur={(ev) => {
                    const nextTarget = ev.relatedTarget as Node | null;
                    if (nextTarget && ev.currentTarget.contains(nextTarget)) {
                      return;
                    }
                    setEditingTextId(null);
                    if (!item.text.trim()) {
                      onUpdatePage(
                        page.id,
                        (prev) => ({
                          ...prev,
                          texts: prev.texts.filter((t) => t.id !== item.id),
                        }),
                        false
                      );
                    } else {
                      onUpdatePage(page.id, (prev) => ({ ...prev }), true);
                    }
                  }}
                >
                  {/* Clean Mini Text Font & Size Bar */}
                  <div
                    onClick={(ev) => ev.stopPropagation()}
                    className="absolute -top-9 left-0 flex items-center gap-1 bg-slate-900 text-white px-2 py-1 rounded-lg shadow-lg text-[11px] whitespace-nowrap z-30"
                  >
                    <select
                      aria-label="Choose handwriting font"
                      value={activeFontId}
                      onChange={(ev) => {
                        const nextFont = ev.target.value as HandwritingFontId;
                        onUpdatePage(
                          page.id,
                          (prev) => ({
                            ...prev,
                            texts: prev.texts.map((t) =>
                              t.id === item.id ? { ...t, fontFamily: nextFont } : t
                            ),
                          }),
                          false
                        );
                      }}
                      className="bg-white/10 text-white rounded px-1.5 py-0.5 text-[11px] outline-none cursor-pointer"
                    >
                      {HANDWRITING_FONTS.map((f) => (
                        <option key={f.id} value={f.id} className="text-slate-900">
                          {f.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onMouseDown={(ev) => ev.preventDefault()}
                      onClick={() => {
                        const nextSize = clampTextFontSize(item.fontSize - 2);
                        onUpdatePage(
                          page.id,
                          (prev) => ({
                            ...prev,
                            texts: prev.texts.map((t) =>
                              t.id === item.id ? { ...t, fontSize: nextSize } : t
                            ),
                          }),
                          false
                        );
                      }}
                      aria-label="Decrease text size"
                      className="px-1.5 py-0.5 rounded hover:bg-white/15 font-semibold"
                    >
                      A-
                    </button>
                    <span className="font-mono text-[10px] text-slate-300 tabular-nums">
                      {item.fontSize}
                    </span>
                    <button
                      type="button"
                      onMouseDown={(ev) => ev.preventDefault()}
                      onClick={() => {
                        const nextSize = clampTextFontSize(item.fontSize + 2);
                        onUpdatePage(
                          page.id,
                          (prev) => ({
                            ...prev,
                            texts: prev.texts.map((t) =>
                              t.id === item.id ? { ...t, fontSize: nextSize } : t
                            ),
                          }),
                          false
                        );
                      }}
                      aria-label="Increase text size"
                      className="px-1.5 py-0.5 rounded hover:bg-white/15 font-semibold"
                    >
                      A+
                    </button>
                    <button
                      type="button"
                      onMouseDown={(ev) => ev.preventDefault()}
                      onClick={() => {
                        setEditingTextId(null);
                        onUpdatePage(
                          page.id,
                          (prev) => ({
                            ...prev,
                            texts: prev.texts.filter((t) => t.id !== item.id),
                          }),
                          true
                        );
                      }}
                      aria-label="Delete text note"
                      className="p-0.5 rounded hover:bg-red-500/30 text-red-300"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>

                  <textarea
                    autoFocus
                    value={item.text}
                    aria-label="Edit text note"
                    placeholder="Type note..."
                    rows={Math.max(1, item.text.split('\n').length)}
                    onChange={(ev) => {
                      const nextText = ev.target.value;
                      onUpdatePage(
                        page.id,
                        (prev) => ({
                          ...prev,
                          texts: prev.texts.map((t) =>
                            t.id === item.id ? { ...t, text: nextText } : t
                          ),
                        }),
                        false
                      );
                    }}
                    className="min-w-[180px] bg-white/90 text-slate-900 border border-blue-500 rounded px-2 py-0.5 outline-none resize shadow-sm"
                    style={{
                      color: item.color,
                      fontSize: `${item.fontSize * settledZoom}px`,
                      fontFamily: cssFont,
                      lineHeight: 1.35,
                    }}
                  />
                </div>
              ) : (
                <div
                  onClick={(ev) => {
                    if (activeTool === 'text' || activeTool === 'pan') {
                      ev.stopPropagation();
                      setEditingTextId(item.id);
                    } else if (activeTool === 'eraser') {
                      ev.stopPropagation();
                      onUpdatePage(
                        page.id,
                        (prev) => ({
                          ...prev,
                          texts: prev.texts.filter((t) => t.id !== item.id),
                        }),
                        true
                      );
                    }
                  }}
                  className="whitespace-pre-wrap px-1 py-0.5 rounded hover:bg-blue-500/10 select-none cursor-pointer"
                >
                  {item.text}
                </div>
              )}
            </div>
          );
        })}

        {/* Layer 5: Lasso Selection Bounding Box & Actions */}
        {pageSelection && (
          <div
            className="absolute z-20 pointer-events-none border-2 border-dashed border-blue-500 bg-blue-500/5 rounded-sm"
            style={{
              left: `${pageSelection.bounds.x * settledZoom}px`,
              top: `${pageSelection.bounds.y * settledZoom}px`,
              width: `${pageSelection.bounds.width * settledZoom}px`,
              height: `${pageSelection.bounds.height * settledZoom}px`,
            }}
          >
            <div className="absolute -top-9 left-0 flex items-center gap-1 bg-slate-900 text-white px-1.5 py-1 rounded-md shadow-md pointer-events-auto">
              {pageSelection.strokeIds.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={(ev) => {
                      ev.stopPropagation();
                      handleBeautifySelection();
                    }}
                    aria-label="Straighten and beautify selected handwriting"
                    title="Straighten & smooth ink"
                    className="px-1.5 py-0.5 hover:bg-blue-500/30 text-blue-200 rounded text-[11px] font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    <span>Smooth</span>
                  </button>
                  <button
                    type="button"
                    onClick={(ev) => {
                      ev.stopPropagation();
                      handleConvertSelectionToFont();
                    }}
                    aria-label="Convert selected handwriting to neat font"
                    title="Change handwriting into clean GoodNotes font"
                    className="px-1.5 py-0.5 bg-blue-600/80 hover:bg-blue-500 text-white rounded text-[11px] font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                  >
                    <span>Neat Font</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={(ev) => {
                  ev.stopPropagation();
                  handleDuplicateSelection();
                }}
                aria-label="Duplicate selection"
                title="Duplicate selection"
                className="p-1 hover:bg-white/15 rounded transition-colors"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={(ev) => {
                  ev.stopPropagation();
                  handleDeleteSelection();
                }}
                aria-label="Delete selection"
                title="Delete selection"
                className="p-1 hover:bg-red-500/30 text-red-300 rounded transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {pdfError && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/95 text-red-600 text-sm font-medium p-6">
            {pdfError}
          </div>
        )}
      </div>
    </div>
  );
});
