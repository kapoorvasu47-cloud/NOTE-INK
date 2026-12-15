import test from 'node:test';
import assert from 'node:assert/strict';
import { buildInkCursorCss } from './inkCursor';

test('buildInkCursorCss generates centered SVG dot cursors for writing tools', () => {
  const penCursor = buildInkCursorCss('pen', '#2563EB', 3.5, 18, 1);
  assert.ok(penCursor && penCursor.includes('data:image/svg+xml'));
  assert.ok(penCursor.includes('16 16'));
  assert.ok(penCursor.includes(encodeURIComponent('#2563EB')));

  const microPen1000 = buildInkCursorCss('pen', '#1E293B', 0.2, 18, 10);
  assert.ok(microPen1000 && microPen1000.includes('16 16'));

  const eraserCursor = buildInkCursorCss('eraser', '#1E293B', 3.5, 18, 1);
  assert.ok(eraserCursor && eraserCursor.includes('data:image/svg+xml'));

  assert.equal(buildInkCursorCss('pan', '#1E293B', 3.5, 18, 1), undefined);
  assert.equal(buildInkCursorCss('text', '#1E293B', 3.5, 18, 1), undefined);
});
