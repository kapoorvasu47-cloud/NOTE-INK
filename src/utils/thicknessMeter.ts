export const THICKNESS_LEVELS = 200;
export const MIN_THICKNESS = 0.2;
export const MAX_THICKNESS = 100;

const THICKNESS_RATIO = MAX_THICKNESS / MIN_THICKNESS; // 500

export function clampThickness(width: number): number {
  if (!Number.isFinite(width)) return 3.5;
  return Math.max(MIN_THICKNESS, Math.min(MAX_THICKNESS, width));
}

export function clampThicknessLevel(level: number): number {
  if (!Number.isFinite(level)) return 93;
  return Math.max(1, Math.min(THICKNESS_LEVELS, Math.round(level)));
}

/**
 * Maps 200 discrete levels (1..200) exponentially from 0.2px (normal ~2px pen look at 1000% zoom)
 * up to 100px (full highlighter/marker thickness).
 */
export function levelToThickness(level: number): number {
  const lv = clampThicknessLevel(level);
  if (lv === 1) return MIN_THICKNESS;
  if (lv === THICKNESS_LEVELS) return MAX_THICKNESS;
  const raw = MIN_THICKNESS * Math.pow(THICKNESS_RATIO, (lv - 1) / (THICKNESS_LEVELS - 1));
  if (raw < 1) return Number(raw.toFixed(3));
  if (raw < 10) return Number(raw.toFixed(2));
  return Number(raw.toFixed(1));
}

export function thicknessToLevel(width: number): number {
  const w = clampThickness(width);
  const t = Math.log(w / MIN_THICKNESS) / Math.log(THICKNESS_RATIO);
  return clampThicknessLevel(1 + t * (THICKNESS_LEVELS - 1));
}

export function stepThicknessLevel(currentWidth: number, deltaLevels: number): number {
  const currentLevel = thicknessToLevel(currentWidth);
  return levelToThickness(currentLevel + deltaLevels);
}

export function formatThickness(width: number): string {
  const w = clampThickness(width);
  if (w < 1) return w.toFixed(2);
  if (w < 10) return Number(w.toFixed(1)).toString();
  return Math.round(w) === w ? String(w) : w.toFixed(1);
}
