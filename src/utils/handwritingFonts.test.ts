import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_HANDWRITING_FONT,
  HANDWRITING_FONTS,
  MIN_READABLE_FONT_SIZE,
  clampTextFontSize,
  computeNeatTextPlacement,
  getFontCssFamily,
} from './handwritingFonts';

test('HANDWRITING_FONTS exposes curated handwriting fonts and valid CSS stacks', () => {
  assert.ok(HANDWRITING_FONTS.length >= 4);
  for (const font of HANDWRITING_FONTS) {
    assert.ok(font.cssFamily.length > 0);
    assert.equal(getFontCssFamily(font.id), font.cssFamily);
  }
  assert.equal(getFontCssFamily(undefined), getFontCssFamily(DEFAULT_HANDWRITING_FONT));
});

test('computeNeatTextPlacement guarantees legible minimum size even for small handwriting', () => {
  const tinyBounds = { x: 100, y: 200, width: 85, height: 14 };
  const placedTiny = computeNeatTextPlacement(tinyBounds, 1, 'kalam');
  assert.ok(
    placedTiny.fontSize >= MIN_READABLE_FONT_SIZE,
    `Expected readable font size >= ${MIN_READABLE_FONT_SIZE}, got ${placedTiny.fontSize}`
  );

  const largeBounds = { x: 80, y: 120, width: 280, height: 48 };
  const placedLarge = computeNeatTextPlacement(largeBounds, 1, 'caveat');
  assert.ok(placedLarge.fontSize >= 32 && placedLarge.fontSize <= 54);
});

test('clampTextFontSize keeps sizes within usable bounds', () => {
  assert.equal(clampTextFontSize(8), 14);
  assert.equal(clampTextFontSize(120), 64);
  assert.equal(clampTextFontSize(26.4), 26);
});
