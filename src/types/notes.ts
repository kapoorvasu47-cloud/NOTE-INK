export type ToolType =
  | 'lasso'
  | 'pen'
  | 'fountain'
  | 'highlighter'
  | 'eraser'
  | 'shape'
  | 'text'
  | 'image'
  | 'laser'
  | 'pan';

export type ShapeKind =
  | 'rectangle'
  | 'rounded-rect'
  | 'ellipse'
  | 'triangle'
  | 'right-triangle'
  | 'diamond'
  | 'pentagon'
  | 'hexagon'
  | 'star'
  | 'heart'
  | 'callout'
  | 'line'
  | 'dashed-line'
  | 'arrow'
  | 'double-arrow'
  | 'axes';

export type HandwritingFontId = 'kalam' | 'caveat' | 'patrick' | 'architects' | 'sans';

export type NeatWritingMode = 'off' | 'ink' | 'font';

export type PaperStyle =
  | 'dot'
  | 'cream-grid'
  | 'white-grid'
  | 'ruled'
  | 'blank'
  | 'cornell'
  | 'weekly-planner'
  | 'daily-journal'
  | 'isometric'
  | 'music-staff'
  | 'checklist';

export type CoverStyle =
  | 'classic-spine'
  | 'linen-band'
  | 'leather-framed'
  | 'academic-grid'
  | 'minimal-editorial'
  | 'botanical-duo'
  | 'midnight-foil'
  | 'kraft-field';

export type WorkspaceTheme = 'navy' | 'light';

export interface StrokePoint {
  x: number;
  y: number;
  pressure: number;
}

export interface InkStroke {
  id: string;
  tool: 'pen' | 'fountain' | 'highlighter';
  color: string;
  width: number;
  opacity: number;
  points: StrokePoint[];
}

export interface ShapeItem {
  id: string;
  kind: ShapeKind;
  color: string;
  width: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface TextItem {
  id: string;
  x: number;
  y: number;
  text: string;
  color: string;
  fontSize: number;
  fontFamily?: HandwritingFontId;
}

export interface ImageItem {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  dataUrl: string;
}

export interface PageData {
  id: string;
  width: number;
  height: number;
  paperStyle: PaperStyle;
  pdfSourceId?: string;
  pdfPageIndex?: number; // 1-based page index in PDF
  bookmarked?: boolean;
  outlineTitle?: string;
  strokes: InkStroke[];
  shapes: ShapeItem[];
  texts: TextItem[];
  images: ImageItem[];
}

export interface FolderItem {
  id: string;
  name: string;
  parentId: string | null;
  color: string;
  createdAt: number;
}

export interface NotebookDocument {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  defaultPaperStyle: PaperStyle;
  folderId: string | null;
  coverColor?: string;
  coverStyle?: CoverStyle;
  pdfSourceId?: string;
  pdfFileName?: string;
  pages: PageData[];
}

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SelectionState {
  pageId: string;
  strokeIds: string[];
  shapeIds: string[];
  textIds: string[];
  imageIds: string[];
  bounds: BoundingBox;
}

export interface SearchMatch {
  pageId: string;
  pageNumber: number;
  source: 'pdf' | 'note';
  snippet: string;
}

export type HistorySnapshot = PageData[];
