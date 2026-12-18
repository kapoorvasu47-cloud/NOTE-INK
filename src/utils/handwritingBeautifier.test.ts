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

test('detectHeldShape recognizes deliberate lines, rectangles, triangles, and ellipses', () => {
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

  // Deliberate closed rectangle
  const rectPts: StrokePoint[] = [];
  const sampleEdge = (x1: number, y1: number, x2: number, y2: number, n = 10) => {
    for (let i = 0; i < n; i++) {
      const t = i / n;
      rectPts.push({ x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t, pressure: 0.6 });
    }
  };
  sampleEdge(100, 100, 220, 100);
  sampleEdge(220, 100, 220, 180);
  sampleEdge(220, 180, 100, 180);
  sampleEdge(100, 180, 100, 100);
  rectPts.push({ x: 100, y: 100, pressure: 0.6 });
  const rectShape = detectHeldShape(rectPts, '#1E293B', 3);
  assert.ok(rectShape && rectShape.kind === 'rectangle');

  // Deliberate closed triangle
  const triPts: StrokePoint[] = [];
  const sampleTri = (x1: number, y1: number, x2: number, y2: number, n = 12) => {
    for (let i = 0; i < n; i++) {
      const t = i / n;
      triPts.push({ x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t, pressure: 0.6 });
    }
  };
  sampleTri(200, 100, 260, 200);
  sampleTri(260, 200, 140, 200);
  sampleTri(140, 200, 200, 100);
  triPts.push({ x: 200, y: 100, pressure: 0.6 });
  const triShape = detectHeldShape(triPts, '#2563EB', 3);
  assert.ok(triShape && triShape.kind === 'triangle');
});

test('detectHeldShape NEVER turns handwritten letters (P, p, D, small o, short l) into shapes', () => {
  // Capital 'P': vertical stem + upper loop (previously turned into a triangle!)
  const letterP: StrokePoint[] = [];
  for (let i = 0; i <= 10; i++) {
    letterP.push({ x: 100, y: 150 - i * 5, pressure: 0.6 });
  }
  for (let i = 0; i <= 14; i++) {
    const a = -Math.PI / 2 + (i / 14) * Math.PI;
    letterP.push({
      x: 100 + Math.cos(a) * 24,
      y: 114 + Math.sin(a) * 14,
      pressure: 0.6,
    });
  }
  assert.equal(detectHeldShape(letterP, '#1E293B', 3), null);

  // Larger sloppy 'P' loop drawn with a slight return stroke (still not a triangle)
  const bigP: StrokePoint[] = [];
  for (let i = 0; i <= 12; i++) {
    bigP.push({ x: 100, y: 200 - i * 7.5, pressure: 0.6 });
  }
  for (let i = 0; i <= 16; i++) {
    const a = -Math.PI / 2 + (i / 16) * Math.PI;
    bigP.push({
      x: 100 + Math.cos(a) * 42,
      y: 132 + Math.sin(a) * 24,
      pressure: 0.6,
    });
  }
  for (let i = 0; i <= 6; i++) {
    bigP.push({ x: 100, y: 156 + (i / 6) * 42, pressure: 0.6 });
  }
  assert.equal(detectHeldShape(bigP, '#1E293B', 3), null);

  // Small handwritten 'o' (normal writing height ~28px)
  const smallO: StrokePoint[] = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 23) * Math.PI * 2;
    return {
      x: 140 + Math.cos(a) * 14,
      y: 140 + Math.sin(a) * 14,
      pressure: 0.6,
    };
  });
  assert.equal(detectHeldShape(smallO, '#1E293B', 3), null);

  // Short vertical 'l' stroke (~42px)
  const shortL: StrokePoint[] = Array.from({ length: 10 }, (_, i) => ({
    x: 100,
    y: 100 + i * 4.5,
    pressure: 0.6,
  }));
  assert.equal(detectHeldShape(shortL, '#1E293B', 3), null);

  // Handwritten 'D' shape (open or medium height)
  const letterD: StrokePoint[] = [];
  for (let i = 0; i <= 10; i++) letterD.push({ x: 100, y: 145 - i * 4.5, pressure: 0.6 });
  for (let i = 0; i <= 14; i++) {
    const a = -Math.PI / 2 + (i / 14) * Math.PI;
    letterD.push({ x: 100 + Math.cos(a) * 26, y: 122 + Math.sin(a) * 22, pressure: 0.6 });
  }
  assert.equal(detectHeldShape(letterD, '#1E293B', 3), null);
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
