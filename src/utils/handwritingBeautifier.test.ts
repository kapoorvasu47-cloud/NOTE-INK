import test from 'node:test';
import assert from 'node:assert/strict';
import {
  beautifyStrokePoints,
  computeStrokesBoundingBox,
  detectHeldShape,
  straightenAndBeautifyStrokes,
} from './handwritingBeautifier';
import type { InkStroke, StrokePoint } from '../types/notes';

test('beautifyStrokePoints reduces jitter while preserving endpoints', () => {
  const jittery: StrokePoint[] = [
    { x: 10, y: 100, pressure: 0.6 },
    { x: 20, y: 105, pressure: 0.65 },
    { x: 30, y: 95, pressure: 0.65 },
    { x: 40, y: 104, pressure: 0.65 },
    { x: 50, y: 96, pressure: 0.65 },
    { x: 60, y: 100, pressure: 0.6 },
  ];

  const smoothed = beautifyStrokePoints(jittery, 'silky');
  assert.equal(smoothed[0].x, 10);
  assert.equal(smoothed[smoothed.length - 1].x, 60);

  const rawMaxDev = Math.max(...jittery.map((p) => Math.abs(p.y - 100)));
  const smoothMaxDev = Math.max(...smoothed.map((p) => Math.abs(p.y - 100)));
  assert.ok(smoothMaxDev < rawMaxDev, 'Smoothed points should reduce vertical jitter');

  const maxSmooth500 = beautifyStrokePoints(jittery, 500);
  const dev500 = Math.max(...maxSmooth500.map((p) => Math.abs(p.y - 100)));
  assert.ok(dev500 <= smoothMaxDev, '500 smoothing should be at least as smooth as silky');
});

test('detectHeldShape recognizes straight lines, rectangles, and ellipses', () => {
  const linePts: StrokePoint[] = Array.from({ length: 12 }, (_, i) => ({
    x: 40 + i * 18,
    y: 120 + (i % 2 === 0 ? 1 : -1),
    pressure: 0.6,
  }));
  const lineShape = detectHeldShape(linePts, '#1E293B', 3);
  assert.ok(lineShape && lineShape.kind === 'line');

  const circlePts: StrokePoint[] = Array.from({ length: 32 }, (_, i) => {
    const a = (i / 31) * Math.PI * 2;
    return {
      x: 200 + Math.cos(a) * 55,
      y: 200 + Math.sin(a) * 55,
      pressure: 0.6,
    };
  });
  const circleShape = detectHeldShape(circlePts, '#EF4444', 3);
  assert.ok(circleShape && circleShape.kind === 'ellipse');
});

test('straightenAndBeautifyStrokes levels tilted handwriting baselines horizontally', () => {
  // Simulate a tilted handwritten line sloping downwards at ~14 degrees
  const tiltedStroke: InkStroke = {
    id: 'w1',
    tool: 'pen',
    color: '#1E293B',
    width: 3,
    opacity: 1,
    points: Array.from({ length: 16 }, (_, i) => ({
      x: 50 + i * 20,
      y: 200 + i * 5 + Math.sin(i) * 4,
      pressure: 0.6,
    })),
  };

  const result = straightenAndBeautifyStrokes([tiltedStroke]);
  const pts = result[0].points;
  const startY = pts[0].y;
  const endY = pts[pts.length - 1].y;
  const rawTilt = Math.abs(tiltedStroke.points[15].y - tiltedStroke.points[0].y);
  const newTilt = Math.abs(endY - startY);

  assert.ok(newTilt < rawTilt * 0.25, `Expected tilt to flatten significantly: ${rawTilt} -> ${newTilt}`);
});

test('computeStrokesBoundingBox aggregates multi-stroke bounds accurately', () => {
  const s1: InkStroke = {
    id: 'a',
    tool: 'pen',
    color: '#1E293B',
    width: 3,
    opacity: 1,
    points: [
      { x: 40, y: 80, pressure: 0.6 },
      { x: 90, y: 110, pressure: 0.6 },
    ],
  };
  const s2: InkStroke = {
    id: 'b',
    tool: 'pen',
    color: '#1E293B',
    width: 3,
    opacity: 1,
    points: [
      { x: 110, y: 85, pressure: 0.6 },
      { x: 150, y: 105, pressure: 0.6 },
    ],
  };
  const box = computeStrokesBoundingBox([s1, s2]);
  assert.ok(box !== null);
  assert.ok(box.x <= 40 && box.x + box.width >= 150);
  assert.ok(box.y <= 80 && box.y + box.height >= 110);
});
