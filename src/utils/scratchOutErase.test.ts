import test from 'node:test';
import assert from 'node:assert/strict';
import type { PageData, StrokePoint } from '../types/notes';
import { applyScratchOutErase, detectScratchOutGesture } from './scratchOutErase';

function makePts(coords: Array<[number, number]>): StrokePoint[] {
  return coords.map(([x, y]) => ({ x, y, pressure: 0.6 }));
}

function makeBasePage(): PageData {
  return {
    id: 'page_1',
    width: 816,
    height: 1056,
    paperStyle: 'cream-grid',
    strokes: [
      {
        id: 'stroke_left',
        tool: 'pen',
        color: '#1E293B',
        width: 3,
        opacity: 1,
        points: makePts([
          [60, 120],
          [80, 120],
          [100, 120],
          [120, 120],
        ]),
      },
      {
        id: 'stroke_target',
        tool: 'pen',
        color: '#1E293B',
        width: 3,
        opacity: 1,
        points: makePts([
          [200, 120],
          [225, 120],
          [250, 120],
          [275, 120],
        ]),
      },
      {
        id: 'stroke_long_line',
        tool: 'pen',
        color: '#1E293B',
        width: 3,
        opacity: 1,
        points: makePts([
          [60, 260],
          [120, 260],
          [180, 260],
          [240, 260],
          [300, 260],
          [360, 260],
          [420, 260],
        ]),
      },
    ],
    shapes: [
      {
        id: 'shape_target',
        kind: 'rectangle',
        color: '#1E293B',
        width: 3,
        x1: 200,
        y1: 350,
        x2: 280,
        y2: 410,
      },
      {
        id: 'shape_far',
        kind: 'ellipse',
        color: '#1E293B',
        width: 3,
        x1: 500,
        y1: 350,
        x2: 580,
        y2: 410,
      },
    ],
    texts: [
      {
        id: 'text_multi',
        x: 100,
        y: 500,
        text: 'Keep top line\nErase middle line\nKeep bottom line',
        color: '#1E293B',
        fontSize: 24,
        fontFamily: 'kalam',
      },
    ],
    images: [],
  };
}

test('detectScratchOutGesture ignores normal handwriting like cursive hello, minimum, and W', () => {
  const straight = makePts([
    [50, 50],
    [120, 50],
    [190, 50],
  ]);
  assert.equal(detectScratchOutGesture(straight), null);

  const letterW = makePts([
    [100, 100],
    [112, 136],
    [124, 108],
    [136, 136],
    [148, 100],
  ]);
  assert.equal(detectScratchOutGesture(letterW), null);

  // Cursive "hello" with tall ascender loops (h, e, l, l, o) slanted slightly right
  const cursiveHello = makePts([
    [180, 132],
    [182, 92],
    [184, 132],
    [192, 114],
    [202, 132],
    // e loop
    [214, 122],
    [224, 114],
    [212, 114],
    [214, 128],
    [228, 130],
    // l loop
    [244, 90],
    [236, 94],
    [238, 130],
    [252, 130],
    // l loop
    [268, 90],
    [260, 94],
    [262, 130],
    [276, 130],
    // o loop
    [292, 114],
    [282, 120],
    [286, 132],
    [298, 124],
    [306, 122],
  ]);
  assert.equal(detectScratchOutGesture(cursiveHello), null);

  // Fast cursive "minimum"
  const cursiveMinimum: StrokePoint[] = [];
  for (let i = 0; i <= 48; i++) {
    const t = i / 48;
    const x = 180 + t * 140;
    const y = 120 + Math.sin(t * Math.PI * 10) * 10;
    cursiveMinimum.push({ x, y, pressure: 0.6 });
  }
  assert.equal(detectScratchOutGesture(cursiveMinimum), null);

  // Single quick wave should not erase
  const singleWave = makePts([
    [200, 110],
    [240, 130],
    [210, 130],
    [250, 110],
  ]);
  assert.equal(detectScratchOutGesture(singleWave), null);
});

test('detectScratchOutGesture detects dense multi-pass back-and-forth scribble motion', () => {
  const scribble = makePts([
    [195, 102],
    [280, 108],
    [195, 114],
    [280, 120],
    [195, 126],
    [280, 132],
    [195, 138],
    [280, 144],
    [195, 148],
  ]);
  const detected = detectScratchOutGesture(scribble);
  assert.ok(detected !== null);
  assert.ok(detected.reversals >= 7);
});

test('applyScratchOutErase erases ONLY the crossed-out stroke and leaves nearby strokes intact', () => {
  const page = makeBasePage();
  const scribbleOverTarget = makePts([
    [195, 102],
    [280, 108],
    [195, 114],
    [280, 120],
    [195, 126],
    [280, 132],
    [195, 138],
    [280, 144],
    [195, 148],
  ]);

  const result = applyScratchOutErase(page, scribbleOverTarget);
  assert.equal(result.triggered, true);
  assert.equal(result.erasedStrokeCount, 1);

  const ids = result.nextPage.strokes.map((s) => s.id);
  assert.ok(ids.includes('stroke_left'));
  assert.ok(!ids.includes('stroke_target'));
  assert.ok(ids.includes('stroke_long_line'));
});

test('applyScratchOutErase splits a long line so only the scribbled middle region disappears', () => {
  const page = makeBasePage();
  const scribbleMiddleOfLongLine = makePts([
    [210, 242],
    [270, 248],
    [210, 255],
    [270, 262],
    [210, 269],
    [270, 275],
    [210, 281],
    [270, 286],
    [210, 290],
  ]);

  const result = applyScratchOutErase(page, scribbleMiddleOfLongLine);
  assert.equal(result.triggered, true);

  const parts = result.nextPage.strokes.filter(
    (s) => s.id === 'stroke_long_line' || s.points[0].y === 260
  );
  assert.equal(parts.length, 2);
  assert.ok(parts[0].points[parts[0].points.length - 1].x <= 195);
  assert.ok(parts[1].points[0].x >= 285);
});

test('applyScratchOutErase erases overlapped shape and crossed-out line of multi-line text only', () => {
  const page = makeBasePage();
  const scribbleShape = makePts([
    [195, 345],
    [285, 353],
    [195, 363],
    [285, 373],
    [195, 383],
    [285, 395],
    [195, 405],
    [285, 415],
    [195, 418],
  ]);
  const shapeRes = applyScratchOutErase(page, scribbleShape);
  assert.equal(shapeRes.triggered, true);
  assert.equal(shapeRes.erasedShapeCount, 1);
  assert.deepEqual(
    shapeRes.nextPage.shapes.map((s) => s.id),
    ['shape_far']
  );

  // Multi-line text: line 2 sits around y = 500 + 24*1.32 = 531.68 .. 563.36
  const scribbleMiddleTextLine = makePts([
    [110, 535],
    [260, 539],
    [110, 544],
    [260, 549],
    [110, 554],
    [260, 558],
    [110, 561],
    [260, 564],
    [110, 567],
  ]);
  const textRes = applyScratchOutErase(page, scribbleMiddleTextLine);
  assert.equal(textRes.triggered, true);
  assert.equal(textRes.erasedTextCount, 1);
  assert.equal(textRes.nextPage.texts.length, 1);
  assert.equal(textRes.nextPage.texts[0].text, 'Keep top line\nKeep bottom line');
});

test('applyScratchOutErase does not trigger when scribbling on empty paper', () => {
  const page = makeBasePage();
  const scribbleEmpty = makePts([
    [500, 700],
    [580, 705],
    [500, 712],
    [580, 719],
    [500, 726],
    [580, 734],
    [500, 741],
    [580, 748],
    [500, 754],
  ]);

  const result = applyScratchOutErase(page, scribbleEmpty);
  assert.equal(result.triggered, false);
  assert.equal(result.nextPage, page);
});

test('applyScratchOutErase detects heavy back-and-forth diagonal cross-out scrub over a word', () => {
  const page = makeBasePage();
  const crossOutPts = makePts([
    [195, 145],
    [245, 92],
    [200, 146],
    [255, 92],
    [205, 148],
    [265, 92],
    [215, 148],
    [275, 92],
    [225, 148],
    [285, 92],
  ]);

  const detected = detectScratchOutGesture(crossOutPts);
  assert.ok(detected !== null);

  const result = applyScratchOutErase(page, crossOutPts);
  assert.equal(result.triggered, true);
  assert.ok(!result.nextPage.strokes.some((s) => s.id === 'stroke_target'));
  assert.ok(result.nextPage.strokes.some((s) => s.id === 'stroke_left'));
});

test('detectScratchOutGesture never triggers on fast cursive "hello whats up" phrase', () => {
  const cursivePhrase: StrokePoint[] = [];
  // Simulate 14 cursive letters ("hello whats up") progressing left-to-right with loops, ascenders, and backward curves
  for (let i = 0; i <= 140; i++) {
    const t = i / 140;
    const loopX = Math.sin(t * Math.PI * 28) * 7;
    const x = 60 + t * 360 + loopX;
    const ascender = i % 20 < 8 ? 22 : 11;
    const y = 120 + Math.sin(t * Math.PI * 28) * ascender;
    cursivePhrase.push({ x, y, pressure: 0.6 });
  }
  assert.equal(detectScratchOutGesture(cursivePhrase), null);
});

test('applyScratchOutErase detects dense multi-loop circling (6-12 loops) over a word or line', () => {
  const page = makeBasePage();
  const circleLoops: StrokePoint[] = [];
  const totalSteps = 140;
  for (let i = 0; i <= totalSteps; i++) {
    const angle = (i / totalSteps) * Math.PI * 2 * 7; // 7 continuous loops around stroke_target
    const x = 238 + Math.cos(angle) * 44;
    const y = 120 + Math.sin(angle) * 20;
    circleLoops.push({ x, y, pressure: 0.65 });
  }

  const detected = detectScratchOutGesture(circleLoops);
  assert.ok(detected !== null);

  const result = applyScratchOutErase(page, circleLoops);
  assert.equal(result.triggered, true);
  assert.ok(!result.nextPage.strokes.some((s) => s.id === 'stroke_target'));
  assert.ok(result.nextPage.strokes.some((s) => s.id === 'stroke_left'));
});


