(function (root) {
  'use strict';
  const DAYS = 90;
  const localDate = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  function dateFor(start, offset) {
    const date = new Date(`${start}T12:00:00`);
    date.setDate(date.getDate() + offset);
    return date;
  }
  function elapsed(start, today = localDate()) {
    const utcDay = value => Date.parse(`${value}T00:00:00Z`) / 86400000;
    return Math.max(0, Math.min(DAYS, utcDay(today) - utcDay(start) + 1));
  }
  function initialState() {
    return {
      version: 1, start: localDate(), notes: {}, entries: {},
      habits: [
        { id: 'steps', name: 'Move my body', target: '10,000 steps', category: 'Movement', icon: 'footprints' },
        { id: 'skin', name: 'Skincare ritual', target: 'AM + PM routine', category: 'Self-care', icon: 'sparkles' },
        { id: 'hair', name: 'Haircare', target: 'My daily hair routine', category: 'Self-care', icon: 'heart' },
        { id: 'work', name: 'Focused office work', target: 'Finish my top 3 priorities', category: 'Mind', icon: 'briefcase-business' },
        { id: 'sugar', name: 'No added sugar', target: 'A day without added sugar', category: 'Nutrition', icon: 'cherry' },
        { id: 'junk', name: 'No junk food', target: 'Choose nourishing meals', category: 'Nutrition', icon: 'salad' },
        { id: 'read', name: 'Read something', target: '30 minutes of reading', category: 'Mind', icon: 'book-open' },
        { id: 'water', name: 'Stay hydrated', target: 'My personal water goal', category: 'Nutrition', icon: 'droplets' },
        { id: 'sleep', name: 'Rest well', target: '7-9 hours of sleep', category: 'Self-care', icon: 'moon' },
        { id: 'pause', name: 'A mindful moment', target: '10 minutes for myself', category: 'Mind', icon: 'flower-2' }
      ]
    };
  }
  function dayStats(state, day) {
    const values = state.entries[day] || {};
    const done = state.habits.filter(habit => values[habit.id] === 'done' || values[habit.id] === 'rescue').length;
    const missed = state.habits.filter(habit => values[habit.id] === 'missed').length;
    return { done, missed, unlogged: state.habits.length - done - missed, percent: state.habits.length ? Math.round(done / state.habits.length * 100) : 0 };
  }
  function rescueCount(state, day) {
    const values = state.entries[day] || {};
    return state.habits.filter(habit => values[habit.id] === 'rescue').length;
  }
  function phaseForDay(day) {
    const d = Math.max(1, Math.min(DAYS, Number(day) || 1));
    if (d <= 14) return { id: 'initiate', label: 'INITIATE', caption: 'Building the base' };
    if (d <= 30) return { id: 'momentum', label: 'MOMENTUM', caption: 'Habit wiring' };
    if (d <= 60) return { id: 'locked', label: 'LOCKED IN', caption: 'Identity shift' };
    return { id: 'unstoppable', label: 'UNSTOPPABLE', caption: 'Final sprint' };
  }
  function shieldsCount(state, today = localDate()) {
    const stats = analytics(state, today);
    let totalRescues = 0;
    for (let day = 1; day <= stats.elapsed; day++) totalRescues += rescueCount(state, day);
    const earned = Math.floor(stats.best / 7) + 1;
    return Math.max(0, earned - Math.floor(totalRescues / 3));
  }
  function analytics(state, today = localDate()) {
    const count = elapsed(state.start, today);
    let done = 0, missed = 0, best = 0, run = 0;
    for (let day = 1; day <= count; day++) {
      const stats = dayStats(state, day);
      done += stats.done;
      missed += stats.missed;
      run = stats.percent === 100 ? run + 1 : 0;
      best = Math.max(best, run);
    }
    let cursor = count;
    if (cursor && dayStats(state, cursor).percent !== 100 && today === localDate(dateFor(state.start, cursor - 1))) cursor--;
    let streak = 0;
    while (cursor > 0 && dayStats(state, cursor--).percent === 100) streak++;
    const possible = count * state.habits.length;
    return { elapsed: count, done, missed, unlogged: possible - done - missed, percent: possible ? Math.round(done / possible * 100) : 0, streak, best };
  }
  function validState(state) {
    if (!state || state.version !== 1 || typeof state.start !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(state.start)) return false;
    if (!Number.isFinite(Date.parse(`${state.start}T12:00:00`)) || localDate(dateFor(state.start, 0)) !== state.start) return false;
    if (!Array.isArray(state.habits) || !state.habits.length || state.habits.length > 30) return false;
    const RESERVED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
    const ids = new Set();
    for (const habit of state.habits) {
      if (!habit || typeof habit.id !== 'string' || RESERVED_KEYS.has(habit.id) || !/^[a-zA-Z0-9_-]{1,80}$/.test(habit.id) || ids.has(habit.id)) return false;
      ids.add(habit.id);
      if (!['name', 'target', 'category', 'icon'].every(key => typeof habit[key] === 'string' && habit[key].length <= 150)) return false;
      if (!habit.name.trim()) return false;
    }
    if (!state.entries || typeof state.entries !== 'object' || Array.isArray(state.entries) || !state.notes || typeof state.notes !== 'object' || Array.isArray(state.notes)) return false;
    for (const [day, entries] of Object.entries(state.entries)) {
      if (!/^([1-9]|[1-8][0-9]|90)$/.test(day) || !entries || typeof entries !== 'object' || Array.isArray(entries)) return false;
      if (!Object.entries(entries).every(([id, value]) => ids.has(id) && ['done', 'missed', 'rescue'].includes(value))) return false;
    }
    return Object.entries(state.notes).every(([day, note]) => /^([1-9]|[1-8][0-9]|90)$/.test(day) && typeof note === 'string' && note.length <= 5000);
  }
  const BLUEPRINTS = {
    personal: {
      id: 'personal',
      name: 'Personal Reset',
      subtitle: 'Balanced daily habits for mind, body & self-care',
      badge: 'DEFAULT',
      habits: [
        { id: 'steps', name: 'Move my body', target: '10,000 steps', category: 'Movement', icon: 'footprints' },
        { id: 'skin', name: 'Skincare ritual', target: 'AM + PM routine', category: 'Self-care', icon: 'sparkles' },
        { id: 'hair', name: 'Haircare', target: 'My daily hair routine', category: 'Self-care', icon: 'heart' },
        { id: 'work', name: 'Focused office work', target: 'Finish my top 3 priorities', category: 'Mind', icon: 'briefcase-business' },
        { id: 'sugar', name: 'No added sugar', target: 'A day without added sugar', category: 'Nutrition', icon: 'cherry' },
        { id: 'junk', name: 'No junk food', target: 'Choose nourishing meals', category: 'Nutrition', icon: 'salad' },
        { id: 'read', name: 'Read something', target: '30 minutes of reading', category: 'Mind', icon: 'book-open' },
        { id: 'water', name: 'Stay hydrated', target: 'My personal water goal', category: 'Nutrition', icon: 'droplets' },
        { id: 'sleep', name: 'Rest well', target: '7-9 hours of sleep', category: 'Self-care', icon: 'moon' },
        { id: 'pause', name: 'A mindful moment', target: '10 minutes for myself', category: 'Mind', icon: 'flower-2' }
      ]
    },
    exam: {
      id: 'exam',
      name: 'Exam Sprint',
      subtitle: 'High-focus 90-day study, recall & revision protocol',
      badge: 'EXAM PREP',
      habits: [
        { id: 'deep_study', name: 'Deep study block', target: 'Focus distraction-free study', category: 'Mind', icon: 'book-open' },
        { id: 'practice_q', name: 'Practice problems', target: 'Solve & review daily questions', category: 'Mind', icon: 'circle-check' },
        { id: 'revision', name: 'Active recall & revision', target: '45 minutes spaced repetition', category: 'Mind', icon: 'notebook-pen' },
        { id: 'no_reels', name: 'Zero short-form scrolling', target: 'Stay off Reels, Shorts & TikTok', category: 'Self-care', icon: 'lock-keyhole' },
        { id: 'walk_break', name: 'Movement break', target: '30 minutes walk or stretch', category: 'Movement', icon: 'footprints' },
        { id: 'sleep_exam', name: 'Recovery sleep', target: '7-8 hours consistent sleep', category: 'Self-care', icon: 'moon' }
      ]
    },
    fitness: {
      id: 'fitness',
      name: '90-Day Body Reset',
      subtitle: 'Strength, steps, hydration & clean nutrition',
      badge: 'FITNESS',
      habits: [
        { id: 'workout', name: 'Training session', target: '45 minutes strength or cardio', category: 'Movement', icon: 'flame' },
        { id: 'steps_fit', name: 'Daily step goal', target: '10,000 steps outdoors', category: 'Movement', icon: 'footprints' },
        { id: 'protein', name: 'Clean protein meal', target: 'Hit daily protein target', category: 'Nutrition', icon: 'salad' },
        { id: 'no_sugar_fit', name: 'Zero added sugar', target: 'Skip sugary drinks & snacks', category: 'Nutrition', icon: 'cherry' },
        { id: 'hydration_fit', name: '3L Hydration', target: 'Drink 3 liters of water', category: 'Nutrition', icon: 'droplets' },
        { id: 'sleep_fit', name: '8h Muscle recovery', target: 'Sleep on time every night', category: 'Self-care', icon: 'moon' }
      ]
    },
    discipline: {
      id: 'discipline',
      name: 'Dopamine & 5AM Discipline',
      subtitle: 'Cut distractions, wake early & build deep focus',
      badge: 'DISCIPLINE',
      habits: [
        { id: 'wake_5am', name: '5:30 AM Wake-up', target: 'Up without snoozing alarm', category: 'Self-care', icon: 'sun' },
        { id: 'sunlight', name: 'Morning sunlight & walk', target: '20 minutes outside', category: 'Movement', icon: 'footprints' },
        { id: 'no_doom', name: 'Dopamine detox', target: 'No social media before 6 PM', category: 'Mind', icon: 'lock-keyhole' },
        { id: 'deep_work', name: '90m Deep work', target: 'Single-task priority sprint', category: 'Mind', icon: 'briefcase-business' },
        { id: 'read_disc', name: 'Read 20 pages', target: 'Non-fiction or skill book', category: 'Mind', icon: 'book-open' },
        { id: 'journal_disc', name: 'Evening reset log', target: 'Reflect & plan tomorrow', category: 'Self-care', icon: 'notebook-pen' }
      ]
    },
    career: {
      id: 'career',
      name: 'Career & Skill Mastery',
      subtitle: '90-day upskilling, deep work & daily momentum',
      badge: 'CAREER',
      habits: [
        { id: 'skill_hour', name: '60m Skill practice', target: 'Learn & build core craft', category: 'Mind', icon: 'briefcase-business' },
        { id: 'deep_focus', name: '90m Deep work', target: 'Single-task high-impact work', category: 'Mind', icon: 'flame' },
        { id: 'read_career', name: 'Read & synthesize', target: '20 pages or 1 technical article', category: 'Mind', icon: 'book-open' },
        { id: 'outreach', name: 'Meaningful connection', target: 'Reach out or share 1 update', category: 'Other', icon: 'sparkles' },
        { id: 'stretch_desk', name: 'Posture & walk break', target: '25 minutes away from desk', category: 'Movement', icon: 'footprints' },
        { id: 'plan_next', name: 'Plan tomorrow top 3', target: 'Set tomorrow priorities tonight', category: 'Self-care', icon: 'notebook-pen' }
      ]
    },
    creator: {
      id: 'creator',
      name: 'Creator & Deep Build',
      subtitle: 'Ship consistently for 90 days without burnout',
      badge: 'CREATOR',
      habits: [
        { id: 'create_block', name: '90m Create / Ship', target: 'Build or write before consuming', category: 'Mind', icon: 'sparkles' },
        { id: 'publish_one', name: 'Share 1 piece of work', target: 'Post, commit, or ship progress', category: 'Other', icon: 'flame' },
        { id: 'study_craft', name: 'Study great work', target: '30 minutes craft analysis', category: 'Mind', icon: 'book-open' },
        { id: 'no_scroll_am', name: 'No morning scrolling', target: 'Zero feeds first 2 hours', category: 'Self-care', icon: 'lock-keyhole' },
        { id: 'walk_ideas', name: 'Offline walk', target: '30 minutes without podcasts', category: 'Movement', icon: 'footprints' },
        { id: 'sleep_creator', name: 'Protect sleep', target: '7-8 hours recovery', category: 'Self-care', icon: 'moon' }
      ]
    },
    mindfulness: {
      id: 'mindfulness',
      name: 'Calm & Mental Clarity',
      subtitle: 'Lower stress, sleep deeper & stay grounded',
      badge: 'MINDFULNESS',
      habits: [
        { id: 'breathwork', name: '15m Stillness', target: 'Meditation or breathwork', category: 'Mind', icon: 'flower-2' },
        { id: 'sunlight_walk', name: 'Morning sunlight', target: '20 minutes outdoor walk', category: 'Movement', icon: 'sun' },
        { id: 'hydrate_calm', name: 'Mindful hydration', target: '2.5L water across the day', category: 'Nutrition', icon: 'droplets' },
        { id: 'whole_meals', name: 'Nourishing meals', target: 'Eat slowly without screens', category: 'Nutrition', icon: 'salad' },
        { id: 'digital_sunset', name: 'Digital sunset', target: 'No screens 45m before bed', category: 'Self-care', icon: 'moon' },
        { id: 'gratitude_log', name: 'Evening gratitude', target: 'Write 1 happy moment today', category: 'Self-care', icon: 'heart' }
      ]
    }
  };
  function applyBlueprint(state, blueprintId, { start = state.start } = {}) {
    const blueprint = BLUEPRINTS[blueprintId];
    if (!blueprint) return null;
    const next = {
      version: 1,
      start,
      blueprint: blueprint.id,
      notes: {},
      entries: {},
      habits: blueprint.habits.map(habit => ({ ...habit }))
    };
    return validState(next) ? next : null;
  }
  const api = { DAYS, localDate, dateFor, elapsed, initialState, dayStats, rescueCount, phaseForDay, shieldsCount, analytics, validState, BLUEPRINTS, applyBlueprint };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ResetCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);