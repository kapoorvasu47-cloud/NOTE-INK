export type SplitPdfSide = 'left' | 'right';

export const MIN_SPLIT_RATIO = 0.22;
export const MAX_SPLIT_RATIO = 0.78;
export const DEFAULT_SPLIT_RATIO = 0.5;

export function clampSplitRatio(ratio: number): number {
  if (!Number.isFinite(ratio)) return DEFAULT_SPLIT_RATIO;
  return Math.max(MIN_SPLIT_RATIO, Math.min(MAX_SPLIT_RATIO, Number(ratio.toFixed(3))));
}

/**
 * Computes the PDF pane fraction (0.22..0.78) from a horizontal pointer coordinate
 * inside the split container, respecting whether the PDF pane is on the left or right.
 */
export function computeSplitRatioFromPointer(
  clientX: number,
  containerLeft: number,
  containerWidth: number,
  pdfSide: SplitPdfSide
): number {
  if (containerWidth <= 0) return DEFAULT_SPLIT_RATIO;
  const rawLeftFraction = (clientX - containerLeft) / containerWidth;
  const pdfFraction = pdfSide === 'left' ? rawLeftFraction : 1 - rawLeftFraction;
  return clampSplitRatio(pdfFraction);
}

export function addPdfToSplitList(
  currentIds: string[],
  pdfNotebookId: string
): string[] {
  if (!pdfNotebookId) return currentIds;
  if (currentIds.includes(pdfNotebookId)) return currentIds;
  return [...currentIds, pdfNotebookId];
}

export function removePdfFromSplitList(
  currentIds: string[],
  activePdfId: string,
  removeId: string
): { nextIds: string[]; nextActiveId: string } {
  const nextIds = currentIds.filter((id) => id !== removeId);
  if (nextIds.length === 0) {
    return { nextIds: [], nextActiveId: '' };
  }
  if (activePdfId !== removeId && nextIds.includes(activePdfId)) {
    return { nextIds, nextActiveId: activePdfId };
  }
  const removedIndex = currentIds.indexOf(removeId);
  const fallbackIndex = Math.max(0, Math.min(nextIds.length - 1, removedIndex - 1));
  return { nextIds, nextActiveId: nextIds[fallbackIndex] ?? nextIds[0] };
}
