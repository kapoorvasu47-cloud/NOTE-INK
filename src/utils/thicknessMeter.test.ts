import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_THICKNESS,
  MIN_THICKNESS,
  THICKNESS_LEVELS,
  formatThickness,
  levelToThickness,
  stepThicknessLevel,
  thicknessToLevel,
} from './thicknessMeter';

test('thicknessMeter spans 200 levels from 0.2px (1000% micro pen) to 100px (max marker)', () => {
  assert.equal(THICKNESS_LEVELS, 200);
  assert.equal(levelToThickness(1), MIN_THICKNESS);
  assert.equal(levelToThickness(1) * 10, 2); // 2px apparent width at 1000% zoom
  assert.equal(levelToThickness(200), MAX_THICKNESS);
});

test('all 200 thickness levels are strictly increasing and invertible', () => {
  let prev = 0;
  for (let lv = 1; lv <= THICKNESS_LEVELS; lv++) {
    const w = levelToThickness(lv);
    assert.ok(w > prev, `expected level ${lv} (${w}) > previous (${prev})`);
    assert.equal(thicknessToLevel(w), lv, `expected round-trip level ${lv} for width ${w}`);
    prev = w;
  }
});

test('stepThicknessLevel increments and decrements cleanly across bounds', () => {
  const up = stepThicknessLevel(MIN_THICKNESS, 1);
  assert.ok(up > MIN_THICKNESS);
  assert.equal(thicknessToLevel(up), 2);

  assert.equal(stepThicknessLevel(MIN_THICKNESS, -1), MIN_THICKNESS);
  assert.equal(stepThicknessLevel(MAX_THICKNESS, 1), MAX_THICKNESS);

  const downFromMax = stepThicknessLevel(MAX_THICKNESS, -1);
  assert.equal(thicknessToLevel(downFromMax), 199);
});

test('formatThickness renders clean readable precision', () => {
  assert.equal(formatThickness(0.2), '0.20');
  assert.equal(formatThickness(3.5), '3.5');
  assert.equal(formatThickness(100), '100');
});
