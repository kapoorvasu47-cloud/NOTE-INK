import type {
  CoverStyle,
  FolderItem,
  HandwritingFontId,
  NeatWritingMode,
  NotebookDocument,
  PageData,
  PaperStyle,
  WorkspaceTheme,
} from '../types/notes';
import { createId, createSamplePdfBytes } from './inkGeometry';

const DB_NAME = 'noteink_studio_db';
const DB_VERSION = 2;
const STORE_NOTEBOOKS = 'notebooks';
const STORE_PDFS = 'pdfs';
const STORE_FOLDERS = 'folders';

const WORKSPACE_PREFS_KEY = 'noteink_workspace_prefs_v1';

import type { ToolDockPosition } from './toolDock';
import type { SplitPdfSide } from './splitWorkspace';

export interface WorkspacePrefs {
  theme: WorkspaceTheme;
  openTabIds: string[];
  activeTabId: string;
  activeFolderId?: string | null;
  toolDock?: ToolDockPosition;
  scrollDirection?: 'vertical' | 'horizontal';
  alignObjects?: boolean;
  smoothingStrength?: number;
  neatWritingMode?: NeatWritingMode;
  handwritingFont?: HandwritingFontId;
  scratchOutToErase?: boolean;
  splitEnabled?: boolean;
  splitRatio?: number;
  splitPdfSide?: SplitPdfSide;
  splitPdfIds?: string[];
  activeSplitPdfId?: string;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NOTEBOOKS)) {
        db.createObjectStore(STORE_NOTEBOOKS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_PDFS)) {
        db.createObjectStore(STORE_PDFS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_FOLDERS)) {
        db.createObjectStore(STORE_FOLDERS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function listNotebooks(): Promise<NotebookDocument[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NOTEBOOKS, 'readonly');
    const store = tx.objectStore(STORE_NOTEBOOKS);
    const req = store.getAll();
    req.onsuccess = () => {
      const items = ((req.result as NotebookDocument[]) || []).map((n) => ({
        ...n,
        folderId: n.folderId ?? null,
      }));
      items.sort((a, b) => b.updatedAt - a.updatedAt);
      resolve(items);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveNotebook(doc: NotebookDocument): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NOTEBOOKS, 'readwrite');
    const store = tx.objectStore(STORE_NOTEBOOKS);
    store.put(doc);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteNotebook(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NOTEBOOKS, 'readwrite');
    const store = tx.objectStore(STORE_NOTEBOOKS);
    store.delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listFolders(): Promise<FolderItem[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_FOLDERS, 'readonly');
    const store = tx.objectStore(STORE_FOLDERS);
    const req = store.getAll();
    req.onsuccess = () => {
      const items = (req.result as FolderItem[]) || [];
      items.sort((a, b) => a.createdAt - b.createdAt);
      resolve(items);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveFolder(folder: FolderItem): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_FOLDERS, 'readwrite');
    const store = tx.objectStore(STORE_FOLDERS);
    store.put(folder);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteFolderRecord(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_FOLDERS, 'readwrite');
    const store = tx.objectStore(STORE_FOLDERS);
    store.delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function savePdfBytes(id: string, bytes: Uint8Array): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PDFS, 'readwrite');
    const store = tx.objectStore(STORE_PDFS);
    store.put({ id, bytes });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getPdfBytes(id: string): Promise<Uint8Array | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PDFS, 'readonly');
    const store = tx.objectStore(STORE_PDFS);
    const req = store.get(id);
    req.onsuccess = () => {
      const record = req.result as { id: string; bytes: Uint8Array | ArrayBuffer } | undefined;
      if (!record) {
        resolve(null);
        return;
      }
      if (record.bytes instanceof Uint8Array) {
        resolve(record.bytes);
      } else {
        resolve(new Uint8Array(record.bytes));
      }
    };
    req.onerror = () => reject(req.error);
  });
}

export function loadWorkspacePrefs(): WorkspacePrefs | null {
  try {
    const raw = localStorage.getItem(WORKSPACE_PREFS_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as WorkspacePrefs;
  } catch {
    return null;
  }
}

export function saveWorkspacePrefs(prefs: WorkspacePrefs): void {
  try {
    localStorage.setItem(WORKSPACE_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors for prefs
  }
}

export function createBlankPage(paperStyle: PaperStyle = 'cream-grid'): PageData {
  return {
    id: createId('page'),
    width: 816,
    height: 1056,
    paperStyle,
    strokes: [],
    shapes: [],
    texts: [],
    images: [],
  };
}

export const JOURNAL_COVER_COLORS = [
  '#1D396C', // Classic Navy
  '#2F5E4E', // Forest Green
  '#7C2D12', // Terracotta Leather
  '#4C1D95', // Deep Plum
  '#334155', // Slate Charcoal
  '#B45309', // Warm Ochre
];

export function createBlankNotebook(
  title = 'Untitled Notebook',
  paperStyle: PaperStyle = 'cream-grid',
  folderId: string | null = null,
  coverColor = JOURNAL_COVER_COLORS[0],
  coverStyle: CoverStyle = 'classic-spine'
): NotebookDocument {
  const now = Date.now();
  return {
    id: createId('nb'),
    title,
    createdAt: now,
    updatedAt: now,
    defaultPaperStyle: paperStyle,
    folderId,
    coverColor,
    coverStyle,
    pages: [createBlankPage(paperStyle)],
  };
}

export async function ensureSeedWorkspace(): Promise<{
  notebooks: NotebookDocument[];
  folders: FolderItem[];
  prefs: WorkspacePrefs;
}> {
  const [existingNotebooks, existingFolders] = await Promise.all([
    listNotebooks(),
    listFolders(),
  ]);
  const savedPrefs = loadWorkspacePrefs();

  if (existingNotebooks.length > 0) {
    let folders = existingFolders;
    // Upgrade path for users who already had notebooks from v1 without folders
    if (folders.length === 0) {
      const fAcad: FolderItem = {
        id: 'folder_academics',
        name: 'Academics',
        parentId: null,
        color: '#2563EB',
        createdAt: Date.now() - 3000,
      };
      const fMath: FolderItem = {
        id: 'folder_math',
        name: 'Mathematics',
        parentId: fAcad.id,
        color: '#0284C7',
        createdAt: Date.now() - 2000,
      };
      const fQuick: FolderItem = {
        id: 'folder_quick',
        name: 'Quick Notes',
        parentId: null,
        color: '#16A34A',
        createdAt: Date.now() - 1000,
      };
      folders = [fAcad, fMath, fQuick];
      await Promise.all(folders.map((f) => saveFolder(f)));
    }

    const existingIds = new Set(existingNotebooks.map((n) => n.id));
    const validOpenTabs = (savedPrefs?.openTabIds ?? []).filter((id) => existingIds.has(id));
    const openTabIds = validOpenTabs.length > 0 ? validOpenTabs : [existingNotebooks[0].id];
    const activeTabId =
      savedPrefs?.activeTabId && existingIds.has(savedPrefs.activeTabId)
        ? savedPrefs.activeTabId
        : openTabIds[0];

    return {
      notebooks: existingNotebooks,
      folders,
      prefs: {
        theme: savedPrefs?.theme ?? 'navy',
        openTabIds,
        activeTabId,
        activeFolderId: savedPrefs?.activeFolderId ?? null,
        toolDock: savedPrefs?.toolDock,
        scrollDirection: savedPrefs?.scrollDirection ?? 'vertical',
        alignObjects: savedPrefs?.alignObjects ?? false,
        smoothingStrength:
          typeof savedPrefs?.smoothingStrength === 'number' ? savedPrefs.smoothingStrength : 300,
        neatWritingMode: savedPrefs?.neatWritingMode ?? 'ink',
        handwritingFont: savedPrefs?.handwritingFont ?? 'kalam',
        scratchOutToErase: savedPrefs?.scratchOutToErase ?? true,
        splitEnabled: savedPrefs?.splitEnabled ?? false,
        splitRatio: typeof savedPrefs?.splitRatio === 'number' ? savedPrefs.splitRatio : 0.5,
        splitPdfSide: savedPrefs?.splitPdfSide ?? 'left',
        splitPdfIds: (savedPrefs?.splitPdfIds ?? []).filter((id) => existingIds.has(id)),
        activeSplitPdfId:
          savedPrefs?.activeSplitPdfId && existingIds.has(savedPrefs.activeSplitPdfId)
            ? savedPrefs.activeSplitPdfId
            : '',
      },
    };
  }

  // Fresh launch: seed clean Microsoft Journal-style folder hierarchy + sample journal & PDF
  const fAcad: FolderItem = {
    id: 'folder_academics',
    name: 'Academics',
    parentId: null,
    color: '#2563EB',
    createdAt: Date.now() - 3000,
  };
  const fMath: FolderItem = {
    id: 'folder_math',
    name: 'Mathematics',
    parentId: fAcad.id,
    color: '#0284C7',
    createdAt: Date.now() - 2000,
  };
  const fQuick: FolderItem = {
    id: 'folder_quick',
    name: 'Quick Notes',
    parentId: null,
    color: '#16A34A',
    createdAt: Date.now() - 1000,
  };
  const seedFolders = [fAcad, fMath, fQuick];

  const defaultNotebook = createBlankNotebook(
    'Untitled Notebook',
    'cream-grid',
    fQuick.id,
    JOURNAL_COVER_COLORS[0]
  );

  const samplePdfId = createId('pdf');
  const samplePdfBytes = createSamplePdfBytes();
  await savePdfBytes(samplePdfId, samplePdfBytes);

  const samplePdfNotebook: NotebookDocument = {
    id: createId('nb'),
    title: 'Linear Algebra Study Guide.pdf',
    createdAt: Date.now() - 1000,
    updatedAt: Date.now() - 1000,
    defaultPaperStyle: 'blank',
    folderId: fMath.id,
    coverColor: JOURNAL_COVER_COLORS[4],
    pdfSourceId: samplePdfId,
    pdfFileName: 'Linear_Algebra_Study_Guide.pdf',
    pages: [
      {
        id: createId('page'),
        width: 816,
        height: 1056,
        paperStyle: 'blank',
        pdfSourceId: samplePdfId,
        pdfPageIndex: 1,
        strokes: [],
        shapes: [],
        texts: [],
        images: [],
      },
      {
        id: createId('page'),
        width: 816,
        height: 1056,
        paperStyle: 'blank',
        pdfSourceId: samplePdfId,
        pdfPageIndex: 2,
        strokes: [],
        shapes: [],
        texts: [],
        images: [],
      },
    ],
  };

  await Promise.all([
    ...seedFolders.map((f) => saveFolder(f)),
    saveNotebook(defaultNotebook),
    saveNotebook(samplePdfNotebook),
  ]);

  const prefs: WorkspacePrefs = {
    theme: 'navy',
    openTabIds: [defaultNotebook.id, samplePdfNotebook.id],
    activeTabId: defaultNotebook.id,
    activeFolderId: null,
    scrollDirection: 'vertical',
    alignObjects: false,
    smoothingStrength: 300,
    neatWritingMode: 'ink',
    handwritingFont: 'kalam',
    scratchOutToErase: true,
  };
  saveWorkspacePrefs(prefs);

  return {
    notebooks: [defaultNotebook, samplePdfNotebook],
    folders: seedFolders,
    prefs,
  };
}
