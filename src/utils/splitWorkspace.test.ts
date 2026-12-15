import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SPLIT_RATIO,
  MAX_SPLIT_RATIO,
  MIN_SPLIT_RATIO,
  addPdfToSplitList,
  clampSplitRatio,
  computeSplitRatioFromPointer,
  removePdfFromSplitList,
} from './splitWorkspace';

test('clampSplitRatio clamps bounds cleanly and handles invalid numbers', () => {
  assert.equal(clampSplitRatio(0.5), 0.5);
  assert.equal(clampSplitRatio(0.05), MIN_SPLIT_RATIO);
  assert.equal(clampSplitRatio(0.95), MAX_SPLIT_RATIO);
  assert.equal(clampSplitRatio(Number.NaN), DEFAULT_SPLIT_RATIO);
});

test('computeSplitRatioFromPointer computes exact PDF fraction on left or right side', () => {
  // Container from x=100..1100 (width 1000)
  assert.equal(computeSplitRatioFromPointer(600, 100, 1000, 'left'), 0.5);
  assert.equal(computeSplitRatioFromPointer(400, 100, 1000, 'left'), 0.3);
  assert.equal(computeSplitRatioFromPointer(400, 100, 1000, 'right'), 0.7);
  assert.equal(computeSplitRatioFromPointer(950, 100, 1000, 'left'), MAX_SPLIT_RATIO);
  assert.equal(computeSplitRatioFromPointer(150, 100, 1000, 'left'), MIN_SPLIT_RATIO);
});

test('addPdfToSplitList appends unique PDFs up to 2, 3, or more without duplicating', () => {
  let ids: string[] = [];
  ids = addPdfToSplitList(ids, 'pdf_1');
  ids = addPdfToSplitList(ids, 'pdf_2');
  ids = addPdfToSplitList(ids, 'pdf_3');
  ids = addPdfToSplitList(ids, 'pdf_2');
  assert.deepEqual(ids, ['pdf_1', 'pdf_2', 'pdf_3']);
});

test('removePdfFromSplitList picks a clean fallback active PDF tab', () => {
  const res1 = removePdfFromSplitList(['pdf_1', 'pdf_2', 'pdf_3'], 'pdf_2', 'pdf_2');
  assert.deepEqual(res1.nextIds, ['pdf_1', 'pdf_3']);
  assert.equal(res1.nextActiveId, 'pdf_1');

  const res2 = removePdfFromSplitList(['pdf_1', 'pdf_2', 'pdf_3'], 'pdf_3', 'pdf_1');
  assert.deepEqual(res2.nextIds, ['pdf_2', 'pdf_3']);
  assert.equal(res2.nextActiveId, 'pdf_3');

  const res3 = removePdfFromSplitList(['pdf_1'], 'pdf_1', 'pdf_1');
  assert.deepEqual(res3.nextIds, []);
  assert.equal(res3.nextActiveId, '');
});
