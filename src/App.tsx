import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnnotationToolbar } from './components/AnnotationToolbar';
import { FloatingToolDock } from './components/FloatingToolDock';
import { JournalHomeView } from './components/JournalHomeView';
import { NotePageCanvas } from './components/NotePageCanvas';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PageOptionsMenu } from './components/PageOptionsMenu';
import { PageSidebar } from './components/PageSidebar';
import { SearchPanel } from './components/SearchPanel';
import { SplitPdfPane } from './components/SplitPdfPane';
import { TopTabBar } from './components/TopTabBar';
import {
  DEFAULT_SPLIT_RATIO,
  addPdfToSplitList,
  clampSplitRatio,
  computeSplitRatioFromPointer,
  removePdfFromSplitList,
  type SplitPdfSide,
} from './utils/splitWorkspace';
import {
  resolveDockPlacement,
  type DockEdge,
  type ToolDockPosition,
} from './utils/toolDock';
import type {
  CoverStyle,
  FolderItem,
  HandwritingFontId,
  HistorySnapshot,
  NeatWritingMode,
  NotebookDocument,
  PageData,
  PaperStyle,
  SelectionState,
  ShapeKind,
  ToolType,
  WorkspaceTheme,
} from './types/notes';
import { exportNotebookToPdf, exportPageToPng } from './utils/exportDocument';
import {
  normalizeSmoothingStrength,
  straightenAndBeautifyStrokes,
  type SmoothingLevel,
} from './utils/handwritingBeautifier';
import { DEFAULT_HANDWRITING_FONT } from './utils/handwritingFonts';
import { convertHandwrittenStrokesToTextItem } from './utils/handwritingRecognition';
import { createId, createSamplePdfBytes } from './utils/inkGeometry';
import { clonePageForCopy, rotatePage90 } from './utils/pageOperations';
import { getPdfMetadata } from './utils/pdfEngine';
import {
  createBlankNotebook,
  createBlankPage,
  deleteFolderRecord,
  deleteNotebook,
  ensureSeedWorkspace,
  getPdfBytes,
  JOURNAL_COVER_COLORS,
  saveFolder,
  saveNotebook,
  savePdfBytes,
  saveWorkspacePrefs,
} from './utils/storage';

const MAX_HISTORY = 40;

export default function App() {
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'home' | 'editor'>(() => {
    if (typeof window !== 'undefined' && window.location.search.includes('autostart=1')) {
      return 'editor';
    }
    return 'home';
  });
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [notebooks, setNotebooks] = useState<NotebookDocument[]>([]);
  const [openTabIds, setOpenTabIds] = useState<string[]>([]);
  const [activeTabId, setActiveTabId] = useState<string>('');
  const [theme, setTheme] = useState<WorkspaceTheme>('navy');

  const [activeTool, setActiveTool] = useState<ToolType>('pen');
  const [activeShapeKind, setActiveShapeKind] = useState<ShapeKind>('rectangle');
  const [penColor, setPenColor] = useState<string>('#1E293B');
  const [strokeWidth, setStrokeWidth] = useState<number>(3.5);
  const [highlighterWidth, setHighlighterWidth] = useState<number>(18);
  const [eraserRadius, setEraserRadius] = useState<number>(16);
  const [toolDock, setToolDock] = useState<ToolDockPosition>({
    edge: 'left',
    orientation: 'vertical',
    x: 14,
    y: 68,
  });
  const [smoothingLevel, setSmoothingLevel] = useState<SmoothingLevel>(300);
  const [holdToShape, setHoldToShape] = useState<boolean>(true);
  const [scratchOutToErase, setScratchOutToErase] = useState<boolean>(true);
  const [neatWritingMode, setNeatWritingMode] = useState<NeatWritingMode>('ink');
  const [handwritingFont, setHandwritingFont] = useState<HandwritingFontId>(DEFAULT_HANDWRITING_FONT);
  const [isConvertingHandwriting, setIsConvertingHandwriting] = useState<boolean>(false);
  const [alignObjects, setAlignObjects] = useState<boolean>(false);
  const [scrollDirection, setScrollDirection] = useState<'vertical' | 'horizontal'>('vertical');
  const [copiedPage, setCopiedPage] = useState<PageData | null>(null);
  const [moreMenuOpen, setMoreMenuOpen] = useState<boolean>(false);
  const [zoom, setZoom] = useState<number>(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 860) {
      return Math.max(0.42, Number(((window.innerWidth - 36) / 816).toFixed(2)));
    }
    return 0.92;
  });

  const [sidebarOpen, setSidebarOpen] = useState<boolean>(false);
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [savedNotice, setSavedNotice] = useState<boolean>(false);
  const [importProgress, setImportProgress] = useState<{ current: number; total: number } | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [activePageId, setActivePageId] = useState<string>('');
  const [selection, setSelection] = useState<SelectionState | null>(null);

  const [pdfBytesMap, setPdfBytesMap] = useState<Map<string, Uint8Array>>(new Map());
  const [undoStacks, setUndoStacks] = useState<Record<string, HistorySnapshot[]>>({});
  const [redoStacks, setRedoStacks] = useState<Record<string, HistorySnapshot[]>>({});

  // Split-screen PDF reader + writing state (both panes share full writing & annotation tools)
  const [splitEnabled, setSplitEnabled] = useState<boolean>(false);
  const [splitRatio, setSplitRatio] = useState<number>(DEFAULT_SPLIT_RATIO);
  const [splitPdfSide, setSplitPdfSide] = useState<SplitPdfSide>('left');
  const [splitPdfIds, setSplitPdfIds] = useState<string[]>([]);
  const [activeSplitPdfId, setActiveSplitPdfId] = useState<string>('');
  const [activeSplitPageId, setActiveSplitPageId] = useState<string>('');
  const [focusedPane, setFocusedPane] = useState<'primary' | 'split'>('primary');
  const [splitZoom, setSplitZoom] = useState<number>(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 860) {
      return 0.48;
    }
    return 0.72;
  });
  const [isResizingSplit, setIsResizingSplit] = useState<boolean>(false);

  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const splitPdfInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const deskScrollRef = useRef<HTMLElement | null>(null);
  const splitScrollRef = useRef<HTMLDivElement | null>(null);
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const writingPaneRef = useRef<HTMLDivElement | null>(null);
  const zoomRef = useRef<number>(zoom);
  zoomRef.current = zoom;
  const splitZoomRef = useRef<number>(splitZoom);
  splitZoomRef.current = splitZoom;
  const pendingPrimaryAnchorRef = useRef<{ docX: number; docY: number; ax: number; ay: number } | null>(
    null
  );
  const pendingSplitAnchorRef = useRef<{ docX: number; docY: number; ax: number; ay: number } | null>(
    null
  );

  const applyZoomWithAnchor = useCallback(
    (
      targetPane: 'primary' | 'split',
      nextZoomRaw: number,
      anchorClientX?: number,
      anchorClientY?: number
    ) => {
      const nextZoom = Math.max(0.1, Math.min(10, Number(nextZoomRaw.toFixed(2))));
      const prevZoom = targetPane === 'split' ? splitZoomRef.current : zoomRef.current;
      if (Math.abs(nextZoom - prevZoom) < 0.001) return;

      const scroller = targetPane === 'split' ? splitScrollRef.current : deskScrollRef.current;
      if (scroller) {
        const rect = scroller.getBoundingClientRect();
        const ax = anchorClientX !== undefined ? anchorClientX - rect.left : scroller.clientWidth / 2;
        const ay = anchorClientY !== undefined ? anchorClientY - rect.top : scroller.clientHeight / 2;
        const anchorData = {
          docX: (scroller.scrollLeft + ax) / prevZoom,
          docY: (scroller.scrollTop + ay) / prevZoom,
          ax,
          ay,
        };
        if (targetPane === 'split') {
          pendingSplitAnchorRef.current = anchorData;
        } else {
          pendingPrimaryAnchorRef.current = anchorData;
        }
      }
      if (targetPane === 'split') {
        splitZoomRef.current = nextZoom;
        setSplitZoom(nextZoom);
      } else {
        zoomRef.current = nextZoom;
        setZoom(nextZoom);
      }
    },
    []
  );

  useLayoutEffect(() => {
    const anchor = pendingPrimaryAnchorRef.current;
    if (!anchor) return;
    pendingPrimaryAnchorRef.current = null;
    const desk = deskScrollRef.current;
    if (!desk) return;
    desk.scrollLeft = Math.max(0, anchor.docX * zoom - anchor.ax);
    desk.scrollTop = Math.max(0, anchor.docY * zoom - anchor.ay);
  }, [zoom]);

  useLayoutEffect(() => {
    const anchor = pendingSplitAnchorRef.current;
    if (!anchor) return;
    pendingSplitAnchorRef.current = null;
    const splitEl = splitScrollRef.current;
    if (!splitEl) return;
    splitEl.scrollLeft = Math.max(0, anchor.docX * splitZoom - anchor.ax);
    splitEl.scrollTop = Math.max(0, anchor.docY * splitZoom - anchor.ay);
  }, [splitZoom]);

  // Coalesce Ctrl/Meta + wheel (browser/pinch zoom) at 60fps anchored to pointer position on whichever pane is hovered
  useEffect(() => {
    if (loading || viewMode !== 'editor') return;

    const attachWheelZoom = (el: HTMLElement | null, pane: 'primary' | 'split') => {
      if (!el) return () => {};
      let pendingFactor = 1;
      let lastClientX = 0;
      let lastClientY = 0;
      let wheelRaf: number | null = null;

      const onWheel = (e: WheelEvent) => {
        if (!e.ctrlKey && !e.metaKey) return;
        e.preventDefault();
        setFocusedPane(pane);
        const clampedDelta = Math.max(-120, Math.min(120, e.deltaY));
        pendingFactor *= Math.exp(-clampedDelta * 0.0014);
        lastClientX = e.clientX;
        lastClientY = e.clientY;
        if (wheelRaf === null) {
          wheelRaf = requestAnimationFrame(() => {
            wheelRaf = null;
            const factor = pendingFactor;
            pendingFactor = 1;
            const currentZoom = pane === 'split' ? splitZoomRef.current : zoomRef.current;
            applyZoomWithAnchor(pane, currentZoom * factor, lastClientX, lastClientY);
          });
        }
      };

      el.addEventListener('wheel', onWheel, { passive: false });
      return () => {
        el.removeEventListener('wheel', onWheel);
        if (wheelRaf !== null) cancelAnimationFrame(wheelRaf);
      };
    };

    const detachPrimary = attachWheelZoom(deskScrollRef.current, 'primary');
    const detachSplit = splitEnabled ? attachWheelZoom(splitScrollRef.current, 'split') : () => {};
    return () => {
      detachPrimary();
      detachSplit();
    };
  }, [viewMode, loading, splitEnabled, applyZoomWithAnchor]);

  // Initial workspace load & seeding
  useEffect(() => {
    let mounted = true;
    ensureSeedWorkspace()
      .then(async ({ notebooks: loaded, folders: loadedFolders, prefs }) => {
        if (!mounted) return;
        setNotebooks(loaded);
        setFolders(loadedFolders);
        setOpenTabIds(prefs.openTabIds);
        setActiveTabId(prefs.activeTabId);
        setActiveFolderId(prefs.activeFolderId ?? null);
        if (prefs.toolDock) {
          setToolDock(prefs.toolDock);
        }
        if (prefs.scrollDirection) {
          setScrollDirection(prefs.scrollDirection);
        }
        if (typeof prefs.alignObjects === 'boolean') {
          setAlignObjects(prefs.alignObjects);
        }
        if (typeof prefs.smoothingStrength === 'number') {
          setSmoothingLevel(prefs.smoothingStrength);
        }
        if (prefs.neatWritingMode) {
          setNeatWritingMode(prefs.neatWritingMode);
        }
        if (prefs.handwritingFont) {
          setHandwritingFont(prefs.handwritingFont);
        }
        if (typeof prefs.scratchOutToErase === 'boolean') {
          setScratchOutToErase(prefs.scratchOutToErase);
        }
        if (typeof prefs.splitEnabled === 'boolean') {
          setSplitEnabled(prefs.splitEnabled);
        }
        if (typeof prefs.splitRatio === 'number') {
          setSplitRatio(clampSplitRatio(prefs.splitRatio));
        }
        if (prefs.splitPdfSide) {
          setSplitPdfSide(prefs.splitPdfSide);
        }
        if (Array.isArray(prefs.splitPdfIds)) {
          setSplitPdfIds(prefs.splitPdfIds);
        }
        if (prefs.activeSplitPdfId) {
          setActiveSplitPdfId(prefs.activeSplitPdfId);
        }
        setTheme(prefs.theme);

        const activeDoc = loaded.find((n) => n.id === prefs.activeTabId) ?? loaded[0];
        if (activeDoc && activeDoc.pages[0]) {
          setActivePageId(activeDoc.pages[0].id);
        }

        // Preload PDF bytes for any PDFs referenced by notebooks
        const pdfIds = new Set<string>();
        for (const nb of loaded) {
          if (nb.pdfSourceId) pdfIds.add(nb.pdfSourceId);
          for (const p of nb.pages) {
            if (p.pdfSourceId) pdfIds.add(p.pdfSourceId);
          }
        }
        const entries: Array<[string, Uint8Array]> = [];
        for (const id of pdfIds) {
          const bytes = await getPdfBytes(id);
          if (bytes) entries.push([id, bytes]);
        }
        if (mounted) {
          setPdfBytesMap(new Map(entries));
          setLoading(false);
        }
      })
      .catch((err) => {
        console.error('Workspace initialization failed:', err);
        if (mounted) {
          setErrorBanner('Failed to load local notebook storage.');
          setLoading(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, []);

  // Persist workspace prefs whenever tabs, active folder, tool dock, split layout, or settings change
  useEffect(() => {
    if (loading || !activeTabId) return;
    saveWorkspacePrefs({
      theme,
      openTabIds,
      activeTabId,
      activeFolderId,
      toolDock,
      scrollDirection,
      alignObjects,
      smoothingStrength: normalizeSmoothingStrength(smoothingLevel),
      neatWritingMode,
      handwritingFont,
      scratchOutToErase,
      splitEnabled,
      splitRatio,
      splitPdfSide,
      splitPdfIds,
      activeSplitPdfId,
    });
  }, [
    theme,
    openTabIds,
    activeTabId,
    activeFolderId,
    toolDock,
    scrollDirection,
    alignObjects,
    smoothingLevel,
    neatWritingMode,
    handwritingFont,
    scratchOutToErase,
    splitEnabled,
    splitRatio,
    splitPdfSide,
    splitPdfIds,
    activeSplitPdfId,
    loading,
  ]);

  const notebooksRef = useRef(notebooks);
  notebooksRef.current = notebooks;

  const activeNotebook = useMemo(
    () => notebooks.find((n) => n.id === activeTabId) ?? notebooks[0] ?? null,
    [notebooks, activeTabId]
  );

  const allPdfDocs = useMemo(
    () => notebooks.filter((n) => Boolean(n.pdfSourceId)),
    [notebooks]
  );

  const openSplitPdfDocs = useMemo(
    () =>
      splitPdfIds
        .map((id) => allPdfDocs.find((d) => d.id === id))
        .filter((d): d is NotebookDocument => Boolean(d)),
    [splitPdfIds, allPdfDocs]
  );

  const activeSplitPdfDoc = useMemo(
    () => openSplitPdfDocs.find((d) => d.id === activeSplitPdfId) ?? openSplitPdfDocs[0] ?? null,
    [openSplitPdfDocs, activeSplitPdfId]
  );

  // Keep activePageId valid when switching primary tabs
  useEffect(() => {
    if (!activeNotebook) return;
    const hasPage = activeNotebook.pages.some((p) => p.id === activePageId);
    if (!hasPage && activeNotebook.pages[0]) {
      setActivePageId(activeNotebook.pages[0].id);
    }
    setSelection(null);
  }, [activeNotebook, activePageId]);

  // Keep activeSplitPageId valid when switching split PDF tabs
  useEffect(() => {
    if (!activeSplitPdfDoc) {
      if (activeSplitPageId) setActiveSplitPageId('');
      return;
    }
    const hasPage = activeSplitPdfDoc.pages.some((p) => p.id === activeSplitPageId);
    if (!hasPage && activeSplitPdfDoc.pages[0]) {
      setActiveSplitPageId(activeSplitPdfDoc.pages[0].id);
    }
  }, [activeSplitPdfDoc, activeSplitPageId]);

  // Reset focused pane back to primary when split closes or has no active PDF
  useEffect(() => {
    if ((!splitEnabled || !activeSplitPdfDoc) && focusedPane === 'split') {
      setFocusedPane('primary');
    }
  }, [splitEnabled, activeSplitPdfDoc, focusedPane]);

  const activePage = useMemo(() => {
    if (!activeNotebook) return null;
    return activeNotebook.pages.find((p) => p.id === activePageId) ?? activeNotebook.pages[0] ?? null;
  }, [activeNotebook, activePageId]);

  const isSplitPaneFocused =
    splitEnabled && focusedPane === 'split' && Boolean(activeSplitPdfDoc);
  const focusedDoc =
    isSplitPaneFocused && activeSplitPdfDoc ? activeSplitPdfDoc : activeNotebook;

  const focusedPage = useMemo(() => {
    if (!focusedDoc) return null;
    const targetPageId = isSplitPaneFocused ? activeSplitPageId : activePageId;
    return focusedDoc.pages.find((p) => p.id === targetPageId) ?? focusedDoc.pages[0] ?? null;
  }, [focusedDoc, isSplitPaneFocused, activeSplitPageId, activePageId]);

  const focusedZoom = isSplitPaneFocused ? splitZoom : zoom;

  const activeNotebookRef = useRef(activeNotebook);
  activeNotebookRef.current = activeNotebook;
  const activeSplitPdfDocRef = useRef(activeSplitPdfDoc);
  activeSplitPdfDocRef.current = activeSplitPdfDoc;
  const focusedDocRef = useRef(focusedDoc);
  focusedDocRef.current = focusedDoc;

  const setActivePageIdForPane = useCallback(
    (pageId: string, pane: 'primary' | 'split' = isSplitPaneFocused ? 'split' : 'primary') => {
      if (pane === 'split') {
        setActiveSplitPageId(pageId);
      } else {
        setActivePageId(pageId);
      }
    },
    [isSplitPaneFocused]
  );

  const schedulePersistNotebook = useCallback((doc: NotebookDocument) => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      saveNotebook(doc).catch((err) => console.error('Failed to save notebook:', err));
    }, 350);
  }, []);

  const updateDocumentPage = useCallback(
    (
      docId: string,
      pageId: string,
      updater: (prev: PageData) => PageData,
      recordHistory = true
    ) => {
      const targetDoc = notebooksRef.current.find((nb) => nb.id === docId);
      if (!targetDoc) return;

      if (recordHistory) {
        const snapshot = structuredClone(targetDoc.pages);
        setUndoStacks((prev) => {
          const currentStack = prev[docId] ?? [];
          return {
            ...prev,
            [docId]: [...currentStack.slice(-(MAX_HISTORY - 1)), snapshot],
          };
        });
        setRedoStacks((prev) => ({
          ...prev,
          [docId]: [],
        }));
      }

      setNotebooks((prevList) =>
        prevList.map((nb) => {
          if (nb.id !== docId) return nb;
          const updatedDoc: NotebookDocument = {
            ...nb,
            updatedAt: Date.now(),
            pages: nb.pages.map((p) => (p.id === pageId ? updater(p) : p)),
          };
          schedulePersistNotebook(updatedDoc);
          return updatedDoc;
        })
      );
    },
    [schedulePersistNotebook]
  );

  const handleUpdatePrimaryPage = useCallback(
    (pageId: string, updater: (prev: PageData) => PageData, recordHistory = true) => {
      const currentNb = activeNotebookRef.current;
      if (!currentNb) return;
      updateDocumentPage(currentNb.id, pageId, updater, recordHistory);
    },
    [updateDocumentPage]
  );

  const handleUpdateSplitPage = useCallback(
    (pageId: string, updater: (prev: PageData) => PageData, recordHistory = true) => {
      const currentSplit = activeSplitPdfDocRef.current;
      if (!currentSplit) return;
      updateDocumentPage(currentSplit.id, pageId, updater, recordHistory);
    },
    [updateDocumentPage]
  );

  const handleUpdateFocusedPage = useCallback(
    (pageId: string, updater: (prev: PageData) => PageData, recordHistory = true) => {
      const target = focusedDocRef.current;
      if (!target) return;
      updateDocumentPage(target.id, pageId, updater, recordHistory);
    },
    [updateDocumentPage]
  );

  const handleUndo = useCallback(() => {
    if (!focusedDoc) return;
    const docId = focusedDoc.id;
    const stack = undoStacks[docId] ?? [];
    if (stack.length === 0) return;

    const previousPages = stack[stack.length - 1];
    const currentSnapshot = structuredClone(focusedDoc.pages);

    setUndoStacks((prev) => ({
      ...prev,
      [docId]: stack.slice(0, -1),
    }));
    setRedoStacks((prev) => ({
      ...prev,
      [docId]: [...(prev[docId] ?? []), currentSnapshot],
    }));

    setSelection(null);
    setNotebooks((prevList) =>
      prevList.map((nb) => {
        if (nb.id !== docId) return nb;
        const updatedDoc: NotebookDocument = {
          ...nb,
          updatedAt: Date.now(),
          pages: previousPages,
        };
        schedulePersistNotebook(updatedDoc);
        return updatedDoc;
      })
    );
  }, [focusedDoc, undoStacks, schedulePersistNotebook]);

  const handleRedo = useCallback(() => {
    if (!focusedDoc) return;
    const docId = focusedDoc.id;
    const stack = redoStacks[docId] ?? [];
    if (stack.length === 0) return;

    const nextPages = stack[stack.length - 1];
    const currentSnapshot = structuredClone(focusedDoc.pages);

    setRedoStacks((prev) => ({
      ...prev,
      [docId]: stack.slice(0, -1),
    }));
    setUndoStacks((prev) => ({
      ...prev,
      [docId]: [...(prev[docId] ?? []), currentSnapshot],
    }));

    setSelection(null);
    setNotebooks((prevList) =>
      prevList.map((nb) => {
        if (nb.id !== docId) return nb;
        const updatedDoc: NotebookDocument = {
          ...nb,
          updatedAt: Date.now(),
          pages: nextPages,
        };
        schedulePersistNotebook(updatedDoc);
        return updatedDoc;
      })
    );
  }, [focusedDoc, redoStacks, schedulePersistNotebook]);

  // Global keyboard shortcuts (Undo, Redo, Delete selection)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selection) {
        e.preventDefault();
        const ownerDoc =
          notebooksRef.current.find((nb) => nb.pages.some((p) => p.id === selection.pageId)) ??
          focusedDocRef.current;
        if (!ownerDoc) return;
        const strokeSet = new Set(selection.strokeIds);
        const shapeSet = new Set(selection.shapeIds);
        const textSet = new Set(selection.textIds);
        const imageSet = new Set(selection.imageIds);
        updateDocumentPage(
          ownerDoc.id,
          selection.pageId,
          (prev) => ({
            ...prev,
            strokes: prev.strokes.filter((s) => !strokeSet.has(s.id)),
            shapes: prev.shapes.filter((sh) => !shapeSet.has(sh.id)),
            texts: prev.texts.filter((t) => !textSet.has(t.id)),
            images: prev.images.filter((im) => !imageSet.has(im.id)),
          }),
          true
        );
        setSelection(null);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, selection, updateDocumentPage]);

  const handleSelectTool = useCallback((tool: ToolType) => {
    setActiveTool(tool);
    setPenColor((prevColor) => {
      if (tool === 'highlighter' && prevColor === '#1E293B') return '#FACC15';
      if ((tool === 'pen' || tool === 'fountain') && prevColor === '#FACC15') return '#1E293B';
      return prevColor;
    });
  }, []);

  const handleCreateNotebook = useCallback(
    async (
      customTitle?: string,
      customStyle?: PaperStyle,
      targetFolderId?: string | null,
      coverColor?: string,
      coverStyle?: CoverStyle
    ) => {
      const style = customStyle ?? (theme === 'navy' ? 'cream-grid' : 'dot');
      const count = notebooks.filter((n) => !n.pdfSourceId).length + 1;
      const title = customTitle || `Untitled Notebook ${count}`;
      const folderId = targetFolderId !== undefined ? targetFolderId : activeFolderId;
      const color =
        coverColor ?? JOURNAL_COVER_COLORS[notebooks.length % JOURNAL_COVER_COLORS.length];

      const nb = createBlankNotebook(title, style, folderId, color, coverStyle ?? 'classic-spine');
      await saveNotebook(nb);
      setNotebooks((prev) => [nb, ...prev]);
      setOpenTabIds((prev) => (prev.includes(nb.id) ? prev : [...prev, nb.id]));
      setActiveTabId(nb.id);
      setActivePageId(nb.pages[0].id);
      setViewMode('editor');
    },
    [notebooks, theme, activeFolderId]
  );

  const handleUpdateNotebookCover = useCallback(
    async (notebookId: string, coverStyle: CoverStyle, coverColor: string) => {
      const target = notebooks.find((n) => n.id === notebookId);
      if (!target) return;
      const updated: NotebookDocument = {
        ...target,
        coverStyle,
        coverColor,
        updatedAt: Date.now(),
      };
      await saveNotebook(updated);
      setNotebooks((prev) => prev.map((n) => (n.id === notebookId ? updated : n)));
    },
    [notebooks]
  );

  const handleImportPdfBytes = useCallback(
    async (fileName: string, bytes: Uint8Array, target: 'tab' | 'split' = 'tab') => {
      setErrorBanner(null);
      try {
        const pdfSourceId = createId('pdf');
        const meta = await getPdfMetadata(pdfSourceId, bytes);
        if (meta.numPages === 0) {
          throw new Error('Empty PDF');
        }

        await savePdfBytes(pdfSourceId, bytes);
        setPdfBytesMap((prev) => {
          const next = new Map(prev);
          next.set(pdfSourceId, bytes);
          return next;
        });

        const pages: PageData[] = meta.pageDimensions.map((dim, idx) => ({
          id: createId('page'),
          width: Math.max(400, dim.width),
          height: Math.max(400, dim.height),
          paperStyle: 'blank',
          pdfSourceId,
          pdfPageIndex: idx + 1,
          strokes: [],
          shapes: [],
          texts: [],
          images: [],
        }));

        const nb: NotebookDocument = {
          id: createId('nb'),
          title: fileName,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          defaultPaperStyle: 'blank',
          folderId: activeFolderId,
          coverColor: JOURNAL_COVER_COLORS[4],
          pdfSourceId,
          pdfFileName: fileName,
          pages,
        };

        await saveNotebook(nb);
        setNotebooks((prev) => [nb, ...prev]);

        if (target === 'split') {
          setSplitEnabled(true);
          setSplitPdfIds((prev) => addPdfToSplitList(prev, nb.id));
          setActiveSplitPdfId(nb.id);
          setViewMode('editor');
        } else {
          setOpenTabIds((prev) => [...prev, nb.id]);
          setActiveTabId(nb.id);
          setActivePageId(pages[0].id);
          setViewMode('editor');
        }
      } catch (err) {
        console.error('Failed to open PDF:', err);
        setErrorBanner(`Could not open "${fileName}". Make sure it is a valid, unencrypted PDF file.`);
      }
    },
    [activeFolderId]
  );

  const handlePdfFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'tab' | 'split' = 'tab'
  ) => {
    const inputEl = e.currentTarget;
    const files = Array.from(inputEl.files ?? []);
    if (files.length === 0) return;

    // Read all buffers into memory before clearing inputEl.value
    const loadedFiles = await Promise.all(
      files.map(async (file) => ({
        name: file.name,
        bytes: new Uint8Array(await file.arrayBuffer()),
      }))
    );
    inputEl.value = '';

    setImportProgress({ current: 0, total: loadedFiles.length });
    for (let i = 0; i < loadedFiles.length; i++) {
      setImportProgress({ current: i + 1, total: loadedFiles.length });
      await handleImportPdfBytes(loadedFiles[i].name, loadedFiles[i].bytes, target);
    }
    setImportProgress(null);
  };

  const handleLoadSamplePdf = async (target: 'tab' | 'split' = 'tab') => {
    const bytes = createSamplePdfBytes();
    await handleImportPdfBytes('Sample_Lecture_Notes.pdf', bytes, target);
  };

  const handleDropPdf = async (
    e: React.DragEvent<HTMLDivElement>,
    target: 'tab' | 'split' = 'tab'
  ) => {
    e.preventDefault();
    const pdfFiles = Array.from(e.dataTransfer.files ?? []).filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    if (pdfFiles.length === 0) return;

    setImportProgress({ current: 0, total: pdfFiles.length });
    for (let i = 0; i < pdfFiles.length; i++) {
      setImportProgress({ current: i + 1, total: pdfFiles.length });
      const buffer = await pdfFiles[i].arrayBuffer();
      await handleImportPdfBytes(pdfFiles[i].name, new Uint8Array(buffer), target);
    }
    setImportProgress(null);
  };

  const handleBeautifyPage = useCallback(() => {
    if (!focusedPage || focusedPage.strokes.length === 0) return;
    handleUpdateFocusedPage(
      focusedPage.id,
      (prev) => ({
        ...prev,
        strokes: straightenAndBeautifyStrokes(prev.strokes),
      }),
      true
    );
  }, [focusedPage, handleUpdateFocusedPage]);

  const handleConvertStrokesToFont = useCallback(
    async (pageId: string, strokeIds: string[]) => {
      if (strokeIds.length === 0) return;
      const ownerNb = notebooksRef.current.find((nb) =>
        nb.pages.some((p) => p.id === pageId)
      );
      const targetPage = ownerNb?.pages.find((p) => p.id === pageId);
      if (!ownerNb || !targetPage) return;

      const idSet = new Set(strokeIds);
      const strokesToConvert = targetPage.strokes.filter(
        (s) => idSet.has(s.id) && s.tool !== 'highlighter'
      );
      if (strokesToConvert.length === 0) return;

      setIsConvertingHandwriting(true);
      setErrorBanner(null);
      try {
        const textItem = await convertHandwrittenStrokesToTextItem(
          strokesToConvert,
          handwritingFont
        );
        if (!textItem) {
          return;
        }
        const convertedSet = new Set(strokesToConvert.map((s) => s.id));
        updateDocumentPage(
          ownerNb.id,
          pageId,
          (prev) => ({
            ...prev,
            strokes: prev.strokes.filter((s) => !convertedSet.has(s.id)),
            texts: [...prev.texts, textItem],
          }),
          true
        );
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Handwriting conversion failed.';
        setErrorBanner(message);
      } finally {
        setIsConvertingHandwriting(false);
      }
    },
    [handwritingFont, updateDocumentPage]
  );

  const handleConvertActivePageToFont = useCallback(() => {
    if (!focusedPage) return;
    const inkIds = focusedPage.strokes
      .filter((s) => s.tool !== 'highlighter')
      .map((s) => s.id);
    if (inkIds.length === 0) return;
    void handleConvertStrokesToFont(focusedPage.id, inkIds);
  }, [focusedPage, handleConvertStrokesToFont]);

  const handleClearActivePage = useCallback(() => {
    if (!focusedPage) return;
    if (
      focusedPage.strokes.length === 0 &&
      focusedPage.shapes.length === 0 &&
      focusedPage.texts.length === 0 &&
      focusedPage.images.length === 0
    ) {
      return;
    }
    handleUpdateFocusedPage(
      focusedPage.id,
      (prev) => ({
        ...prev,
        strokes: [],
        shapes: [],
        texts: [],
        images: [],
      }),
      true
    );
  }, [focusedPage, handleUpdateFocusedPage]);

  const handleToggleBookmark = useCallback(() => {
    if (!focusedPage) return;
    handleUpdateFocusedPage(
      focusedPage.id,
      (prev) => ({ ...prev, bookmarked: !prev.bookmarked }),
      true
    );
  }, [focusedPage, handleUpdateFocusedPage]);

  const handleCopyPage = useCallback(() => {
    if (!focusedPage) return;
    setCopiedPage(structuredClone(focusedPage));
  }, [focusedPage]);

  const insertPageSnapshotAfterActive = useCallback(
    (clonedPage: PageData) => {
      if (!focusedDoc || !focusedPage) return;
      const docId = focusedDoc.id;
      const targetPane: 'primary' | 'split' = isSplitPaneFocused ? 'split' : 'primary';
      const insertAt = Math.max(
        1,
        focusedDoc.pages.findIndex((p) => p.id === focusedPage.id) + 1
      );
      setUndoStacks((prev) => ({
        ...prev,
        [docId]: [
          ...(prev[docId] ?? []).slice(-(MAX_HISTORY - 1)),
          structuredClone(focusedDoc.pages),
        ],
      }));
      setRedoStacks((prev) => ({ ...prev, [docId]: [] }));
      setNotebooks((prevList) =>
        prevList.map((nb) => {
          if (nb.id !== docId) return nb;
          const nextPages = [...nb.pages];
          nextPages.splice(insertAt, 0, clonedPage);
          const updated = { ...nb, updatedAt: Date.now(), pages: nextPages };
          schedulePersistNotebook(updated);
          return updated;
        })
      );
      setActivePageIdForPane(clonedPage.id, targetPane);
    },
    [focusedDoc, focusedPage, isSplitPaneFocused, schedulePersistNotebook, setActivePageIdForPane]
  );

  const handlePastePage = useCallback(() => {
    if (!copiedPage) return;
    insertPageSnapshotAfterActive(clonePageForCopy(copiedPage));
  }, [copiedPage, insertPageSnapshotAfterActive]);

  const handleDuplicatePage = useCallback(() => {
    if (!focusedPage) return;
    insertPageSnapshotAfterActive(clonePageForCopy(focusedPage));
  }, [focusedPage, insertPageSnapshotAfterActive]);

  const handleRotatePage = useCallback(
    (dir: 'cw' | 'ccw') => {
      if (!focusedPage) return;
      handleUpdateFocusedPage(focusedPage.id, (prev) => rotatePage90(prev, dir), true);
    },
    [focusedPage, handleUpdateFocusedPage]
  );

  const handleSetOutlineTitle = useCallback(
    (title: string | undefined) => {
      if (!focusedPage) return;
      handleUpdateFocusedPage(focusedPage.id, (prev) => ({ ...prev, outlineTitle: title }), true);
    },
    [focusedPage, handleUpdateFocusedPage]
  );

  const handleDeleteSpecificItems = useCallback(
    (kind: 'strokes' | 'shapes' | 'texts' | 'images') => {
      if (!focusedPage) return;
      handleUpdateFocusedPage(
        focusedPage.id,
        (prev) => ({
          ...prev,
          [kind]: [],
        }),
        true
      );
    },
    [focusedPage, handleUpdateFocusedPage]
  );

  const handleSnapDockEdge = useCallback(
    (edge: DockEdge) => {
      const ws = workspaceRef.current;
      const rect = ws?.getBoundingClientRect();
      const leftInset = sidebarOpen ? 240 : 0;
      const bounds = {
        width: rect?.width ?? 1280,
        height: rect?.height ?? 720,
        leftInset,
      };
      const dockVerticalSize = { width: 48, height: 468 };
      const dockHorizontalSize = { width: 468, height: 48 };
      const targetX =
        edge === 'left'
          ? leftInset + 10
          : edge === 'right'
            ? bounds.width - 10
            : (bounds.width + leftInset) / 2;
      const targetY =
        edge === 'top'
          ? 10
          : edge === 'bottom'
            ? bounds.height - 10
            : bounds.height / 2;
      setToolDock(
        resolveDockPlacement(
          targetX,
          targetY,
          dockVerticalSize,
          dockHorizontalSize,
          bounds,
          toolDock.orientation
        )
      );
    },
    [sidebarOpen, toolDock.orientation]
  );

  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const targetDoc = focusedDocRef.current;
    if (!file || !focusedPage || !targetDoc) return;
    const targetDocId = targetDoc.id;
    const targetPageId = focusedPage.id;
    const targetPageWidth = focusedPage.width;

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onload = () => {
        const maxW = Math.min(360, targetPageWidth * 0.6);
        const scale = img.width > maxW ? maxW / img.width : 1;
        const width = Math.round(img.width * scale);
        const height = Math.round(img.height * scale);

        updateDocumentPage(
          targetDocId,
          targetPageId,
          (prev) => ({
            ...prev,
            images: [
              ...prev.images,
              {
                id: createId('img'),
                x: Math.round((prev.width - width) / 2),
                y: Math.round((prev.height - height) / 3),
                width,
                height,
                dataUrl,
              },
            ],
          }),
          true
        );
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleAddPageAfter = (afterIndex?: number) => {
    if (!focusedDoc) return;
    const docId = focusedDoc.id;
    const targetPane: 'primary' | 'split' = isSplitPaneFocused ? 'split' : 'primary';
    const currentPageId = isSplitPaneFocused ? activeSplitPageId : activePageId;
    const insertAt =
      typeof afterIndex === 'number'
        ? afterIndex + 1
        : Math.max(
            1,
            focusedDoc.pages.findIndex((p) => p.id === currentPageId) + 1
          );

    const newPage = createBlankPage(
      focusedDoc.defaultPaperStyle === 'blank' && focusedDoc.pdfSourceId
        ? theme === 'navy'
          ? 'cream-grid'
          : 'dot'
        : focusedDoc.defaultPaperStyle
    );

    setUndoStacks((prev) => ({
      ...prev,
      [docId]: [...(prev[docId] ?? []).slice(-(MAX_HISTORY - 1)), structuredClone(focusedDoc.pages)],
    }));

    setNotebooks((prevList) =>
      prevList.map((nb) => {
        if (nb.id !== docId) return nb;
        const nextPages = [...nb.pages];
        nextPages.splice(insertAt, 0, newPage);
        const updated = { ...nb, updatedAt: Date.now(), pages: nextPages };
        schedulePersistNotebook(updated);
        return updated;
      })
    );
    setActivePageIdForPane(newPage.id, targetPane);
    setTimeout(() => {
      document.getElementById(`page-container-${newPage.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 50);
  };

  const handleDeletePage = (pageId: string) => {
    if (!focusedDoc || focusedDoc.pages.length <= 1) return;
    const docId = focusedDoc.id;
    const targetPane: 'primary' | 'split' = isSplitPaneFocused ? 'split' : 'primary';
    const currentPageId = isSplitPaneFocused ? activeSplitPageId : activePageId;
    setUndoStacks((prev) => ({
      ...prev,
      [docId]: [...(prev[docId] ?? []).slice(-(MAX_HISTORY - 1)), structuredClone(focusedDoc.pages)],
    }));

    const remaining = focusedDoc.pages.filter((p) => p.id !== pageId);
    setNotebooks((prevList) =>
      prevList.map((nb) => {
        if (nb.id !== docId) return nb;
        const updated = { ...nb, updatedAt: Date.now(), pages: remaining };
        schedulePersistNotebook(updated);
        return updated;
      })
    );
    if (currentPageId === pageId && remaining[0]) {
      setActivePageIdForPane(remaining[0].id, targetPane);
    }
  };

  const handleChangePaperStyle = (style: PaperStyle) => {
    if (!focusedDoc || !focusedPage) return;
    const docId = focusedDoc.id;
    const targetPageId = focusedPage.id;

    setNotebooks((prevList) =>
      prevList.map((nb) => {
        if (nb.id !== docId) return nb;
        const updated: NotebookDocument = {
          ...nb,
          defaultPaperStyle: style,
          updatedAt: Date.now(),
          pages: nb.pages.map((p) =>
            p.id === targetPageId && !p.pdfSourceId ? { ...p, paperStyle: style } : p
          ),
        };
        schedulePersistNotebook(updated);
        return updated;
      })
    );
  };

  const handleCloseTab = (id: string) => {
    if (openTabIds.length <= 1) return;
    const nextTabs = openTabIds.filter((t) => t !== id);
    setOpenTabIds(nextTabs);
    if (activeTabId === id) {
      setActiveTabId(nextTabs[nextTabs.length - 1]);
    }
  };

  const handleRenameNotebook = (id: string, title: string) => {
    setNotebooks((prev) =>
      prev.map((nb) => {
        if (nb.id !== id) return nb;
        const updated = { ...nb, title, updatedAt: Date.now() };
        schedulePersistNotebook(updated);
        return updated;
      })
    );
  };

  const handleDeleteNotebook = async (id: string) => {
    if (notebooks.length <= 1) return;
    await deleteNotebook(id);
    const remaining = notebooks.filter((n) => n.id !== id);
    setNotebooks(remaining);
    const nextTabs = openTabIds.filter((t) => t !== id);
    const ensuredTabs = nextTabs.length > 0 ? nextTabs : [remaining[0].id];
    setOpenTabIds(ensuredTabs);
    if (activeTabId === id) {
      setActiveTabId(ensuredTabs[0]);
    }
  };

  const handleSelectFromLibrary = (id: string) => {
    setOpenTabIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setActiveTabId(id);
    setViewMode('editor');
  };

  const handleCreateFolder = async (name: string, parentId: string | null, color: string) => {
    const newFolder: FolderItem = {
      id: createId('folder'),
      name,
      parentId,
      color,
      createdAt: Date.now(),
    };
    await saveFolder(newFolder);
    setFolders((prev) => [...prev, newFolder]);
  };

  const handleRenameFolder = async (folderId: string, name: string) => {
    const existing = folders.find((f) => f.id === folderId);
    if (!existing) return;
    const updated = { ...existing, name };
    await saveFolder(updated);
    setFolders((prev) => prev.map((f) => (f.id === folderId ? updated : f)));
  };

  const handleDeleteFolder = async (folderId: string) => {
    const target = folders.find((f) => f.id === folderId);
    if (!target) return;
    const fallbackParent = target.parentId ?? null;

    await deleteFolderRecord(folderId);

    // Move direct child folders and notebooks up to fallbackParent so nothing is lost
    const updatedChildFolders: FolderItem[] = [];
    setFolders((prev) =>
      prev
        .filter((f) => f.id !== folderId)
        .map((f) => {
          if (f.parentId === folderId) {
            const moved = { ...f, parentId: fallbackParent };
            updatedChildFolders.push(moved);
            return moved;
          }
          return f;
        })
    );
    for (const cf of updatedChildFolders) {
      await saveFolder(cf);
    }

    const updatedNotebooks: NotebookDocument[] = [];
    setNotebooks((prev) =>
      prev.map((nb) => {
        if (nb.folderId === folderId) {
          const moved = { ...nb, folderId: fallbackParent };
          updatedNotebooks.push(moved);
          return moved;
        }
        return nb;
      })
    );
    for (const nb of updatedNotebooks) {
      await saveNotebook(nb);
    }

    if (activeFolderId === folderId) {
      setActiveFolderId(fallbackParent);
    }
  };

  const handleMoveNotebook = async (notebookId: string, folderId: string | null) => {
    const target = notebooks.find((n) => n.id === notebookId);
    if (!target) return;
    const updated: NotebookDocument = {
      ...target,
      folderId,
      updatedAt: Date.now(),
    };
    await saveNotebook(updated);
    setNotebooks((prev) => prev.map((n) => (n.id === notebookId ? updated : n)));
  };

  const handleSaveNow = async () => {
    if (activeNotebook) await saveNotebook(activeNotebook);
    if (splitEnabled && activeSplitPdfDoc && activeSplitPdfDoc.id !== activeNotebook?.id) {
      await saveNotebook(activeSplitPdfDoc);
    }
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleJumpToPage = (pageId: string) => {
    setActivePageIdForPane(pageId);
    document.getElementById(`page-container-${pageId}`)?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  };

  const handleOpenLibrary = useCallback(() => setViewMode('home'), []);
  const handleOpenPdfPicker = useCallback(() => pdfInputRef.current?.click(), []);
  const handleInsertImageClick = useCallback(() => imageInputRef.current?.click(), []);
  const handleToggleTheme = useCallback(
    () => setTheme((prev) => (prev === 'navy' ? 'light' : 'navy')),
    []
  );
  const handleToggleSidebar = useCallback(() => setSidebarOpen((v) => !v), []);
  const handleToggleSearch = useCallback(() => setSearchOpen((v) => !v), []);
  const handleToggleHoldToShape = useCallback(() => setHoldToShape((v) => !v), []);
  const handleToggleScratchOutToErase = useCallback(() => setScratchOutToErase((v) => !v), []);
  const handleToggleMoreMenu = useCallback(() => setMoreMenuOpen((v) => !v), []);
  const handleZoomChange = useCallback(
    (nextZ: number) => applyZoomWithAnchor(isSplitPaneFocused ? 'split' : 'primary', nextZ),
    [applyZoomWithAnchor, isSplitPaneFocused]
  );
  const handleCreateTabNotebook = useCallback(() => {
    void handleCreateNotebook();
  }, [handleCreateNotebook]);
  const handleExportPdf = useCallback(() => {
    if (!focusedDoc) return;
    exportNotebookToPdf(focusedDoc, pdfBytesMap);
  }, [focusedDoc, pdfBytesMap]);
  const handleExportPng = useCallback(() => {
    if (!focusedDoc || !focusedPage) return;
    const idx = focusedDoc.pages.findIndex((p) => p.id === focusedPage.id);
    exportPageToPng(focusedPage, focusedDoc.title, idx + 1, pdfBytesMap);
  }, [focusedDoc, focusedPage, pdfBytesMap]);

  const handleToggleSplit = useCallback(() => {
    setSplitEnabled((prev) => {
      const next = !prev;
      if (next) {
        const allPdfs = notebooks.filter((n) => Boolean(n.pdfSourceId));
        if (splitPdfIds.length === 0 && allPdfs.length > 0) {
          const preferredPdf =
            activeNotebook?.pdfSourceId
              ? activeNotebook
              : allPdfs.find((p) => openTabIds.includes(p.id)) ?? allPdfs[0];
          if (preferredPdf) {
            setSplitPdfIds([preferredPdf.id]);
            setActiveSplitPdfId(preferredPdf.id);
          }
        }
        // If user is currently viewing a PDF tab, switch writing side to a regular notebook if one exists
        if (activeNotebook?.pdfSourceId) {
          const writingNb =
            notebooks.find((n) => openTabIds.includes(n.id) && !n.pdfSourceId) ??
            notebooks.find((n) => !n.pdfSourceId);
          if (writingNb) {
            setOpenTabIds((tabs) => (tabs.includes(writingNb.id) ? tabs : [...tabs, writingNb.id]));
            setActiveTabId(writingNb.id);
          }
        }
      } else {
        setFocusedPane('primary');
      }
      return next;
    });
  }, [notebooks, splitPdfIds.length, activeNotebook, openTabIds]);

  const handleSelectSplitPdf = useCallback((id: string) => {
    setActiveSplitPdfId(id);
    setFocusedPane('split');
  }, []);

  const handleCloseSplitPdf = useCallback(
    (id: string) => {
      const res = removePdfFromSplitList(splitPdfIds, activeSplitPdfId, id);
      setSplitPdfIds(res.nextIds);
      setActiveSplitPdfId(res.nextActiveId);
    },
    [splitPdfIds, activeSplitPdfId]
  );

  const handleAddExistingSplitPdf = useCallback((id: string) => {
    setSplitPdfIds((prev) => addPdfToSplitList(prev, id));
    setActiveSplitPdfId(id);
    setSplitEnabled(true);
    setFocusedPane('split');
  }, []);

  const handleSplitDividerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    setIsResizingSplit(true);

    const updateFromClientX = (clientX: number) => {
      const container = splitContainerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      setSplitRatio(computeSplitRatioFromPointer(clientX, rect.left, rect.width, splitPdfSide));
    };

    updateFromClientX(e.clientX);

    const onMove = (ev: PointerEvent) => {
      updateFromClientX(ev.clientX);
    };
    const onEnd = () => {
      setIsResizingSplit(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
  };

  const isNavy = theme === 'navy';
  const canUndo = Boolean(focusedDoc && (undoStacks[focusedDoc.id]?.length ?? 0) > 0);
  const canRedo = Boolean(focusedDoc && (redoStacks[focusedDoc.id]?.length ?? 0) > 0);

  if (loading) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-[#1C1D21] text-slate-200 text-sm">
        Loading NoteInk Studio...
      </div>
    );
  }

  return (
    <div
      data-theme={theme}
      data-active-tool={activeTool}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => handleDropPdf(e, 'tab')}
      className={`h-screen w-screen flex flex-col overflow-hidden ${
        isNavy ? 'bg-[#1D1E22]' : 'bg-[#D9DCE2]'
      }`}
    >
      {/* Hidden File Pickers */}
      <input
        ref={pdfInputRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        onChange={(e) => handlePdfFileChange(e, 'tab')}
        className="hidden"
        aria-label="Upload PDF files"
      />
      <input
        ref={splitPdfInputRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        onChange={(e) => handlePdfFileChange(e, 'split')}
        className="hidden"
        aria-label="Upload PDF files to split reader"
      />
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        onChange={handleImageFileChange}
        className="hidden"
        aria-label="Upload image file"
      />

      {/* Top Tabs Strip (GoodNotes / multi-document tabs) or Microsoft Journal Home View */}
      {viewMode === 'home' ? (
        <JournalHomeView
          folders={folders}
          notebooks={notebooks}
          activeFolderId={activeFolderId}
          theme={theme}
          onSelectFolder={setActiveFolderId}
          onOpenNotebook={handleSelectFromLibrary}
          onCreateNotebook={handleCreateNotebook}
          onUpdateNotebookCover={handleUpdateNotebookCover}
          onDeleteNotebook={handleDeleteNotebook}
          onRenameNotebook={handleRenameNotebook}
          onMoveNotebook={handleMoveNotebook}
          onCreateFolder={handleCreateFolder}
          onRenameFolder={handleRenameFolder}
          onDeleteFolder={handleDeleteFolder}
          onOpenPdfPicker={() => pdfInputRef.current?.click()}
          onLoadSamplePdf={() => handleLoadSamplePdf('tab')}
          onToggleTheme={() => setTheme((prev) => (prev === 'navy' ? 'light' : 'navy'))}
        />
      ) : (
        <>
          <TopTabBar
            notebooks={notebooks}
            openTabIds={openTabIds}
            activeTabId={activeTabId}
            theme={theme}
            splitEnabled={splitEnabled}
            splitPdfCount={openSplitPdfDocs.length}
            onSelectTab={setActiveTabId}
            onCloseTab={handleCloseTab}
            onCreateNotebook={handleCreateTabNotebook}
            onOpenLibrary={handleOpenLibrary}
            onOpenPdfPicker={handleOpenPdfPicker}
            onToggleSplit={handleToggleSplit}
            onRenameNotebook={handleRenameNotebook}
            onToggleTheme={handleToggleTheme}
          />

      {/* Annotation Tools Strip (Unified across both Split PDF and Notebook panes) */}
      {focusedDoc && focusedPage && (
        <AnnotationToolbar
          theme={theme}
          activeTool={activeTool}
          activeShapeKind={activeShapeKind}
          smoothingLevel={smoothingLevel}
          holdToShape={holdToShape}
          scratchOutToErase={scratchOutToErase}
          neatWritingMode={neatWritingMode}
          handwritingFont={handwritingFont}
          hasStrokesOnPage={focusedPage.strokes.length > 0}
          isConvertingHandwriting={isConvertingHandwriting}
          paperStyle={focusedPage.paperStyle}
          isPdfPage={Boolean(focusedPage.pdfSourceId)}
          zoom={focusedZoom}
          sidebarOpen={sidebarOpen}
          moreMenuOpen={moreMenuOpen}
          canUndo={canUndo}
          canRedo={canRedo}
          savedNotice={savedNotice}
          onSelectTool={handleSelectTool}
          onSelectShapeKind={setActiveShapeKind}
          onChangeSmoothingLevel={setSmoothingLevel}
          onToggleHoldToShape={handleToggleHoldToShape}
          onToggleScratchOutToErase={handleToggleScratchOutToErase}
          onChangeNeatWritingMode={setNeatWritingMode}
          onChangeHandwritingFont={setHandwritingFont}
          onBeautifyPage={handleBeautifyPage}
          onConvertPageToFont={handleConvertActivePageToFont}
          onChangePaperStyle={handleChangePaperStyle}
          onToggleSidebar={handleToggleSidebar}
          onToggleSearch={handleToggleSearch}
          onSaveNow={handleSaveNow}
          onAddPage={() => handleAddPageAfter()}
          onInsertImage={handleInsertImageClick}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onZoomChange={handleZoomChange}
          onExportPdf={handleExportPdf}
          onExportPng={handleExportPng}
          onToggleMoreMenu={handleToggleMoreMenu}
        />
      )}

      {focusedDoc && focusedPage && (
        <PageOptionsMenu
          open={moreMenuOpen}
          pages={focusedDoc.pages}
          activePage={focusedPage}
          pageNumber={Math.max(1, focusedDoc.pages.findIndex((p) => p.id === focusedPage.id) + 1)}
          hasCopiedPage={Boolean(copiedPage)}
          alignObjects={alignObjects}
          scrollDirection={scrollDirection}
          currentDockEdge={toolDock.edge}
          onClose={() => setMoreMenuOpen(false)}
          onToggleBookmark={handleToggleBookmark}
          onCopyPage={handleCopyPage}
          onPastePage={handlePastePage}
          onDuplicatePage={handleDuplicatePage}
          onRotatePage={handleRotatePage}
          onSetOutlineTitle={handleSetOutlineTitle}
          onJumpToPage={handleJumpToPage}
          onChangePaperStyle={handleChangePaperStyle}
          onDeleteSpecificItems={handleDeleteSpecificItems}
          onClearPage={handleClearActivePage}
          onMovePageToTrash={() => handleDeletePage(focusedPage.id)}
          onToggleAlignObjects={() => setAlignObjects((v) => !v)}
          onChangeScrollDirection={setScrollDirection}
          onSnapDockEdge={handleSnapDockEdge}
        />
      )}

      {importProgress && (
        <div className="px-4 py-1.5 bg-blue-600 text-white text-xs font-medium flex items-center justify-between">
          <span>
            Importing PDF {importProgress.current} of {importProgress.total}...
          </span>
        </div>
      )}

      {errorBanner && (
        <div
          role="alert"
          className="px-4 py-2 bg-red-600 text-white text-xs font-medium flex items-center justify-between"
        >
          <span>{errorBanner}</span>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="underline ml-4 text-white/90 hover:text-white"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Workspace: Optional Thumbnails Sidebar + Unified FloatingToolDock + Split PDF & Writing Desk */}
      <div ref={workspaceRef} className="flex-1 flex min-h-0 relative">
        {sidebarOpen && focusedDoc && focusedPage && (
          <PageSidebar
            pages={focusedDoc.pages}
            activePageId={focusedPage.id}
            theme={theme}
            pdfBytesMap={pdfBytesMap}
            onSelectPage={handleJumpToPage}
            onAddPageAfter={(idx) => handleAddPageAfter(idx)}
            onDeletePage={handleDeletePage}
          />
        )}

        {/* Single Movable Pen & Eraser Palette floating across BOTH Split PDF and Notebook sides */}
        {focusedDoc && focusedPage && (
          <FloatingToolDock
            workspaceRef={workspaceRef}
            sidebarOpen={sidebarOpen}
            position={toolDock}
            activeTool={activeTool}
            activeShapeKind={activeShapeKind}
            penColor={penColor}
            strokeWidth={strokeWidth}
            highlighterWidth={highlighterWidth}
            eraserRadius={eraserRadius}
            hasContentOnPage={
              focusedPage.strokes.length > 0 ||
              focusedPage.shapes.length > 0 ||
              focusedPage.texts.length > 0
            }
            onPositionChange={setToolDock}
            onSelectTool={handleSelectTool}
            onSelectShapeKind={setActiveShapeKind}
            onSelectColor={setPenColor}
            onSelectWidth={setStrokeWidth}
            onSelectHighlighterWidth={setHighlighterWidth}
            onSelectEraserRadius={setEraserRadius}
            onClearPage={handleClearActivePage}
          />
        )}

        {/* Search Popover targeting focused document */}
        {searchOpen && focusedDoc && (
          <SearchPanel
            notebook={focusedDoc}
            pdfBytesMap={pdfBytesMap}
            onJumpToPage={handleJumpToPage}
            onClose={() => setSearchOpen(false)}
          />
        )}

        <div
          ref={splitContainerRef}
          className={`flex-1 flex min-w-0 min-h-0 relative ${
            isResizingSplit ? 'select-none' : ''
          }`}
        >
          {splitEnabled && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onDrop={(e) => {
                e.stopPropagation();
                void handleDropPdf(e, 'split');
              }}
              style={{ width: `${splitRatio * 100}%` }}
              className={`h-full min-w-0 shrink-0 ${
                splitPdfSide === 'left' ? 'order-1' : 'order-3'
              }`}
            >
              <SplitPdfPane
                theme={theme}
                pdfSide={splitPdfSide}
                openPdfDocs={openSplitPdfDocs}
                allPdfDocs={allPdfDocs}
                activePdfId={activeSplitPdfId}
                activeSplitPageId={activeSplitPageId}
                isFocused={isSplitPaneFocused}
                zoom={splitZoom}
                scrollDirection={scrollDirection}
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
                pdfBytesMap={pdfBytesMap}
                selection={selection}
                scrollContainerRef={splitScrollRef}
                onFocusPane={() => setFocusedPane('split')}
                onSelectPdf={handleSelectSplitPdf}
                onClosePdf={handleCloseSplitPdf}
                onAddExistingPdf={handleAddExistingSplitPdf}
                onUploadPdfs={() => splitPdfInputRef.current?.click()}
                onLoadSamplePdf={() => void handleLoadSamplePdf('split')}
                onSwapSide={() => setSplitPdfSide((s) => (s === 'left' ? 'right' : 'left'))}
                onCloseSplit={() => {
                  setSplitEnabled(false);
                  setFocusedPane('primary');
                }}
                onFocusPage={setActiveSplitPageId}
                onUpdatePage={handleUpdateSplitPage}
                onSetSelection={setSelection}
                onConvertStrokesToFont={handleConvertStrokesToFont}
              />
            </div>
          )}

          {splitEnabled && (
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize split screen divider"
              aria-valuenow={Math.round(splitRatio * 100)}
              data-testid="split-resizer"
              onPointerDown={handleSplitDividerPointerDown}
              onDoubleClick={() => setSplitRatio(DEFAULT_SPLIT_RATIO)}
              title="Drag to resize reading vs writing area (double-click to reset 50/50)"
              className={`order-2 w-2.5 shrink-0 cursor-col-resize touch-none flex items-center justify-center transition-colors z-20 ${
                isResizingSplit
                  ? 'bg-blue-500'
                  : isNavy
                    ? 'bg-[#0F1B33] hover:bg-blue-500/70 border-x border-white/10'
                    : 'bg-slate-300 hover:bg-blue-400 border-x border-slate-400/50'
              }`}
            >
              <div
                className={`w-0.5 h-10 rounded-full ${
                  isResizingSplit ? 'bg-white' : 'bg-white/60'
                }`}
              />
            </div>
          )}

          {/* Primary Writing Pane */}
          <div
            ref={writingPaneRef}
            data-testid="writing-pane"
            data-focused={!isSplitPaneFocused ? 'true' : 'false'}
            onPointerDownCapture={() => setFocusedPane('primary')}
            className={`relative flex-1 min-w-0 h-full flex overflow-hidden border-t-2 transition-colors ${
              splitEnabled && !isSplitPaneFocused ? 'border-blue-400' : 'border-transparent'
            } ${splitEnabled && splitPdfSide === 'right' ? 'order-1' : 'order-3'}`}
          >
            <main ref={deskScrollRef} className="flex-1 relative overflow-auto workspace-scroll">
              {/* Document Pages Stack (supports Vertical or Horizontal scrolling direction) */}
              <div
                data-testid="pages-scroll-container"
                data-scroll-direction={scrollDirection}
                className={`min-h-full py-6 px-6 flex gap-6 ${
                  scrollDirection === 'horizontal'
                    ? 'flex-row items-start w-max min-w-full'
                    : 'flex-col items-center'
                }`}
              >
                {activeNotebook?.pages.map((page, idx) => (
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
                    isActivePage={page.id === activePage?.id}
                    onFocusPage={(pid) => {
                      setFocusedPane('primary');
                      setActivePageId(pid);
                    }}
                    onUpdatePage={handleUpdatePrimaryPage}
                    onSetSelection={setSelection}
                    onConvertStrokesToFont={handleConvertStrokesToFont}
                  />
                ))}

                {/* Quick Add Page Button Below Last Sheet */}
                {activeNotebook && (
                  <button
                    type="button"
                    onClick={() => {
                      setFocusedPane('primary');
                      const docId = activeNotebook.id;
                      const insertAt = activeNotebook.pages.length;
                      const newPage = createBlankPage(
                        activeNotebook.defaultPaperStyle === 'blank' && activeNotebook.pdfSourceId
                          ? theme === 'navy'
                            ? 'cream-grid'
                            : 'dot'
                          : activeNotebook.defaultPaperStyle
                      );
                      setUndoStacks((prev) => ({
                        ...prev,
                        [docId]: [
                          ...(prev[docId] ?? []).slice(-(MAX_HISTORY - 1)),
                          structuredClone(activeNotebook.pages),
                        ],
                      }));
                      setNotebooks((prevList) =>
                        prevList.map((nb) => {
                          if (nb.id !== docId) return nb;
                          const nextPages = [...nb.pages];
                          nextPages.splice(insertAt, 0, newPage);
                          const updated = { ...nb, updatedAt: Date.now(), pages: nextPages };
                          schedulePersistNotebook(updated);
                          return updated;
                        })
                      );
                      setActivePageId(newPage.id);
                    }}
                    className={`mb-8 px-4 py-2 rounded-lg text-xs font-medium border shrink-0 transition-colors ${
                      isNavy
                        ? 'bg-white/5 hover:bg-white/10 text-slate-300 border-white/15'
                        : 'bg-white/80 hover:bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    + Add Note Page
                  </button>
                )}
              </div>
            </main>
          </div>
        </div>
      </div>
        </>
      )}
      <OfflineIndicator />
    </div>
  );
}
