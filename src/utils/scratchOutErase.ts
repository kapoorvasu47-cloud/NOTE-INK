import type { BoundingBox, InkStroke, PageData, ShapeItem, StrokePoint, TextItem } from '../types/notes';
import { createId, hitTestShape } from './inkGeometry';

export interface ScratchOutDetection {
  bounds: BoundingBox;
  simplifiedPath: Array<{ x: number; y: number }>;
  localRadius: number;
  reversals: number;
  selfIntersections: number;
  densityRatio: number;
  totalAbsTurn: number;
}

export interface ScratchOutResult {
  triggered: boolean;
  nextPage: PageData;
  erasedStrokeCount: number;
  erasedShapeCount: number;
  erasedTextCount: number;
  erasedBounds: BoundingBox | null;
}

function resamplePolyline(
  points: StrokePoint[],
  stepPx = 5
): Array<{ x: number; y: number }> {
  if (points.length === 0) return [];
  const out: Array<{ x: number; y: number }> = [{ x: points[0].x, y: points[0].y }];
  let acc = 0;

  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    if (dist < 0.001) continue;

    if (acc + dist >= stepPx) {
      const t = (stepPx - acc) / dist;
      const nx = a.x + (b.x - a.x) * t;
      const ny = a.y + (b.y - a.y) * t;
      out.push({ x: nx, y: ny });
      acc = 0;

      // Also step along very long straight mouse jumps
      let rem = dist * (1 - t);
      let prevX = nx;
      let prevY = ny;
      const ux = (b.x - a.x) / dist;
      const uy = (b.y - a.y) / dist;
      while (rem >= stepPx) {
        prevX += ux * stepPx;
        prevY += uy * stepPx;
        out.push({ x: prevX, y: prevY });
        rem -= stepPx;
      }
      acc = rem;
    } else {
      acc += dist;
    }
  }

  const last = points[points.length - 1];
  const tail = out[out.length - 1];
  if (Math.hypot(last.x - tail.x, last.y - tail.y) > 2) {
    out.push({ x: last.x, y: last.y });
  }
  return out;
}

function segmentsIntersect(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number
): boolean {
  const ccw = (p1x: number, p1y: number, p2x: number, p2y: number, p3x: number, p3y: number) =>
    (p3y - p1y) * (p2x - p1x) > (p2y - p1y) * (p3x - p1x);
  return (
    ccw(ax, ay, cx, cy, dx, dy) !== ccw(bx, by, cx, cy, dx, dy) &&
    ccw(ax, ay, bx, by, cx, cy) !== ccw(ax, ay, bx, by, dx, dy)
  );
}

function distToSegmentSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq <= 0.0001) {
    const dx = px - ax;
    const dy = py - ay;
    return dx * dx + dy * dy;
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq));
  const projX = ax + abx * t;
  const projY = ay + aby * t;
  const dx = px - projX;
  const dy = py - projY;
  return dx * dx + dy * dy;
}

function isPointNearPolyline(
  px: number,
  py: number,
  poly: Array<{ x: number; y: number }>,
  radius: number
): boolean {
  const rSq = radius * radius;
  for (let i = 1; i < poly.length; i++) {
    if (distToSegmentSq(px, py, poly[i - 1].x, poly[i - 1].y, poly[i].x, poly[i].y) <= rSq) {
      return true;
    }
  }
  return false;
}

function isPointInsideLoopCore(
  px: number,
  py: number,
  poly: Array<{ x: number; y: number }>,
  minLoops = 1.25
): boolean {
  let totalAngle = 0;
  for (let i = 1; i < poly.length; i++) {
    const ax = poly[i - 1].x - px;
    const ay = poly[i - 1].y - py;
    const bx = poly[i].x - px;
    const by = poly[i].y - py;
    const da = Math.hypot(ax, ay);
    const db = Math.hypot(bx, by);
    if (da < 0.001 || db < 0.001) return true;
    const cross = ax * by - ay * bx;
    const dot = ax * bx + ay * by;
    totalAngle += Math.atan2(cross, dot);
  }
  return Math.abs(totalAngle) >= Math.PI * 2 * minLoops;
}

function strokePolylineLength(points: StrokePoint[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    len += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  return len;
}

/**
 * Recognizes a Microsoft Journal-style back-and-forth scratch-out / cross-out scribble.
 * Designed to avoid false positives on letters (M, W, Z, X, 8, cursive) while
 * catching intentional zig-zag or crossing erasure motions.
 */
export function detectScratchOutGesture(points: StrokePoint[]): ScratchOutDetection | null {
  if (points.length < 5) return null;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let totalLength = 0;

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
    if (i > 0) {
      totalLength += Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y);
    }
  }

  const width = maxX - minX;
  const height = maxY - minY;
  const diag = Math.hypot(width, height);

  if (diag < 18 || totalLength < 48) return null;

  const sampled = resamplePolyline(points, 6);
  if (sampled.length < 5) return null;

  let reversals = 0;
  let totalAbsTurn = 0;
  let legUx = 0;
  let legUy = 0;
  let hasLegDir = false;
  let prevStepUx = 0;
  let prevStepUy = 0;
  let hasPrevStepDir = false;

  for (let i = 1; i < sampled.length; i++) {
    const dx = sampled[i].x - sampled[i - 1].x;
    const dy = sampled[i].y - sampled[i - 1].y;
    const len = Math.hypot(dx, dy);
    if (len < 3) continue;
    const ux = dx / len;
    const uy = dy / len;

    if (!hasPrevStepDir) {
      prevStepUx = ux;
      prevStepUy = uy;
      hasPrevStepDir = true;
    } else {
      const stepDot = Math.max(-1, Math.min(1, prevStepUx * ux + prevStepUy * uy));
      totalAbsTurn += Math.acos(stepDot);
      prevStepUx = ux;
      prevStepUy = uy;
    }

    if (!hasLegDir) {
      legUx = ux;
      legUy = uy;
      hasLegDir = true;
    } else {
      const dot = legUx * ux + legUy * uy;
      // Anchor leg direction until an actual turn-back (> ~104 deg) happens
      if (dot < -0.25) {
        reversals++;
        legUx = ux;
        legUy = uy;
      }
    }
  }

  // Count significant peaks/valleys along X and Y (>= 8px excursion per swing)
  const countAxisExtrema = (coord: (p: { x: number; y: number }) => number): number => {
    let extrema = 0;
    let dir = 0;
    let anchorVal = coord(sampled[0]);
    for (let i = 1; i < sampled.length; i++) {
      const v = coord(sampled[i]);
      const diff = v - anchorVal;
      if (dir === 0) {
        if (Math.abs(diff) >= 8) {
          dir = diff > 0 ? 1 : -1;
          anchorVal = v;
        }
      } else if (dir > 0) {
        if (v > anchorVal) {
          anchorVal = v;
        } else if (anchorVal - v >= 8) {
          extrema++;
          dir = -1;
          anchorVal = v;
        }
      } else {
        if (v < anchorVal) {
          anchorVal = v;
        } else if (v - anchorVal >= 8) {
          extrema++;
          dir = 1;
          anchorVal = v;
        }
      }
    }
    return extrema;
  };

  const xExtrema = countAxisExtrema((p) => p.x);
  const yExtrema = countAxisExtrema((p) => p.y);

  // Compute principal axis via 2x2 covariance to count genuine backward sweeps along travel axis
  let meanX = 0;
  let meanY = 0;
  for (const p of sampled) {
    meanX += p.x;
    meanY += p.y;
  }
  meanX /= sampled.length;
  meanY /= sampled.length;

  let cxx = 0;
  let cxy = 0;
  let cyy = 0;
  for (const p of sampled) {
    const dx = p.x - meanX;
    const dy = p.y - meanY;
    cxx += dx * dx;
    cxy += dx * dy;
    cyy += dy * dy;
  }
  const theta = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
  const axisUx = Math.cos(theta);
  const axisUy = Math.sin(theta);

  // Count significant reversals & backward vs forward travel along the dominant axis
  let majorAxisBacktracks = 0;
  let forwardTravel = 0;
  let backwardTravel = 0;
  let axisDir = 0;
  let axisAnchor = sampled[0].x * axisUx + sampled[0].y * axisUy;
  let minU = axisAnchor;
  let maxU = axisAnchor;
  const uCoords: number[] = [axisAnchor];

  for (let i = 1; i < sampled.length; i++) {
    const prevU = sampled[i - 1].x * axisUx + sampled[i - 1].y * axisUy;
    const proj = sampled[i].x * axisUx + sampled[i].y * axisUy;
    uCoords.push(proj);
    if (proj < minU) minU = proj;
    if (proj > maxU) maxU = proj;

    const stepU = proj - prevU;
    if (stepU >= 0) forwardTravel += stepU;
    else backwardTravel += -stepU;

    const diff = proj - axisAnchor;
    if (axisDir === 0) {
      if (Math.abs(diff) >= 12) {
        axisDir = diff > 0 ? 1 : -1;
        axisAnchor = proj;
      }
    } else if (axisDir > 0) {
      if (proj > axisAnchor) {
        axisAnchor = proj;
      } else if (axisAnchor - proj >= 12) {
        majorAxisBacktracks++;
        axisDir = -1;
        axisAnchor = proj;
      }
    } else {
      if (proj < axisAnchor) {
        axisAnchor = proj;
      } else if (proj - axisAnchor >= 12) {
        majorAxisBacktracks++;
        axisDir = 1;
        axisAnchor = proj;
      }
    }
  }

  // Count how many distinct passes cross slices along the major axis
  const spanU = Math.max(1, maxU - minU);
  const countSliceCrossings = (targetU: number): number => {
    let c = 0;
    for (let i = 1; i < uCoords.length; i++) {
      const a = uCoords[i - 1] - targetU;
      const b = uCoords[i] - targetU;
      if ((a <= 0 && b > 0) || (a >= 0 && b < 0)) c++;
    }
    return c;
  };
  const maxSliceCrossings = Math.max(
    countSliceCrossings((minU + maxU) / 2),
    countSliceCrossings(minU + spanU * 0.32),
    countSliceCrossings(minU + spanU * 0.68)
  );

  let selfIntersections = 0;
  for (let i = 1; i < sampled.length; i++) {
    const a = sampled[i - 1];
    const b = sampled[i];
    for (let j = i + 3; j < sampled.length; j++) {
      const c = sampled[j - 1];
      const d = sampled[j];
      if (segmentsIntersect(a.x, a.y, b.x, b.y, c.x, c.y, d.x, d.y)) {
        selfIntersections++;
        if (selfIntersections >= 12) break;
      }
    }
    if (selfIntersections >= 12) break;
  }

  const densityRatio = totalLength / Math.max(20, diag);
  const maxExtrema = Math.max(xExtrema, yExtrema);
  const netForward = Math.max(1, forwardTravel);
  const backwardRatio = Math.min(backwardTravel, netForward) / netForward;

  if (totalLength < 240 || diag < 24) {
    return null;
  }

  // Require heavy repetitive scrubbing or repeated circling over the same area.
  // Normal handwriting (even fast long cursive like "hello what's up") stays well below
  // these thresholds because it progresses across the page rather than overwriting 5x-10x.
  const isDenseSpotScrub =
    densityRatio >= 4.2 &&
    backwardRatio >= 0.45 &&
    maxSliceCrossings >= 7 &&
    ((reversals >= 7 && majorAxisBacktracks >= 4 && maxExtrema >= 6) ||
      totalAbsTurn >= Math.PI * 7.5);

  const isHeavyLoopCoil =
    densityRatio >= 4.5 &&
    backwardRatio >= 0.42 &&
    totalAbsTurn >= Math.PI * 10 &&
    majorAxisBacktracks >= 5 &&
    selfIntersections >= 6;

  if (!isDenseSpotScrub && !isHeavyLoopCoil) {
    return null;
  }

  const localRadius = Math.max(
    10,
    Math.min(densityRatio >= 5.5 ? 19 : 14, Math.min(width, height) * 0.2 + 5)
  );

  return {
    bounds: { x: minX, y: minY, width, height },
    simplifiedPath: sampled,
    localRadius,
    reversals,
    selfIntersections,
    densityRatio,
    totalAbsTurn,
  };
}

function densifyStrokePoints(points: StrokePoint[], maxStep = 10): StrokePoint[] {
  if (points.length <= 1) return points;
  const out: StrokePoint[] = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    if (dist > maxStep) {
      const steps = Math.ceil(dist / maxStep);
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        out.push({
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t,
          pressure: a.pressure + (b.pressure - a.pressure) * t,
        });
      }
    }
    out.push(b);
  }
  return out;
}

function splitOrEraseStroke(
  stroke: InkStroke,
  gesture: ScratchOutDetection
): { touched: boolean; surviving: InkStroke[] } {
  const { bounds, simplifiedPath, localRadius } = gesture;
  const pad = localRadius + stroke.width * 0.5;

  // Quick stroke BBox check
  let sMinX = Infinity;
  let sMaxX = -Infinity;
  let sMinY = Infinity;
  let sMaxY = -Infinity;
  for (const p of stroke.points) {
    if (p.x < sMinX) sMinX = p.x;
    if (p.x > sMaxX) sMaxX = p.x;
    if (p.y < sMinY) sMinY = p.y;
    if (p.y > sMaxY) sMaxY = p.y;
  }

  if (
    sMaxX < bounds.x - pad ||
    sMinX > bounds.x + bounds.width + pad ||
    sMaxY < bounds.y - pad ||
    sMinY > bounds.y + bounds.height + pad
  ) {
    return { touched: false, surviving: [stroke] };
  }

  const hasLoopCore = gesture.totalAbsTurn >= Math.PI * 6;
  const densePts = densifyStrokePoints(stroke.points, 10);
  const hitFlags = densePts.map(
    (pt) =>
      isPointNearPolyline(pt.x, pt.y, simplifiedPath, pad) ||
      (hasLoopCore && isPointInsideLoopCore(pt.x, pt.y, simplifiedPath, 1.25))
  );
  const hitCount = hitFlags.reduce((sum, hit) => sum + (hit ? 1 : 0), 0);

  // Require meaningful overlap so grazing a neighbor by 1 point never deletes it
  if (hitCount < 2) {
    return { touched: false, surviving: [stroke] };
  }

  // If most of the stroke is inside the scratched-out area, delete it completely
  if (hitCount / densePts.length >= 0.65 || densePts.length <= 4) {
    return { touched: true, surviving: [] };
  }

  // Otherwise split only around the scratched-out segments so untouched portions stay intact
  const segments: StrokePoint[][] = [];
  let current: StrokePoint[] = [];

  for (let i = 0; i < densePts.length; i++) {
    if (!hitFlags[i]) {
      current.push(densePts[i]);
    } else if (current.length > 0) {
      if (current.length >= 2 && strokePolylineLength(current) >= 8) {
        segments.push(current);
      }
      current = [];
    }
  }
  if (current.length >= 2 && strokePolylineLength(current) >= 8) {
    segments.push(current);
  }

  if (segments.length === 0) {
    return { touched: true, surviving: [] };
  }

  const surviving: InkStroke[] = segments.map((pts, idx) => ({
    ...stroke,
    id: idx === 0 ? stroke.id : createId('stroke'),
    points: pts,
  }));

  return { touched: true, surviving };
}

function shapeHitByScratchOut(shape: ShapeItem, gesture: ScratchOutDetection): boolean {
  const { bounds, simplifiedPath, localRadius } = gesture;
  const minX = Math.min(shape.x1, shape.x2) - localRadius;
  const maxX = Math.max(shape.x1, shape.x2) + localRadius;
  const minY = Math.min(shape.y1, shape.y2) - localRadius;
  const maxY = Math.max(shape.y1, shape.y2) + localRadius;

  if (
    maxX < bounds.x ||
    minX > bounds.x + bounds.width ||
    maxY < bounds.y ||
    minY > bounds.y + bounds.height
  ) {
    return false;
  }

  let hits = 0;
  for (const pt of simplifiedPath) {
    if (hitTestShape(shape, pt.x, pt.y, localRadius)) {
      hits++;
      if (hits >= 2) return true;
    }
  }
  if (gesture.totalAbsTurn >= Math.PI * 6) {
    const cx = (shape.x1 + shape.x2) * 0.5;
    const cy = (shape.y1 + shape.y2) * 0.5;
    if (isPointInsideLoopCore(cx, cy, simplifiedPath, 1.25)) {
      return true;
    }
  }
  return false;
}

function eraseHitTextLines(
  item: TextItem,
  gesture: ScratchOutDetection
): { touched: boolean; surviving: TextItem | null } {
  const lines = item.text.split('\n');
  const lineH = item.fontSize * 1.32;
  const pad = Math.max(8, gesture.localRadius * 0.5);
  const { bounds, simplifiedPath } = gesture;

  const keptLines: string[] = [];
  let removedTopCount = 0;
  let touchedAny = false;
  let hittingPrefix = true;

  for (let i = 0; i < lines.length; i++) {
    const lineText = lines[i];
    const lineW = Math.max(28, lineText.length * item.fontSize * 0.56);
    const lineTop = item.y + i * lineH;
    const lineBottom = lineTop + lineH;

    const overlapX =
      Math.min(bounds.x + bounds.width, item.x + lineW) - Math.max(bounds.x, item.x);
    const overlapY = Math.min(bounds.y + bounds.height, lineBottom) - Math.max(bounds.y, lineTop);

    let hitsInLine = 0;
    if (overlapX > 0 && overlapY > 0) {
      for (const pt of simplifiedPath) {
        if (
          pt.x >= item.x - pad &&
          pt.x <= item.x + lineW + pad &&
          pt.y >= lineTop - pad * 0.5 &&
          pt.y <= lineBottom + pad * 0.5
        ) {
          hitsInLine++;
        }
      }
    }

    const hasLoopCore = gesture.totalAbsTurn >= Math.PI * 6;
    const lineCenterY = (lineTop + lineBottom) * 0.5;
    const centerEncircled =
      hasLoopCore &&
      overlapX >= Math.min(28, lineW * 0.25) &&
      (isPointInsideLoopCore(item.x + lineW * 0.35, lineCenterY, simplifiedPath, 1.25) ||
        isPointInsideLoopCore(item.x + lineW * 0.5, lineCenterY, simplifiedPath, 1.25) ||
        isPointInsideLoopCore(item.x + lineW * 0.65, lineCenterY, simplifiedPath, 1.25));

    const lineErased =
      centerEncircled ||
      (hitsInLine >= 3 &&
        overlapX >= Math.min(36, lineW * 0.35) &&
        overlapY >= Math.min(10, lineH * 0.25));

    if (lineErased) {
      touchedAny = true;
      if (hittingPrefix) removedTopCount++;
    } else {
      hittingPrefix = false;
      keptLines.push(lineText);
    }
  }

  if (!touchedAny) {
    return { touched: false, surviving: item };
  }

  const joined = keptLines.join('\n').trim();
  if (!joined) {
    return { touched: true, surviving: null };
  }

  return {
    touched: true,
    surviving: {
      ...item,
      y: item.y + removedTopCount * lineH,
      text: keptLines.join('\n'),
    },
  };
}

/**
 * Checks whether a freshly drawn pen stroke is a scratch-out gesture intersecting
 * existing ink, shapes, or text. If it hits content, erases ONLY the crossed-out
 * area and leaves surrounding content untouched.
 */
export function applyScratchOutErase(
  page: PageData,
  gesturePoints: StrokePoint[]
): ScratchOutResult {
  const gesture = detectScratchOutGesture(gesturePoints);
  if (!gesture) {
    return {
      triggered: false,
      nextPage: page,
      erasedStrokeCount: 0,
      erasedShapeCount: 0,
      erasedTextCount: 0,
      erasedBounds: null,
    };
  }

  let erasedStrokeCount = 0;
  const nextStrokes: InkStroke[] = [];
  for (const s of page.strokes) {
    const res = splitOrEraseStroke(s, gesture);
    if (res.touched) {
      erasedStrokeCount++;
    }
    for (const sub of res.surviving) {
      nextStrokes.push(sub);
    }
  }

  let erasedShapeCount = 0;
  const nextShapes: ShapeItem[] = [];
  for (const sh of page.shapes) {
    if (shapeHitByScratchOut(sh, gesture)) {
      erasedShapeCount++;
    } else {
      nextShapes.push(sh);
    }
  }

  let erasedTextCount = 0;
  const nextTexts: TextItem[] = [];
  for (const txt of page.texts) {
    const res = eraseHitTextLines(txt, gesture);
    if (res.touched) {
      erasedTextCount++;
    }
    if (res.surviving) {
      nextTexts.push(res.surviving);
    }
  }

  const totalErased = erasedStrokeCount + erasedShapeCount + erasedTextCount;
  if (totalErased === 0) {
    return {
      triggered: false,
      nextPage: page,
      erasedStrokeCount: 0,
      erasedShapeCount: 0,
      erasedTextCount: 0,
      erasedBounds: null,
    };
  }

  return {
    triggered: true,
    nextPage: {
      ...page,
      strokes: nextStrokes,
      shapes: nextShapes,
      texts: nextTexts,
    },
    erasedStrokeCount,
    erasedShapeCount,
    erasedTextCount,
    erasedBounds: {
      x: gesture.bounds.x - gesture.localRadius * 0.5,
      y: gesture.bounds.y - gesture.localRadius * 0.5,
      width: gesture.bounds.width + gesture.localRadius,
      height: gesture.bounds.height + gesture.localRadius,
    },
  };
}
