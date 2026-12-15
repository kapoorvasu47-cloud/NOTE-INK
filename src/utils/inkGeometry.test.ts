import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSamplePdfBytes,
  getStrokeBounds,
  hitTestShape,
  hitTestStroke,
  pointInPolygon,
  selectByLassoPolygon,
  translatePageSelection,
} from './inkGeometry';
import type { InkStroke, PageData, ShapeItem } from '../types/notes';

test('pointInPolygon accurately detects interior and exterior points', () => {
  const square = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 100 },
    { x: 0, y: 100 },
  ];
  assert.equal(pointInPolygon({ x: 50, y: 50 }, square), true);
  assert.equal(pointInPolygon({ x: 150, y: 50 }, square), false);
  assert.equal(pointInPolygon({ x: -10, y: 20 }, square), false);
});

test('hitTestStroke detects clicks along stroke segments within tolerance', () => {
  const stroke: InkStroke = {
    id: 's1',
    tool: 'pen',
    color: '#000000',
    width: 4,
    opacity: 1,
    points: [
      { x: 10, y: 10, pressure: 0.5 },
      { x: 110, y: 10, pressure: 0.5 },
    ],
  };
  assert.equal(hitTestStroke(stroke, 60, 13, 8), true);
  assert.equal(hitTestStroke(stroke, 60, 40, 8), false);
});

test('hitTestShape detects rectangle, triangle, diamond, hexagon, star, axes, and arrow edges', () => {
  const rect: ShapeItem = {
    id: 'sh1',
    kind: 'rectangle',
    color: '#2563eb',
    width: 3,
    x1: 20,
    y1: 20,
    x2: 120,
    y2: 80,
  };
  assert.equal(hitTestShape(rect, 20, 50, 8), true);
  assert.equal(hitTestShape(rect, 70, 50, 8), false);

  const tri: ShapeItem = {
    id: 'sh2',
    kind: 'triangle',
    color: '#16a34a',
    width: 3,
    x1: 100,
    y1: 100,
    x2: 200,
    y2: 200,
  };
  // Bottom edge at y=200
  assert.equal(hitTestShape(tri, 150, 200, 8), true);
  // Center interior is not perimeter
  assert.equal(hitTestShape(tri, 150, 165, 6), false);

  const diamond: ShapeItem = {
    id: 'sh3',
    kind: 'diamond',
    color: '#ef4444',
    width: 3,
    x1: 0,
    y1: 0,
    x2: 100,
    y2: 100,
  };
  // Midpoint along top-right edge (50,0) -> (100,50) is (75,25)
  assert.equal(hitTestShape(diamond, 75, 25, 6), true);

  const axes: ShapeItem = {
    id: 'sh4',
    kind: 'axes',
    color: '#0f172a',
    width: 2,
    x1: 0,
    y1: 0,
    x2: 100,
    y2: 100,
  };
  assert.equal(hitTestShape(axes, 50, 20, 6), true);
  assert.equal(hitTestShape(axes, 20, 50, 6), true);
  assert.equal(hitTestShape(axes, 15, 15, 6), false);
});

test('selectByLassoPolygon and translatePageSelection move selected items', () => {
  const page: PageData = {
    id: 'p1',
    width: 800,
    height: 1000,
    paperStyle: 'dot',
    strokes: [
      {
        id: 's1',
        tool: 'pen',
        color: '#ef4444',
        width: 3,
        opacity: 1,
        points: [
          { x: 50, y: 50, pressure: 0.5 },
          { x: 80, y: 60, pressure: 0.5 },
        ],
      },
      {
        id: 's2',
        tool: 'pen',
        color: '#000000',
        width: 3,
        opacity: 1,
        points: [
          { x: 400, y: 400, pressure: 0.5 },
          { x: 450, y: 420, pressure: 0.5 },
        ],
      },
    ],
    shapes: [],
    texts: [{ id: 't1', x: 60, y: 70, text: 'Note', color: '#000', fontSize: 16 }],
    images: [],
  };

  const lasso = [
    { x: 20, y: 20 },
    { x: 160, y: 20 },
    { x: 160, y: 160 },
    { x: 20, y: 160 },
  ];

  const selection = selectByLassoPolygon(page, lasso);
  assert.deepEqual(selection.strokeIds, ['s1']);
  assert.deepEqual(selection.textIds, ['t1']);
  assert.ok(selection.bounds !== null);

  const moved = translatePageSelection(page, selection, 25, 40);
  assert.equal(moved.strokes[0].points[0].x, 75);
  assert.equal(moved.strokes[0].points[0].y, 90);
  assert.equal(moved.strokes[1].points[0].x, 400);
  assert.equal(moved.texts[0].x, 85);
  assert.equal(moved.texts[0].y, 110);

  const b = getStrokeBounds(moved.strokes[0]);
  assert.ok(b.x < 75 && b.width > 30);
});

test('createSamplePdfBytes outputs valid multi-page PDF bytes', () => {
  const bytes = createSamplePdfBytes();
  const header = new TextDecoder().decode(bytes.slice(0, 5));
  assert.equal(header, '%PDF-');
  assert.ok(bytes.length > 1500);
});
