const { test } = require('node:test');
const assert = require('node:assert/strict');
const core = require('./core.js');

test('a fresh challenge distinguishes unlogged habits from missed habits', () => {
  const state = core.initialState();
  assert.equal(core.validState(state), true);
  assert.deepEqual(core.dayStats(state, 1), { done: 0, missed: 0, unlogged: 10, percent: 0 });
  state.entries[1] = { steps: 'done', skin: 'missed' };
  assert.deepEqual(core.dayStats(state, 1), { done: 1, missed: 1, unlogged: 8, percent: 10 });
});
test('challenge dates include day 90 and clamp before and after the challenge', () => {
  assert.equal(core.elapsed('2026-01-01', '2025-12-31'), 0);
  assert.equal(core.elapsed('2026-01-01', '2026-01-01'), 1);
  assert.equal(core.elapsed('2026-01-01', '2026-03-31'), 90);
  assert.equal(core.elapsed('2026-01-01', '2026-12-31'), 90);
  assert.equal(core.localDate(core.dateFor('2026-01-01', 89)), '2026-03-31');
});
test('analytics counts all elapsed opportunities, not future days', () => {
  const state = core.initialState();
  state.start = '2026-01-01';
  state.entries[1] = Object.fromEntries(state.habits.map(habit => [habit.id, 'done']));
  state.entries[2] = { steps: 'missed' };
  const stats = core.analytics(state, '2026-01-02');
  assert.deepEqual(stats, { elapsed: 2, done: 10, missed: 1, unlogged: 9, percent: 50, streak: 1, best: 1 });
  assert.equal(core.analytics(state, '2026-01-03').streak, 0);
});
test('a finished challenge does not forgive an incomplete last day', () => {
  const state = core.initialState();
  state.start = '2026-01-01';
  state.entries[89] = Object.fromEntries(state.habits.map(habit => [habit.id, 'done']));
  assert.equal(core.analytics(state, '2026-04-01').streak, 0);
});
test('backups reject invalid dates, duplicate IDs and invalid status values', () => {
  const state = core.initialState();
  state.start = '2026-02-30';
  assert.equal(core.validState(state), false);
  state.start = '2026-02-01';
  state.entries[1] = { steps: 'maybe' };
  assert.equal(core.validState(state), false);
  state.entries = {};
  state.habits.push(state.habits[0]);
  assert.equal(core.validState(state), false);
});

test('blueprints provide valid 90-day sprint presets and applyBlueprint resets entries cleanly', () => {
  const base = core.initialState();
  base.entries[1] = { steps: 'done' };
  base.notes[1] = 'old note';
  for (const id of ['personal', 'exam', 'fitness', 'discipline', 'career', 'creator', 'mindfulness']) {
    assert.ok(core.BLUEPRINTS[id], `Missing blueprint: ${id}`);
    const next = core.applyBlueprint(base, id);
    assert.ok(next);
    assert.equal(core.validState(next), true);
    assert.equal(next.blueprint, id);
    assert.deepEqual(next.entries, {});
    assert.equal(next.start, base.start);
  }
  assert.equal(core.applyBlueprint(base, 'nonexistent'), null);
});

test('share card photo validation rejects oversized or non-image files', () => {
  const share = require('./share-card.js');
  assert.equal(share.validatePhotoFile({ type: 'image/png', size: 1024 }).ok, true);
  assert.equal(share.validatePhotoFile({ type: 'image/svg+xml', size: 1024 }).ok, false);
  assert.equal(share.validatePhotoFile({ type: 'text/html', size: 1024 }).ok, false);
  assert.equal(share.validatePhotoFile({ type: 'image/jpeg', size: 11 * 1024 * 1024 }).ok, false);
});

test('identity phases, rescue mode, and streak shields work accurately', () => {
  const state = core.initialState();
  assert.equal(core.phaseForDay(1).label, 'INITIATE');
  assert.equal(core.phaseForDay(20).label, 'MOMENTUM');
  assert.equal(core.phaseForDay(45).label, 'LOCKED IN');
  assert.equal(core.phaseForDay(80).label, 'UNSTOPPABLE');
  state.entries[1] = { steps: 'rescue' };
  assert.equal(core.validState(state), true);
  assert.equal(core.rescueCount(state, 1), 1);
  assert.equal(core.dayStats(state, 1).done, 1);
  assert.ok(core.shieldsCount(state) >= 1);
});

test('moment image validation rejects oversized or invalid MIME types', () => {
  const moments = require('./moments.js');
  assert.equal(moments.validateMomentImage({ type: 'image/jpeg', size: 2048 }).ok, true);
  assert.equal(moments.validateMomentImage({ type: 'image/webp', size: 2048 }).ok, true);
  assert.equal(moments.validateMomentImage({ type: 'image/svg+xml', size: 2048 }).ok, false);
  assert.equal(moments.validateMomentImage({ type: 'image/png', size: 12 * 1024 * 1024 }).ok, false);
});

test('validState rejects prototype-pollution habit IDs', () => {
  const state = core.initialState();
  state.habits[0].id = '__proto__';
  assert.equal(core.validState(state), false);
  state.habits[0].id = 'constructor';
  assert.equal(core.validState(state), false);
});
