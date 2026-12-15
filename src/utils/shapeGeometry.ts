import type { ShapeItem, ShapeKind } from '../types/notes';

export interface ShapeCatalogEntry {
  kind: ShapeKind;
  label: string;
  category: 'Basic' | 'Polygons' | 'Lines & Diagrams';
}

export const SHAPE_CATALOG: ShapeCatalogEntry[] = [
  { kind: 'rectangle', label: 'Rectangle', category: 'Basic' },
  { kind: 'rounded-rect', label: 'Rounded Box', category: 'Basic' },
  { kind: 'ellipse', label: 'Circle / Oval', category: 'Basic' },
  { kind: 'triangle', label: 'Triangle', category: 'Basic' },
  { kind: 'right-triangle', label: 'Right Triangle', category: 'Basic' },
  { kind: 'diamond', label: 'Diamond', category: 'Basic' },
  { kind: 'pentagon', label: 'Pentagon', category: 'Polygons' },
  { kind: 'hexagon', label: 'Hexagon', category: 'Polygons' },
  { kind: 'star', label: 'Star', category: 'Polygons' },
  { kind: 'heart', label: 'Heart', category: 'Polygons' },
  { kind: 'callout', label: 'Speech Bubble', category: 'Polygons' },
  { kind: 'line', label: 'Straight Line', category: 'Lines & Diagrams' },
  { kind: 'dashed-line', label: 'Dashed Line', category: 'Lines & Diagrams' },
  { kind: 'arrow', label: 'Arrow', category: 'Lines & Diagrams' },
  { kind: 'double-arrow', label: 'Double Arrow', category: 'Lines & Diagrams' },
  { kind: 'axes', label: 'X/Y Axes', category: 'Lines & Diagrams' },
];

export function getNormalizedBox(shape: Pick<ShapeItem, 'x1' | 'y1' | 'x2' | 'y2'>): {
  x: number;
  y: number;
  w: number;
  h: number;
} {
  const x = Math.min(shape.x1, shape.x2);
  const y = Math.min(shape.y1, shape.y2);
  const w = Math.abs(shape.x2 - shape.x1);
  const h = Math.abs(shape.y2 - shape.y1);
  return { x, y, w, h };
}

export function getPolygonVertices(shape: ShapeItem): Array<{ x: number; y: number }> | null {
  const { x, y, w, h } = getNormalizedBox(shape);
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rx = Math.max(1, w / 2);
  const ry = Math.max(1, h / 2);

  switch (shape.kind) {
    case 'triangle':
      return [
        { x: cx, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ];
    case 'right-triangle':
      return [
        { x, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ];
    case 'diamond':
      return [
        { x: cx, y },
        { x: x + w, y: cy },
        { x: cx, y: y + h },
        { x, y: cy },
      ];
    case 'pentagon':
      return Array.from({ length: 5 }, (_, i) => {
        const angle = -Math.PI / 2 + (i * Math.PI * 2) / 5;
        return { x: cx + Math.cos(angle) * rx, y: cy + Math.sin(angle) * ry };
      });
    case 'hexagon':
      return Array.from({ length: 6 }, (_, i) => {
        const angle = -Math.PI / 2 + (i * Math.PI * 2) / 6;
        return { x: cx + Math.cos(angle) * rx, y: cy + Math.sin(angle) * ry };
      });
    case 'star':
      return Array.from({ length: 10 }, (_, i) => {
        const angle = -Math.PI / 2 + (i * Math.PI) / 5;
        const scale = i % 2 === 0 ? 1 : 0.42;
        return {
          x: cx + Math.cos(angle) * rx * scale,
          y: cy + Math.sin(angle) * ry * scale,
        };
      });
    case 'callout': {
      const bodyH = Math.max(10, h * 0.78);
      const tailX = x + Math.min(w * 0.34, Math.max(18, w * 0.28));
      const tailTipX = x + Math.max(10, w * 0.16);
      const tailStart = x + Math.max(12, w * 0.18);
      return [
        { x, y },
        { x: x + w, y },
        { x: x + w, y: y + bodyH },
        { x: tailX, y: y + bodyH },
        { x: tailTipX, y: y + h },
        { x: tailStart, y: y + bodyH },
        { x, y: y + bodyH },
      ];
    }
    default:
      return null;
  }
}

export function getHeartOutlinePoints(
  x: number,
  y: number,
  w: number,
  h: number,
  steps = 36
): Array<{ x: number; y: number }> {
  const safeW = Math.max(4, w);
  const safeH = Math.max(4, h);
  const raw: Array<{ px: number; py: number }> = [];
  let minPx = Infinity;
  let maxPx = -Infinity;
  let minPy = Infinity;
  let maxPy = -Infinity;

  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const px = 16 * Math.pow(Math.sin(t), 3);
    const py = -(
      13 * Math.cos(t) -
      5 * Math.cos(2 * t) -
      2 * Math.cos(3 * t) -
      Math.cos(4 * t)
    );
    if (px < minPx) minPx = px;
    if (px > maxPx) maxPx = px;
    if (py < minPy) minPy = py;
    if (py > maxPy) maxPy = py;
    raw.push({ px, py });
  }

  const spanX = Math.max(1, maxPx - minPx);
  const spanY = Math.max(1, maxPy - minPy);
  return raw.map(({ px, py }) => ({
    x: x + ((px - minPx) / spanX) * safeW,
    y: y + ((py - minPy) / spanY) * safeH,
  }));
}
