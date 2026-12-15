import { jsPDF } from 'jspdf';
import type {
  BoundingBox,
  ImageItem,
  InkStroke,
  PageData,
  ShapeItem,
  StrokePoint,
  TextItem,
} from '../types/notes';
import { getHeartOutlinePoints, getNormalizedBox, getPolygonVertices } from './shapeGeometry';

export function createId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export function distanceBetween(a: { x: number; y: number }, b: { x: number; y: number }): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

export function distanceToSegment(
  p: { x: number; y: number },
  a: { x: number; y: number },
  b: { x: number; y: number }
): number {
  const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  if (l2 === 0) return distanceBetween(p, a);
  let t = ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l2;
  t = Math.max(0, Math.min(1, t));
  const proj = { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
  return distanceBetween(p, proj);
}

export function getStrokeBounds(stroke: InkStroke): BoundingBox {
  if (stroke.points.length === 0) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const pt of stroke.points) {
    if (pt.x < minX) minX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y > maxY) maxY = pt.y;
  }
  const pad = Math.max(4, stroke.width / 2);
  return {
    x: minX - pad,
    y: minY - pad,
    width: Math.max(4, maxX - minX + pad * 2),
    height: Math.max(4, maxY - minY + pad * 2),
  };
}

export function getShapeBounds(shape: ShapeItem): BoundingBox {
  const minX = Math.min(shape.x1, shape.x2);
  const minY = Math.min(shape.y1, shape.y2);
  const maxX = Math.max(shape.x1, shape.x2);
  const maxY = Math.max(shape.y1, shape.y2);
  const pad = Math.max(4, shape.width / 2);
  return {
    x: minX - pad,
    y: minY - pad,
    width: Math.max(8, maxX - minX + pad * 2),
    height: Math.max(8, maxY - minY + pad * 2),
  };
}

export function getTextBounds(item: TextItem): BoundingBox {
  const lines = (item.text || ' ').split('\n');
  const longest = lines.reduce((m, line) => Math.max(m, line.length), 1);
  const estWidth = Math.max(40, longest * item.fontSize * 0.6 + 12);
  const estHeight = Math.max(item.fontSize * 1.4, lines.length * item.fontSize * 1.35 + 8);
  return {
    x: item.x - 4,
    y: item.y - 4,
    width: estWidth,
    height: estHeight,
  };
}

export function getImageBounds(item: ImageItem): BoundingBox {
  return {
    x: item.x,
    y: item.y,
    width: item.width,
    height: item.height,
  };
}

export function mergeBounds(boxes: BoundingBox[]): BoundingBox | null {
  if (boxes.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const b of boxes) {
    if (b.x < minX) minX = b.x;
    if (b.y < minY) minY = b.y;
    if (b.x + b.width > maxX) maxX = b.x + b.width;
    if (b.y + b.height > maxY) maxY = b.y + b.height;
  }
  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

export function pointInPolygon(
  point: { x: number; y: number },
  polygon: Array<{ x: number; y: number }>
): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;

    const intersect =
      yi > point.y !== yj > point.y &&
      point.x < ((xj - xi) * (point.y - yi)) / (yj - yi + Number.EPSILON) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function hitTestStroke(
  stroke: InkStroke,
  x: number,
  y: number,
  tolerance = 8
): boolean {
  const hitDist = tolerance + stroke.width * 0.5;
  if (stroke.points.length === 0) return false;
  if (stroke.points.length === 1) {
    return distanceBetween({ x, y }, stroke.points[0]) <= hitDist;
  }
  for (let i = 0; i < stroke.points.length - 1; i++) {
    if (distanceToSegment({ x, y }, stroke.points[i], stroke.points[i + 1]) <= hitDist) {
      return true;
    }
  }
  return false;
}

function hitTestPolyline(
  pts: Array<{ x: number; y: number }>,
  x: number,
  y: number,
  hitDist: number,
  closed = true
): boolean {
  if (pts.length < 2) return false;
  for (let i = 0; i < pts.length - 1; i++) {
    if (distanceToSegment({ x, y }, pts[i], pts[i + 1]) <= hitDist) {
      return true;
    }
  }
  if (closed && pts.length > 2) {
    if (distanceToSegment({ x, y }, pts[pts.length - 1], pts[0]) <= hitDist) {
      return true;
    }
  }
  return false;
}

export function hitTestShape(
  shape: ShapeItem,
  x: number,
  y: number,
  tolerance = 8
): boolean {
  const hitDist = tolerance + shape.width * 0.5;
  if (
    shape.kind === 'line' ||
    shape.kind === 'dashed-line' ||
    shape.kind === 'arrow' ||
    shape.kind === 'double-arrow'
  ) {
    return (
      distanceToSegment({ x, y }, { x: shape.x1, y: shape.y1 }, { x: shape.x2, y: shape.y2 }) <=
      hitDist
    );
  }

  const { x: minX, y: minY, w, h } = getNormalizedBox(shape);
  const maxX = minX + w;
  const maxY = minY + h;

  if (shape.kind === 'axes') {
    const cx = minX + w / 2;
    const cy = minY + h / 2;
    return (
      distanceToSegment({ x, y }, { x: cx, y: maxY }, { x: cx, y: minY }) <= hitDist ||
      distanceToSegment({ x, y }, { x: minX, y: cy }, { x: maxX, y: cy }) <= hitDist
    );
  }

  if (shape.kind === 'rectangle' || shape.kind === 'rounded-rect') {
    const nearLeft = distanceToSegment({ x, y }, { x: minX, y: minY }, { x: minX, y: maxY }) <= hitDist;
    const nearRight = distanceToSegment({ x, y }, { x: maxX, y: minY }, { x: maxX, y: maxY }) <= hitDist;
    const nearTop = distanceToSegment({ x, y }, { x: minX, y: minY }, { x: maxX, y: minY }) <= hitDist;
    const nearBottom = distanceToSegment({ x, y }, { x: minX, y: maxY }, { x: maxX, y: maxY }) <= hitDist;
    return nearLeft || nearRight || nearTop || nearBottom;
  }

  if (shape.kind === 'heart') {
    const heartPts = getHeartOutlinePoints(minX, minY, w, h, 36);
    return hitTestPolyline(heartPts, x, y, hitDist, false);
  }

  const poly = getPolygonVertices(shape);
  if (poly) {
    return hitTestPolyline(poly, x, y, hitDist, true);
  }

  // Ellipse perimeter test
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const rx = Math.max(4, (maxX - minX) / 2);
  const ry = Math.max(4, (maxY - minY) / 2);
  const norm = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
  const distApprox = Math.abs(Math.sqrt(norm) - 1) * Math.min(rx, ry);
  return distApprox <= hitDist;
}

export function selectByLassoPolygon(
  page: PageData,
  polygon: Array<{ x: number; y: number }>
): {
  strokeIds: string[];
  shapeIds: string[];
  textIds: string[];
  imageIds: string[];
  bounds: BoundingBox | null;
} {
  const strokeIds: string[] = [];
  const shapeIds: string[] = [];
  const textIds: string[] = [];
  const imageIds: string[] = [];
  const boxes: BoundingBox[] = [];

  for (const stroke of page.strokes) {
    const anyInside = stroke.points.some((pt) => pointInPolygon(pt, polygon));
    if (anyInside) {
      strokeIds.push(stroke.id);
      boxes.push(getStrokeBounds(stroke));
    }
  }

  for (const shape of page.shapes) {
    const b = getShapeBounds(shape);
    const center = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    if (
      pointInPolygon(center, polygon) ||
      pointInPolygon({ x: shape.x1, y: shape.y1 }, polygon) ||
      pointInPolygon({ x: shape.x2, y: shape.y2 }, polygon)
    ) {
      shapeIds.push(shape.id);
      boxes.push(b);
    }
  }

  for (const txt of page.texts) {
    const b = getTextBounds(txt);
    const center = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    if (pointInPolygon(center, polygon) || pointInPolygon({ x: txt.x, y: txt.y }, polygon)) {
      textIds.push(txt.id);
      boxes.push(b);
    }
  }

  for (const img of page.images) {
    const b = getImageBounds(img);
    const center = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    if (pointInPolygon(center, polygon)) {
      imageIds.push(img.id);
      boxes.push(b);
    }
  }

  return {
    strokeIds,
    shapeIds,
    textIds,
    imageIds,
    bounds: mergeBounds(boxes),
  };
}

export function translatePageSelection(
  page: PageData,
  selection: {
    strokeIds: string[];
    shapeIds: string[];
    textIds: string[];
    imageIds: string[];
  },
  dx: number,
  dy: number
): PageData {
  const strokeSet = new Set(selection.strokeIds);
  const shapeSet = new Set(selection.shapeIds);
  const textSet = new Set(selection.textIds);
  const imageSet = new Set(selection.imageIds);

  return {
    ...page,
    strokes: page.strokes.map((s) =>
      strokeSet.has(s.id)
        ? { ...s, points: s.points.map((pt) => ({ ...pt, x: pt.x + dx, y: pt.y + dy })) }
        : s
    ),
    shapes: page.shapes.map((sh) =>
      shapeSet.has(sh.id)
        ? { ...sh, x1: sh.x1 + dx, y1: sh.y1 + dy, x2: sh.x2 + dx, y2: sh.y2 + dy }
        : sh
    ),
    texts: page.texts.map((t) => (textSet.has(t.id) ? { ...t, x: t.x + dx, y: t.y + dy } : t)),
    images: page.images.map((im) =>
      imageSet.has(im.id) ? { ...im, x: im.x + dx, y: im.y + dy } : im
    ),
  };
}

export function computeVelocityPressure(
  prev: StrokePoint | null,
  curr: { x: number; y: number },
  dtMs: number
): number {
  if (!prev || dtMs <= 0) return 0.65;
  const dist = distanceBetween(prev, curr);
  const velocity = dist / Math.max(dtMs, 4); // px per ms
  // Slower drawing -> fuller ink (0.85), fast flick -> tapered tip (0.32)
  const target = Math.max(0.32, Math.min(0.92, 0.88 - velocity * 0.16));
  return prev.pressure * 0.65 + target * 0.35;
}

export function createSamplePdfBytes(): Uint8Array {
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });

  // Page 1: Lecture Header + Overview
  doc.setFillColor(248, 250, 252);
  doc.rect(0, 0, 612, 792, 'F');
  doc.setFillColor(29, 55, 102);
  doc.rect(0, 0, 612, 74, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('Applied Calculus & Linear Algebra — Study Guide', 44, 42);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('Lecture Packet 04  ·  Annotated Reading Sample', 44, 60);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('1. Eigenvalues, Eigenvectors & Matrix Diagonalization', 44, 118);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  const p1Lines = [
    'Given a square matrix A of dimension n x n, a non-zero vector v is an eigenvector of A',
    'if multiplying A by v only scales v by a scalar factor lambda:',
  ];
  doc.text(p1Lines, 44, 142);

  // Equation box
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(44, 174, 524, 52, 6, 6, 'FD');
  doc.setFont('courier', 'bold');
  doc.setFontSize(13);
  doc.text('A * v = lambda * v      =>      det(A - lambda * I) = 0', 96, 205);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Key Properties to Remember:', 44, 260);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  const bullets = [
    '- The trace of A equals the sum of all eigenvalues (including multiplicity).',
    '- The determinant of A equals the product of all eigenvalues.',
    '- Symmetric real matrices always have real eigenvalues and orthogonal eigenvectors.',
    '- If A has n linearly independent eigenvectors, A = P * D * P^(-1).',
  ];
  doc.text(bullets, 52, 284, { lineHeightFactor: 1.65 });

  // Diagram placeholder box for student sketching
  doc.setDrawColor(148, 163, 184);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(44, 390, 524, 240, 6, 6, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text('WORKSPACE: Sketch geometric transformation of basis vectors (e1, e2)', 60, 412);

  // Axes inside sketch box
  doc.setDrawColor(203, 213, 225);
  doc.line(306, 435, 306, 610);
  doc.line(90, 522, 522, 522);

  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('Page 1 of 2  ·  Use the Pen or Highlighter toolbar above to annotate directly on this PDF', 44, 756);

  // Page 2: Practice Problems
  doc.addPage();
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, 612, 792, 'F');
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('2. Worked Practice Problems', 44, 64);

  doc.setDrawColor(226, 232, 240);
  doc.line(44, 78, 568, 78);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Problem A: Find the eigenvalues of M = [[4, 1], [2, 3]].', 44, 110);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text('Write your characteristic polynomial derivation in the space below:', 44, 130);

  doc.setDrawColor(226, 232, 240);
  for (let y = 170; y <= 370; y += 34) {
    doc.line(44, y, 568, y);
  }

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.text('Problem B: Compute the gradient vector field of f(x, y) = x^2 * y + sin(y).', 44, 430);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text('Circle critical points and verify second-order partials:', 44, 450);

  for (let y = 490; y <= 690; y += 34) {
    doc.line(44, y, 568, y);
  }

  doc.setTextColor(100, 116, 139);
  doc.setFontSize(9);
  doc.text('Page 2 of 2  ·  Applied Calculus & Linear Algebra Study Guide', 44, 756);

  const ab = doc.output('arraybuffer');
  return new Uint8Array(ab);
}
