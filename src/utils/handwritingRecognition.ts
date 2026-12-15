import type { InkStroke, TextItem } from '../types/notes';
import type { HandwritingFontId } from '../types/notes';
import { drawStroke } from './exportDocument';
import { renderStrokesToPngDataUrl } from './handwritingBeautifier';
import { computeNeatTextPlacement } from './handwritingFonts';
import { createId } from './inkGeometry';

export async function convertHandwrittenStrokesToTextItem(
  strokes: InkStroke[],
  handwritingFont: HandwritingFontId
): Promise<TextItem | null> {
  const rendered = renderStrokesToPngDataUrl(strokes, drawStroke);
  if (!rendered) return null;

  const response = await fetch('/api/handwriting/recognize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      imageBase64: rendered.dataUrl,
      mimeType: 'image/png',
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    text?: string;
    error?: string;
  };

  if (!response.ok) {
    throw new Error(payload.error || 'Could not convert handwriting to font.');
  }

  const cleanText = (payload.text ?? '').trim();
  if (!cleanText) {
    return null;
  }

  const lineCount = cleanText.split('\n').length;
  const placement = computeNeatTextPlacement(rendered.bounds, lineCount, handwritingFont);
  const primaryColor = strokes[0]?.color ?? '#1E293B';

  return {
    id: createId('txt'),
    x: placement.x,
    y: placement.y,
    text: cleanText,
    color: primaryColor,
    fontSize: placement.fontSize,
    fontFamily: handwritingFont,
  };
}
