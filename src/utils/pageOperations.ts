import type { PageData } from '../types/notes';
import { createId } from './inkGeometry';

export function clonePageForCopy(page: PageData): PageData {
  return {
    ...page,
    id: createId('page'),
    bookmarked: false,
    outlineTitle: undefined,
    strokes: page.strokes.map((s) => ({
      ...s,
      id: createId('stroke'),
      points: s.points.map((pt) => ({ ...pt })),
    })),
    shapes: page.shapes.map((sh) => ({
      ...sh,
      id: createId('shape'),
    })),
    texts: page.texts.map((t) => ({
      ...t,
      id: createId('txt'),
    })),
    images: page.images.map((im) => ({
      ...im,
      id: createId('img'),
    })),
  };
}

export function rotatePage90(page: PageData, direction: 'cw' | 'ccw' = 'cw'): PageData {
  const oldW = page.width;
  const oldH = page.height;

  const transformPoint = (x: number, y: number): { x: number; y: number } => {
    if (direction === 'cw') {
      return { x: oldH - y, y: x };
    }
    return { x: y, y: oldW - x };
  };

  return {
    ...page,
    width: oldH,
    height: oldW,
    strokes: page.strokes.map((s) => ({
      ...s,
      points: s.points.map((pt) => {
        const next = transformPoint(pt.x, pt.y);
        return { x: next.x, y: next.y, pressure: pt.pressure };
      }),
    })),
    shapes: page.shapes.map((sh) => {
      const p1 = transformPoint(sh.x1, sh.y1);
      const p2 = transformPoint(sh.x2, sh.y2);
      return {
        ...sh,
        x1: p1.x,
        y1: p1.y,
        x2: p2.x,
        y2: p2.y,
      };
    }),
    texts: page.texts.map((t) => {
      const next = transformPoint(t.x, t.y);
      return {
        ...t,
        x: next.x,
        y: next.y,
      };
    }),
    images: page.images.map((im) => {
      const topLeft =
        direction === 'cw'
          ? transformPoint(im.x, im.y + im.height)
          : transformPoint(im.x + im.width, im.y);
      return {
        ...im,
        x: topLeft.x,
        y: topLeft.y,
        width: im.height,
        height: im.width,
      };
    }),
  };
}

export function snapValueToGrid(value: number, step = 12): number {
  return Math.round(value / step) * step;
}
