import test from 'node:test';
import assert from 'node:assert/strict';
import type { PageData } from '../types/notes';
import { clonePageForCopy, rotatePage90, snapValueToGrid } from './pageOperations.ts';

const samplePage: PageData = {
  id: 'page_1',
  width: 800,
  height: 1000,
  paperStyle: 'cream-grid',
  bookmarked: true,
  outlineTitle: 'Lecture 1',
  strokes: [
    {
      id: 'st_1',
      tool: 'pen',
      color: '#1E293B',
      width: 3,
      opacity: 1,
      points: [
        { x: 100, y: 200, pressure: 0.6 },
        { x: 150, y: 250, pressure: 0.7 },
      ],
    },
  ],
  shapes: [
    { id: 'sh_1', kind: 'line', color: '#2563EB', width: 2, x1: 50, y1: 100, x2: 150, y2: 100 },
  ],
  texts: [{ id: 'tx_1', x: 80, y: 120, text: 'Note', color: '#1E293B', fontSize: 16 }],
  images: [],
};

test('clonePageForCopy generates new IDs without mutating original', () => {
  const copy = clonePageForCopy(samplePage);
  assert.notEqual(copy.id, samplePage.id);
  assert.notEqual(copy.strokes[0].id, samplePage.strokes[0].id);
  assert.equal(copy.strokes[0].points[0].x, 100);
  assert.equal(copy.bookmarked, false);
});

test('rotatePage90 swaps dimensions and transforms coordinates cleanly', () => {
  const rotatedCw = rotatePage90(samplePage, 'cw');
  assert.equal(rotatedCw.width, 1000);
  assert.equal(rotatedCw.height, 800);
  assert.equal(rotatedCw.strokes[0].points[0].x, 800);
  assert.equal(rotatedCw.strokes[0].points[0].y, 100);

  const rotatedBack = rotatePage90(rotatedCw, 'ccw');
  assert.equal(rotatedBack.width, 800);
  assert.equal(rotatedBack.height, 1000);
  assert.equal(rotatedBack.strokes[0].points[0].x, 100);
  assert.equal(rotatedBack.strokes[0].points[0].y, 200);
});

test('snapValueToGrid snaps coordinates to nearest alignment step', () => {
  assert.equal(snapValueToGrid(29, 12), 24);
  assert.equal(snapValueToGrid(31, 12), 36);
});
