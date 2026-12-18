import type { BoundingBox, InkStroke, ShapeItem, StrokePoint } from '../types/notes';
import { createId, distanceBetween, distanceToSegment, getStrokeBounds, mergeBounds } from './inkGeometry';

export type SmoothingLevel = 'off' | 'natural' | 'silky' | number;

export function normalizeSmoothingStrength(level: SmoothingLevel = 300): number {
  if (typeof level === 'number') {
    return Math.max(0, Math.min(500, Math.round(level)));
  }
  if (level === 'off') return 0;
  if (level === 'natural') return 150;
  return 300;
}

/**
 * Corner-preserving Chaikin + weighted spatial smoothing for drawing tablets.
 * Supports continuous smoothness strength from 0 (raw) up to 500 (ultra calligraphy smooth),
 * removing micro-jitter while preserving sharp handwriting cusps (like 'M', 'A', 'k', '7').
 */
export function beautifyStrokePoints(
  points: StrokePoint[],
  level: SmoothingLevel = 300
): StrokePoint[] {
  const strength = normalizeSmoothingStrength(level);
  if (strength === 0 || points.length <= 2) {
    return points;
  }

  // Step 1: Deduplicate sub-pixel noise while keeping sharp turns
  const filtered: StrokePoint[] = [points[0]];
  const minStep = 1.0 + (strength / 500) * 2.2;
  for (let i = 1; i < points.length - 1; i++) {
    const prev = filtered[filtered.length - 1];
    const curr = points[i];
    if (distanceBetween(prev, curr) >= minStep) {
      filtered.push(curr);
    }
  }
  filtered.push(points[points.length - 1]);

  if (filtered.length <= 2) return filtered;

  // Step 2: Corner-aware weighted Laplacian smoothing (1 to 4 passes for 0..500 smoothness)
  const passes = strength >= 420 ? 4 : strength >= 260 ? 3 : strength >= 140 ? 2 : 1;
  const smoothScale = Math.min(1, 0.35 + (strength / 500) * 0.65);
  let current = filtered.map((p) => ({ ...p }));

  for (let pass = 0; pass < passes; pass++) {
    const next: StrokePoint[] = [current[0]];
    for (let i = 1; i < current.length - 1; i++) {
      const p0 = current[i - 1];
      const p1 = current[i];
      const p2 = current[i + 1];

      const v1x = p1.x - p0.x;
      const v1y = p1.y - p0.y;
      const v2x = p2.x - p1.x;
      const v2y = p2.y - p1.y;
      const len1 = Math.hypot(v1x, v1y);
      const len2 = Math.hypot(v2x, v2y);

      let cosAngle = 1;
      if (len1 > 0.001 && len2 > 0.001) {
        cosAngle = (v1x * v2x + v1y * v2y) / (len1 * len2);
      }

      // If angle is sharp (> ~65 degrees bend), reduce smoothing to keep crisp letter corners
      const cornerFactor = (cosAngle < 0.4 ? 0.14 : 0.46) * smoothScale;
      const wCenter = 1 - cornerFactor;
      const wNeighbor = cornerFactor / 2;

      next.push({
        x: p0.x * wNeighbor + p1.x * wCenter + p2.x * wNeighbor,
        y: p0.y * wNeighbor + p1.y * wCenter + p2.y * wNeighbor,
        pressure: p0.pressure * 0.25 + p1.pressure * 0.5 + p2.pressure * 0.25,
      });
    }
    next.push(current[current.length - 1]);
    current = next;
  }

  // Step 3: Gentle pressure taper at the very start & end of strokes for nib finish
  if (current.length >= 4) {
    current[0] = { ...current[0], pressure: Math.min(current[0].pressure, 0.45) };
    const lastIdx = current.length - 1;
    current[lastIdx] = {
      ...current[lastIdx],
      pressure: Math.min(current[lastIdx].pressure, 0.35),
    };
  }

  return current;
}

function computePolygonArea(points: StrokePoint[]): number {
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const p1 = points[i];
    const p2 = points[(i + 1) % points.length];
    area += p1.x * p2.y - p2.x * p1.y;
  }
  return Math.abs(area) * 0.5;
}

function perpendicularDist(
  p: { x: number; y: number },
  a: { x: number; y: number },
  b: { x: number; y: number }
): number {
  return distanceToSegment(p, a, b);
}

/**
 * Counts how many strong corner turns (>= ~45 deg) appear in a smoothed closed stroke.
 */
function countSharpCorners(points: StrokePoint[], minTurnRad = (45 * Math.PI) / 180): number {
  if (points.length < 8) return 0;
  // Subsample evenly so tiny hand tremors don't inflate corner counts
  const step = Math.max(1, Math.floor(points.length / 24));
  const sampled: StrokePoint[] = [];
  for (let i = 0; i < points.length; i += step) {
    sampled.push(points[i]);
  }
  if (sampled.length < 6) return 0;

  let corners = 0;
  let lastCornerIdx = -999;
  const n = sampled.length;
  for (let i = 0; i < n; i++) {
    const prev = sampled[(i - 2 + n) % n];
    const curr = sampled[i];
    const next = sampled[(i + 2) % n];
    const v1x = curr.x - prev.x;
    const v1y = curr.y - prev.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const l1 = Math.hypot(v1x, v1y);
    const l2 = Math.hypot(v2x, v2y);
    if (l1 < 6 || l2 < 6) continue;
    const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (l1 * l2)));
    const turn = Math.acos(cos);
    if (turn >= minTurnRad && i - lastCornerIdx >= 3) {
      corners++;
      lastCornerIdx = i;
    }
  }
  return corners;
}

/**
 * Detects whether a deliberate, held hand-drawn stroke (like Samsung Notes / GoodNotes)
 * is a clean straight line, circle/ellipse, rectangle, or triangle, and returns a snapped ShapeItem.
 *
 * Uses strict minimum sizes, proportional error limits, edge/quadrant coverage, and enclosed-area
 * checks so normal handwriting letters (like 'P', 'p', 'D', 'B', 'o', 'a', 'l') NEVER falsely snap.
 */
export function detectHeldShape(
  points: StrokePoint[],
  color: string,
  width: number
): ShapeItem | null {
  if (points.length < 8) return null;

  const start = points[0];
  const end = points[points.length - 1];
  const directDist = distanceBetween(start, end);

  let pathLen = 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
    if (i > 0) pathLen += distanceBetween(points[i - 1], p);
  }

  // Reject tiny handwriting strokes outright
  if (pathLen < 60) return null;

  // 1. Straight line: deliberate length, very low deviation from chord
  if (directDist >= 60 && pathLen / directDist < 1.1) {
    let maxDev = 0;
    for (const p of points) {
      const dev = perpendicularDist(p, start, end);
      if (dev > maxDev) maxDev = dev;
    }
    if (maxDev <= Math.min(10, directDist * 0.06)) {
      let x2 = end.x;
      let y2 = end.y;
      const dx = Math.abs(end.x - start.x);
      const dy = Math.abs(end.y - start.y);
      if (dy < dx * 0.08) y2 = start.y;
      else if (dx < dy * 0.08) x2 = start.x;

      return {
        id: createId('shape'),
        kind: 'line',
        color,
        width,
        x1: start.x,
        y1: start.y,
        x2,
        y2,
      };
    }
  }

  // 2. Closed shapes (circle/ellipse, rectangle, or triangle)
  const boxW = maxX - minX;
  const boxH = maxY - minY;
  const diag = Math.hypot(boxW, boxH);
  // Require a deliberate shape size so letters like 'P', 'o', 'a', 'e', 'd', 'b' never snap
  if (diag < 75 || boxW < 28 || boxH < 28 || pathLen < 165) return null;

  // Require true closure (no open stems/tails like 'P', 'q', 'b', 'p')
  const isClosed = directDist <= Math.min(28, diag * 0.2);
  if (!isClosed) return null;

  const boxArea = boxW * boxH;
  const polyArea = computePolygonArea(points);
  const areaRatio = polyArea / Math.max(1, boxArea);
  // Reject flat squiggles, single vertical stems, and 'P'/'9'-style partial loops
  if (areaRatio < 0.25) return null;

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const rx = Math.max(8, boxW / 2);
  const ry = Math.max(8, boxH / 2);

  // Measure proportional fit + edge/quadrant coverage
  let ellipseError = 0;
  let rectError = 0;
  let topHits = 0;
  let bottomHits = 0;
  let leftHits = 0;
  let rightHits = 0;
  const quadHits = [false, false, false, false];
  const rectTol = Math.max(6, diag * 0.085);

  for (const p of points) {
    const norm = Math.hypot((p.x - cx) / rx, (p.y - cy) / ry);
    ellipseError += Math.abs(norm - 1) * Math.min(rx, ry);

    const dTop = Math.abs(p.y - minY);
    const dBottom = Math.abs(p.y - maxY);
    const dLeft = Math.abs(p.x - minX);
    const dRight = Math.abs(p.x - maxX);
    rectError += Math.min(dTop, dBottom, dLeft, dRight);

    if (dTop <= rectTol) topHits++;
    if (dBottom <= rectTol) bottomHits++;
    if (dLeft <= rectTol) leftHits++;
    if (dRight <= rectTol) rightHits++;

    const q = (p.x >= cx ? 1 : 0) + (p.y >= cy ? 2 : 0);
    quadHits[q] = true;
  }
  ellipseError /= points.length;
  rectError /= points.length;

  const minEdgeHits = Math.max(2, Math.floor(points.length * 0.08));
  const coversAllRectEdges =
    topHits >= minEdgeHits &&
    bottomHits >= minEdgeHits &&
    leftHits >= minEdgeHits &&
    rightHits >= minEdgeHits;
  const coversAllQuadrants = quadHits.every(Boolean);

  // Triangle fit: strictly require all 3 sides covered evenly, substantial enclosed area,
  // and close geometric fit (so letter 'P' with a vertical stem + top loop can NEVER match!)
  const triVertices = [
    { x: cx, y: minY },
    { x: maxX, y: maxY },
    { x: minX, y: maxY },
  ];
  let triError = 0;
  const triSideHits = [0, 0, 0];
  const triTol = Math.max(6, diag * 0.085);
  for (const p of points) {
    const d0 = perpendicularDist(p, triVertices[0], triVertices[1]);
    const d1 = perpendicularDist(p, triVertices[1], triVertices[2]);
    const d2 = perpendicularDist(p, triVertices[2], triVertices[0]);
    const best = Math.min(d0, d1, d2);
    triError += best;
    if (best <= triTol) {
      if (d0 === best) triSideHits[0]++;
      else if (d1 === best) triSideHits[1]++;
      else triSideHits[2]++;
    }
  }
  triError /= points.length;
  const coversAllTriSides =
    triSideHits[0] >= minEdgeHits &&
    triSideHits[1] >= minEdgeHits &&
    triSideHits[2] >= minEdgeHits;
  const corners = countSharpCorners(points);

  // Strict proportional error thresholds (NO inflated 16px floor!)
  const triMaxError = diag * 0.055;
  const rectMaxError = diag * 0.055;
  const ellipseMaxError = diag * 0.068;

  if (
    coversAllTriSides &&
    areaRatio >= 0.34 &&
    areaRatio <= 0.64 &&
    corners >= 2 &&
    corners <= 5 &&
    triError < rectError &&
    triError < ellipseError &&
    triError <= triMaxError
  ) {
    return {
      id: createId('shape'),
      kind: 'triangle',
      color,
      width,
      x1: minX,
      y1: minY,
      x2: maxX,
      y2: maxY,
    };
  }

  if (
    coversAllRectEdges &&
    areaRatio >= 0.62 &&
    rectError < ellipseError &&
    rectError <= rectMaxError
  ) {
    return {
      id: createId('shape'),
      kind: 'rectangle',
      color,
      width,
      x1: minX,
      y1: minY,
      x2: maxX,
      y2: maxY,
    };
  }

  if (coversAllQuadrants && areaRatio >= 0.55 && ellipseError <= ellipseMaxError) {
    return {
      id: createId('shape'),
      kind: 'ellipse',
      color,
      width,
      x1: minX,
      y1: minY,
      x2: maxX,
      y2: maxY,
    };
  }

  return null;
}

export function computeStrokesBoundingBox(strokes: InkStroke[]): BoundingBox | null {
  if (strokes.length === 0) return null;
  return mergeBounds(strokes.map((s) => getStrokeBounds(s)));
}

/**
 * Renders a batch of handwritten strokes onto a clean high-contrast offscreen PNG
 * (dark ink on crisp white paper, upscaled if small) so AI OCR reads even small handwriting accurately.
 */
export function renderStrokesToPngDataUrl(
  strokes: InkStroke[],
  drawStrokeFn: (ctx: CanvasRenderingContext2D, stroke: InkStroke) => void
): { dataUrl: string; bounds: BoundingBox } | null {
  if (typeof document === 'undefined' || strokes.length === 0) return null;
  const bounds = computeStrokesBoundingBox(strokes);
  if (!bounds || bounds.width < 4 || bounds.height < 4) return null;

  const pad = 20;
  const srcW = bounds.width + pad * 2;
  const srcH = bounds.height + pad * 2;
  // Upscale small handwriting so OCR sees crisp glyphs (>= 180px height, capped at 1400px)
  const scale = Math.min(4, Math.max(1.5, 180 / Math.max(24, srcH), 420 / Math.max(80, srcW)));
  const outW = Math.min(1400, Math.round(srcW * scale));
  const outH = Math.min(1000, Math.round(srcH * scale));
  const effectiveScale = Math.min(outW / srcW, outH / srcH);

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(40, outW);
  canvas.height = Math.max(40, outH);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.scale(effectiveScale, effectiveScale);
  ctx.translate(pad - bounds.x, pad - bounds.y);
  for (const s of strokes) {
    drawStrokeFn(ctx, {
      ...s,
      color: '#0F172A',
      opacity: 1,
      width: Math.max(2.2, s.width),
    });
  }
  ctx.restore();

  return {
    dataUrl: canvas.toDataURL('image/png'),
    bounds,
  };
}

interface StrokeMetrics {
  stroke: InkStroke;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  centerX: number;
  centerY: number;
}

function measureStroke(stroke: InkStroke): StrokeMetrics {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of stroke.points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return {
    stroke,
    minX,
    maxX,
    minY,
    maxY,
    centerX: (minX + maxX) / 2,
    centerY: (minY + maxY) / 2,
  };
}

/**
 * Samsung Notes-style "Straighten & Beautify" for handwritten strokes:
 * 1. Groups strokes that belong to the same line of handwriting.
 * 2. Fits the writing slope of each line (when wide enough) and levels tilted
 *    handwriting horizontally toward a clean baseline.
 * 3. Smooths every stroke with corner-aware silky stabilization.
 */
export function straightenAndBeautifyStrokes(strokes: InkStroke[]): InkStroke[] {
  if (strokes.length === 0) return strokes;

  const nonHighlighters: StrokeMetrics[] = [];
  const otherMap = new Map<string, InkStroke>();

  for (const s of strokes) {
    if (s.tool === 'highlighter' || s.points.length < 2) {
      otherMap.set(s.id, s);
    } else {
      nonHighlighters.push(measureStroke(s));
    }
  }

  // Sort top-to-bottom then left-to-right to form handwriting lines
  nonHighlighters.sort((a, b) => a.centerY - b.centerY || a.minX - b.minX);

  const lines: StrokeMetrics[][] = [];
  for (const m of nonHighlighters) {
    const h = Math.max(14, m.maxY - m.minY);
    const matchingLine = lines.find((line) => {
      const avgY = line.reduce((sum, item) => sum + item.centerY, 0) / line.length;
      const avgH =
        line.reduce((sum, item) => sum + Math.max(14, item.maxY - item.minY), 0) / line.length;
      return Math.abs(m.centerY - avgY) <= Math.max(22, Math.max(h, avgH) * 0.85);
    });
    if (matchingLine) {
      matchingLine.push(m);
    } else {
      lines.push([m]);
    }
  }

  const transformedMap = new Map<string, InkStroke>();

  for (const line of lines) {
    let minX = Infinity;
    let maxX = -Infinity;
    let sumX = 0;
    let sumY = 0;
    let count = 0;

    for (const m of line) {
      if (m.minX < minX) minX = m.minX;
      if (m.maxX > maxX) maxX = m.maxX;
      for (const p of m.stroke.points) {
        sumX += p.x;
        sumY += p.y;
        count++;
      }
    }

    const lineSpan = maxX - minX;
    const meanX = sumX / Math.max(1, count);
    const meanY = sumY / Math.max(1, count);

    // Estimate tilt angle via least-squares regression if the line spans at least 60px
    let angle = 0;
    if (lineSpan >= 60 && count >= 4) {
      let num = 0;
      let den = 0;
      for (const m of line) {
        for (const p of m.stroke.points) {
          const dx = p.x - meanX;
          const dy = p.y - meanY;
          num += dx * dy;
          den += dx * dx;
        }
      }
      if (den > 1) {
        const slope = num / den;
        const rawAngle = Math.atan(slope);
        // Only straighten plausible handwriting slant (up to +/- 22 degrees)
        if (Math.abs(rawAngle) <= (22 * Math.PI) / 180) {
          angle = -rawAngle;
        }
      }
    }

    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);

    for (const m of line) {
      const rotated = m.stroke.points.map((pt) => {
        if (angle === 0) return pt;
        const dx = pt.x - meanX;
        const dy = pt.y - meanY;
        return {
          x: meanX + dx * cosA - dy * sinA,
          y: meanY + dx * sinA + dy * cosA,
          pressure: pt.pressure,
        };
      });
      transformedMap.set(m.stroke.id, {
        ...m.stroke,
        points: beautifyStrokePoints(rotated, 'silky'),
      });
    }
  }

  return strokes.map((s) => transformedMap.get(s.id) ?? otherMap.get(s.id) ?? s);
}
