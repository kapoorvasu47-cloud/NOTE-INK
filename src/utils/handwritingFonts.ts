import type { BoundingBox, HandwritingFontId } from '../types/notes';

export interface HandwritingFontOption {
  id: HandwritingFontId;
  label: string;
  description: string;
  cssFamily: string;
  sizeScale: number;
}

export const HANDWRITING_FONTS: HandwritingFontOption[] = [
  {
    id: 'kalam',
    label: 'Neat Pen',
    description: 'Clean everyday study handwriting',
    cssFamily: '"Kalam", "Caveat", cursive',
    sizeScale: 1.0,
  },
  {
    id: 'caveat',
    label: 'Flow Script',
    description: 'Smooth GoodNotes-style cursive print',
    cssFamily: '"Caveat", "Kalam", cursive',
    sizeScale: 1.15,
  },
  {
    id: 'patrick',
    label: 'Crisp Print',
    description: 'Upright, extra-legible marker print',
    cssFamily: '"Patrick Hand", "Kalam", cursive',
    sizeScale: 1.0,
  },
  {
    id: 'architects',
    label: 'Studio Draft',
    description: 'Tidy architectural notebook print',
    cssFamily: '"Architects Daughter", "Patrick Hand", cursive',
    sizeScale: 0.96,
  },
  {
    id: 'sans',
    label: 'Clean Sans',
    description: 'Crisp modern typed text',
    cssFamily: '"Plus Jakarta Sans", -apple-system, sans-serif',
    sizeScale: 0.92,
  },
];

export const DEFAULT_HANDWRITING_FONT: HandwritingFontId = 'kalam';
export const DEFAULT_TEXT_SIZE = 24;
export const MIN_READABLE_FONT_SIZE = 22;
export const MAX_TEXT_SIZE = 64;
export const MIN_TEXT_SIZE = 14;

export function getHandwritingFontOption(fontId?: HandwritingFontId): HandwritingFontOption {
  return (
    HANDWRITING_FONTS.find((f) => f.id === fontId) ?? HANDWRITING_FONTS[0]
  );
}

export function getFontCssFamily(fontId?: HandwritingFontId): string {
  return getHandwritingFontOption(fontId).cssFamily;
}

export function clampTextFontSize(size: number): number {
  if (!Number.isFinite(size)) return DEFAULT_TEXT_SIZE;
  return Math.max(MIN_TEXT_SIZE, Math.min(MAX_TEXT_SIZE, Math.round(size)));
}

/**
 * Computes comfortable, legible placement and font size when converting handwritten
 * strokes into a good handwriting font. Enforces a minimum readable size so small
 * tablet writing never turns into tiny hard-to-read text.
 */
export function computeNeatTextPlacement(
  bounds: BoundingBox,
  lineCount: number,
  fontId: HandwritingFontId = DEFAULT_HANDWRITING_FONT
): { x: number; y: number; fontSize: number } {
  const safeLines = Math.max(1, lineCount);
  const rawLineHeight = bounds.height / safeLines;
  const option = getHandwritingFontOption(fontId);

  // Use bounding height proportional to writing size, boosted to stay clearly readable
  const estimated = rawLineHeight * 0.82 * option.sizeScale;
  const fontSize = Math.max(
    MIN_READABLE_FONT_SIZE,
    Math.min(54, Math.round(estimated))
  );

  return {
    x: Math.max(12, Math.round(bounds.x)),
    y: Math.max(12, Math.round(bounds.y - 2)),
    fontSize,
  };
}
