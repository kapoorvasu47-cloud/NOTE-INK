import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampDockCoordinates,
  getDockedCoordinates,
  resolveDockPlacement,
} from './toolDock.ts';

const vert = { width: 56, height: 420 };
const horiz = { width: 460, height: 56 };
const bounds = { width: 1200, height: 800, leftInset: 0, topInset: 0 };

test('resolveDockPlacement snaps horizontally when dragged near top or bottom', () => {
  const topSnap = resolveDockPlacement(600, 32, vert, horiz, bounds, 'vertical');
  assert.equal(topSnap.edge, 'top');
  assert.equal(topSnap.orientation, 'horizontal');
  assert.equal(topSnap.y, 14);

  const bottomSnap = resolveDockPlacement(600, 775, vert, horiz, bounds, 'vertical');
  assert.equal(bottomSnap.edge, 'bottom');
  assert.equal(bottomSnap.orientation, 'horizontal');
  assert.equal(bottomSnap.y, 800 - 56 - 14);
});

test('resolveDockPlacement snaps vertically when dragged near left or right', () => {
  const leftSnap = resolveDockPlacement(28, 360, vert, horiz, bounds, 'horizontal');
  assert.equal(leftSnap.edge, 'left');
  assert.equal(leftSnap.orientation, 'vertical');
  assert.equal(leftSnap.x, 14);

  const rightSnap = resolveDockPlacement(1172, 360, vert, horiz, bounds, 'horizontal');
  assert.equal(rightSnap.edge, 'right');
  assert.equal(rightSnap.orientation, 'vertical');
  assert.equal(rightSnap.x, 1200 - 56 - 14);
});

test('resolveDockPlacement keeps floating coordinates in center area and clamps safely', () => {
  const floating = resolveDockPlacement(520, 340, vert, horiz, bounds, 'vertical');
  assert.equal(floating.edge, 'float');
  assert.equal(floating.orientation, 'vertical');

  const clamped = clampDockCoordinates(-50, 9999, vert.width, vert.height, bounds);
  assert.equal(clamped.x, 14);
  assert.equal(clamped.y, 800 - 420 - 14);
});

test('getDockedCoordinates respects leftInset when sidebar is open', () => {
  const withSidebar = { width: 1200, height: 800, leftInset: 208, topInset: 0 };
  const coords = getDockedCoordinates(
    { edge: 'left', orientation: 'vertical', x: 14, y: 120 },
    vert,
    withSidebar
  );
  assert.equal(coords.x, 208 + 14);
});
