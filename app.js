(() => {
  'use strict';
  const C = ResetCore;
  const KEY = 'reset90.challenge.v1';
  const ONBOARDED_KEY = 'reset90.onboarded.v1';
  const THEME_KEY = 'reset90.theme.v1';
  const PALETTE_KEY = 'reset90.palette.v1';
  const PALETTES = [
    { id: 'kyoto', name: 'Kyoto', label: 'Sanzo Wada Comb. 1 · Cerulean & English Red' },
    { id: 'sakura', name: 'Sakura', label: 'Sanzo Wada Comb. 169 · Corinthian Pink & Pale Lemon' },
    { id: 'indigo', name: 'Indigo', label: 'Sanzo Wada Comb. 2/11 · Tyrian Indigo & Ivory Buff' },
    { id: 'sencha', name: 'Sencha', label: 'Japanese Studio · Sencha & Persimmon' }
  ];
  const SOUND_KEY = 'reset90.sound.v1';
  const PROFILE_KEY = 'reset90.profile.v1';
  const LAST_BACKUP_KEY = 'reset90.last_backup.v1';
  const AVATAR_COLORS = ['sage', 'coral', 'obsidian', 'slate', 'amber'];
  let profile = { name: '', why: '', color: 'sage', showOnCard: false };
  try {
    const savedProfile = JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null');
    if (savedProfile && typeof savedProfile === 'object') {
      profile = {
        name: typeof savedProfile.name === 'string' ? savedProfile.name.slice(0, 40) : '',
        why: typeof savedProfile.why === 'string' ? savedProfile.why.slice(0, 120) : '',
        color: AVATAR_COLORS.includes(savedProfile.color) ? savedProfile.color : 'sage',
        showOnCard: Boolean(savedProfile.showOnCard)
      };
    }
  } catch {}
  const $ = selector => document.querySelector(selector);
  const escape = value => String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
  const icon = name => `<i data-lucide="${escape(name)}"></i>`;
  let state = C.initialState();
  let storageAvailable = true;
  let startupMessage = '';
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (C.validState(parsed)) state = parsed;
      else { storageAvailable = false; startupMessage = 'Saved data could not be read. Export a backup before resetting your challenge.'; }
    }
  } catch { storageAvailable = false; startupMessage = 'Browser storage is unavailable. Export a backup to keep your progress.'; }
  let selectedDay = Math.max(1, C.elapsed(state.start));
  let category = 'All';
  let pendingOnly = false;
  let soundEnabled = true;
  try { soundEnabled = localStorage.getItem(SOUND_KEY) !== '0'; } catch {}
  let view = 'today';
  let shareTemplate = 'obsidian';
  let shareBgImage = null;
  let onboardingStep = 0;
  let effortTimer;
  let toastTimer;
  let audioCtx;
  let audioUnlockedByGesture = false;
  function createChimeWavUrl(startFreq, endFreq, durationSec = 0.14, volume = 0.42) {
    const sampleRate = 22050;
    const numSamples = Math.floor(sampleRate * durationSec);
    const buffer = new ArrayBuffer(44 + numSamples * 2);
    const view = new DataView(buffer);
    const writeStr = (off, str) => { for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i)); };
    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + numSamples * 2, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, numSamples * 2, true);
    let phase = 0;
    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      const frac = i / numSamples;
      const freq = startFreq + (endFreq - startFreq) * frac;
      phase += (2 * Math.PI * freq) / sampleRate;
      const env = Math.min(1, t / 0.008) * Math.pow(1 - frac, 1.8);
      const sample = Math.sin(phase) * env * volume;
      view.setInt16(44 + i * 2, Math.max(-32767, Math.min(32767, Math.round(sample * 32767))), true);
    }
    return URL.createObjectURL(new Blob([buffer], { type: 'audio/wav' }));
  }
  let lockAudioPlayers = null;
  function getLockAudio(type) {
    if (!lockAudioPlayers && typeof Blob !== 'undefined' && typeof URL !== 'undefined' && typeof Audio !== 'undefined') {
      lockAudioPlayers = {
        done: new Audio(createChimeWavUrl(640, 820, 0.11, 0.42)),
        rescue: new Audio(createChimeWavUrl(540, 660, 0.11, 0.42)),
        missed: new Audio(createChimeWavUrl(480, 380, 0.11, 0.42))
      };
      Object.values(lockAudioPlayers).forEach(player => {
        player.preload = 'auto';
        player.volume = 0.7;
      });
    }
    return lockAudioPlayers?.[type] || lockAudioPlayers?.done || null;
  }
  const markGestureUnlocked = () => { audioUnlockedByGesture = true; };
  document.addEventListener('pointerdown', markGestureUnlocked, { once: true, passive: true });
  document.addEventListener('keydown', markGestureUnlocked, { once: true, passive: true });
  function playLockSound(type = 'done') {
    if (!soundEnabled) return;
    try {
      if (navigator.vibrate) navigator.vibrate(14);
      const audio = getLockAudio(type);
      if (audio && lockAudioPlayers) {
        Object.values(lockAudioPlayers).forEach(player => {
          player.pause();
          player.currentTime = 0;
        });
        audio.play().catch(() => {});
      }
    } catch {}
  }
  function showEffortPill(habitName) {
    const pill = $('#effort-pill');
    if (!pill) return;
    $('#effort-label').textContent = `Locked "${habitName.slice(0, 22)}" — how did it feel?`;
    pill.hidden = false;
    clearTimeout(effortTimer);
    effortTimer = setTimeout(() => { pill.hidden = true; }, 3500);
  }
  function spawnXpFloat(habitId, text = '+10 XP') {
    const row = document.querySelector(`.habit-row[data-habit-row="${habitId}"]`);
    if (!row) return;
    const el = document.createElement('span');
    el.className = 'xp-float';
    el.textContent = text;
    row.appendChild(el);
    setTimeout(() => el.remove(), 800);
  }
  function spawnSparkBurst(habitId, color = 'var(--green)') {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const row = document.querySelector(`.habit-row[data-habit-row="${habitId}"]`);
    const btn = row?.querySelector('.status-button.done');
    if (!row || !btn) return;
    const rRect = row.getBoundingClientRect();
    const bRect = btn.getBoundingClientRect();
    const ox = bRect.left - rRect.left + bRect.width / 2;
    const oy = bRect.top - rRect.top + bRect.height / 2;
    const vectors = [[-22, -20], [0, -28], [22, -20], [-26, 8], [26, 8], [0, 24]];
    vectors.forEach(([tx, ty]) => {
      const dot = document.createElement('span');
      dot.className = 'spark-dot';
      dot.style.left = `${ox}px`;
      dot.style.top = `${oy}px`;
      dot.style.background = color;
      dot.style.setProperty('--tx', `${tx}px`);
      dot.style.setProperty('--ty', `${ty}px`);
      row.appendChild(dot);
      setTimeout(() => dot.remove(), 560);
    });
  }
  const dateLabel = (date, options) => date.toLocaleDateString(undefined, options);
  const icons = () => { if (window.lucide) window.lucide.createIcons(); };
  function toast(message) {
    $('#toast').textContent = message;
    $('#toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $('#toast').hidden = true; }, 4500);
  }
  function save() {
    try {
      if (!storageAvailable) throw new Error('Storage unavailable');
      localStorage.setItem(KEY, JSON.stringify(state));
      $('#save-status').textContent = 'Saved on this device';
      return true;
    } catch {
      $('#save-status').textContent = 'Not saved - export a backup';
      toast('Progress is in memory only. Export a backup from settings.');
      return false;
    }
  }
  function canLog(day = selectedDay) { return C.localDate(C.dateFor(state.start, day - 1)) <= C.localDate(); }
  function renderOverview() {
    const stats = C.analytics(state);
    const end = C.dateFor(state.start, 89);
    $('#today-label').textContent = dateLabel(new Date(), { month: 'short', day: 'numeric', year: 'numeric' });
    $('#side-progress').style.width = `${stats.elapsed / 90 * 100}%`;
    $('#side-caption').textContent = `${stats.elapsed} of 90 days ${stats.elapsed === 90 ? 'complete' : 'into your journey'}`;
    $('#challenge-dates').textContent = `${dateLabel(C.dateFor(state.start, 0), { month: 'short', day: 'numeric', year: 'numeric' })} - ${dateLabel(end, { month: 'short', day: 'numeric', year: 'numeric' })}`;
    $('#banner-fill').style.width = `${stats.elapsed / 90 * 100}%`;
    $('#challenge-day').textContent = stats.elapsed ? `DAY ${stats.elapsed} OF 90` : 'YOUR NEXT CHAPTER IS AHEAD';
    $('#challenge-remaining').textContent = `${90 - stats.elapsed} days ahead`;
    $('#stat-completion').innerHTML = `${stats.percent}<span>%</span>`;
    $('#stat-streak').innerHTML = `${stats.streak}<span>${stats.streak === 1 ? 'day' : 'days'}</span>`;
    $('#best-streak').textContent = `Best: ${stats.best} ${stats.best === 1 ? 'day' : 'days'}`;
    $('#stat-done').textContent = stats.done;
    $('#stat-days').innerHTML = `${stats.elapsed}<span>/ 90 days</span>`;
    $('#end-date').textContent = `Finish line: ${dateLabel(end, { month: 'short', day: 'numeric' })}`;
    if ($('#phase-pill') && C.phaseForDay) {
      const phase = C.phaseForDay(Math.max(1, stats.elapsed));
      $('#phase-pill').textContent = `${phase.label}`;
      $('#phase-pill').title = phase.caption;
    }
    if ($('#shields-pill') && C.shieldsCount) {
      const shields = C.shieldsCount(state);
      $('#shields-pill').textContent = `🛡️ ${shields} ${shields === 1 ? 'SHIELD' : 'SHIELDS'}`;
      $('#shields-pill').title = '3 Mini/Rescue uses = -1 Shield · 7-day streak = +1 Shield';
    }
  }
  function renderDaily() {
    const date = C.dateFor(state.start, selectedDay - 1);
    const stats = C.dayStats(state, selectedDay);
    const writable = canLog();
    $('#selected-date').textContent = `DAY ${selectedDay} · ${dateLabel(date, { weekday: 'short', month: 'short', day: 'numeric' }).toUpperCase()}`;
    $('#selected-heading').textContent = selectedDay === C.elapsed(state.start) && C.localDate(date) === C.localDate() ? 'Your daily rituals' : `Day ${selectedDay} rituals`;
    $('#previous-day').disabled = selectedDay === 1;
    $('#next-day').disabled = selectedDay === 90;
    const weekStart = Math.floor((selectedDay - 1) / 7) * 7 + 1;
    $('#week-strip').innerHTML = Array.from({ length: Math.min(7, 91 - weekStart) }, (_, index) => {
      const day = weekStart + index;
      const dayDate = C.dateFor(state.start, day - 1);
      const complete = C.dayStats(state, day).percent === 100;
      return `<button class="week-day ${day === selectedDay ? 'active' : ''} ${complete ? 'complete' : ''} ${C.localDate(dayDate) === C.localDate() ? 'current' : ''}" data-day="${day}" aria-label="Day ${day}, ${escape(dateLabel(dayDate, { month: 'long', day: 'numeric' }))}" aria-pressed="${day === selectedDay}"><span class="weekday">${escape(dateLabel(dayDate, { weekday: 'short' }))}</span><strong>${dayDate.getDate()}</strong><span class="week-dot"></span></button>`;
    }).join('');
    const categories = ['All', ...new Set(state.habits.map(habit => habit.category))];
    if (!categories.includes(category)) category = 'All';
    const catIcons = { All: 'layout-grid', Movement: 'footprints', 'Self-care': 'sparkles', Mind: 'book-open', Nutrition: 'salad', Other: 'layers' };
    $('#category-tabs').innerHTML = categories.map(name => `<button class="category-tab ${category === name ? 'active' : ''}" data-category-filter="${escape(name)}" aria-pressed="${category === name}">${icon(catIcons[name] || 'tag')}<span>${escape(name)}</span></button>`).join('');
    $('#habit-count').textContent = `${stats.done}/${state.habits.length} done`;
    $('#future-notice').hidden = writable;
    const visibleHabits = state.habits.filter(habit => {
      const catMatch = category === 'All' || habit.category === category;
      if (!catMatch) return false;
      if (!pendingOnly) return true;
      const st = state.entries[selectedDay]?.[habit.id];
      return st !== 'done' && st !== 'rescue';
    });
    $('#habit-list').innerHTML = visibleHabits.length ? visibleHabits.map(habit => {
      const status = state.entries[selectedDay]?.[habit.id];
      const statusLabel = status === 'done' ? 'Done' : status === 'rescue' ? 'Mini' : status === 'missed' ? 'Missed' : '';
      return `<article class="habit-row" data-habit-row="${escape(habit.id)}" data-category="${escape(habit.category)}"><span class="habit-symbol">${icon(habit.icon)}</span><div class="habit-text"><h3>${escape(habit.name)}</h3><p>${escape(habit.target)}</p></div><span class="habit-status ${status || ''}">${statusLabel}</span><div class="status-buttons"><button class="status-button done" data-habit="${escape(habit.id)}" data-status="done" aria-label="${escape(habit.name)}: done" title="Tap or hold to lock in" aria-pressed="${status === 'done'}" ${writable ? '' : 'disabled'}>${icon('check')}</button><button class="status-button rescue" data-habit="${escape(habit.id)}" data-status="rescue" aria-label="${escape(habit.name)}: minimum viable habit" title="Mini / Rescue mode (keeps streak alive)" aria-pressed="${status === 'rescue'}" ${writable ? '' : 'disabled'}>${icon('shield')}</button><button class="status-button missed" data-habit="${escape(habit.id)}" data-status="missed" aria-label="${escape(habit.name)}: missed" title="Missed (click again to clear)" aria-pressed="${status === 'missed'}" ${writable ? '' : 'disabled'}>${icon('x')}</button></div></article>`;
    }).join('') : `<div class="notice">All habits in this view are locked in for today!</div>`;
    if ($('#today-ring')) {
      const circ = 2 * Math.PI * 18;
      const offset = circ * (1 - stats.percent / 100);
      $('#today-ring-fill').style.strokeDashoffset = `${offset.toFixed(2)}`;
      $('#today-ring-text').textContent = `${stats.percent}%`;
      $('#today-ring').setAttribute('aria-label', `Day ${selectedDay} completion ring: ${stats.percent}%`);
      $('#today-ring').classList.toggle('is-complete', stats.percent === 100);
    }
    const currentNote = state.notes[selectedDay] || '';
    $('#daily-note').value = currentNote;
    $('#daily-note').disabled = !writable;
    document.querySelectorAll('.mood-chip').forEach(chip => {
      const tag = `[${chip.dataset.mood}]`;
      chip.classList.toggle('active', currentNote.includes(tag));
      chip.disabled = !writable;
    });
    $('#note-status').textContent = state.notes[selectedDay] ? 'Saved on this device.' : 'Just for you · Stored locally.';
    $('#clear-day').disabled = !writable || (!stats.done && !stats.missed);
    renderMomentPhotos(selectedDay, writable);
  }
  const safeMomentDataUrl = src => (typeof src === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(src) ? src : '');
  async function renderMomentPhotos(day, writable = canLog(day)) {
    const strip = $('#moment-photos-strip');
    const countEl = $('#moment-photo-count');
    const btn = $('#moment-photo-btn');
    if (!strip || !window.ResetMoments) return;
    const rawPhotos = await window.ResetMoments.getDayPhotos(day);
    const photos = rawPhotos.map(safeMomentDataUrl).filter(Boolean);
    if (selectedDay !== day) return;
    countEl.textContent = `${photos.length}/${window.ResetMoments.MAX_PHOTOS_PER_DAY} photos`;
    btn.disabled = !writable || photos.length >= window.ResetMoments.MAX_PHOTOS_PER_DAY;
    strip.hidden = photos.length === 0;
    strip.innerHTML = photos.map((src, idx) => `<div class="moment-thumb"><img src="${src}" alt="Happy moment ${idx + 1} for Day ${day}"><button type="button" class="moment-thumb-del" data-del-moment-photo="${idx}" aria-label="Remove photo ${idx + 1}" ${writable ? '' : 'disabled'}>×</button></div>`).join('');
  }
  async function openMemoriesReplay() {
    const container = $('#memories-timeline');
    const dialog = $('#memories-dialog');
    if (!container || !dialog) return;
    const allPhotos = window.ResetMoments ? await window.ResetMoments.getAllPhotos() : {};
    const cards = [];
    for (let day = 1; day <= 90; day++) {
      const note = (state.notes[day] || '').trim();
      const photos = (allPhotos[String(day)] || []).map(safeMomentDataUrl).filter(Boolean);
      if (!note && !photos.length) continue;
      const dateStr = dateLabel(C.dateFor(state.start, day - 1), { month: 'short', day: 'numeric', year: 'numeric' });
      const photosHtml = photos.length
        ? `<div class="memory-photos">${photos.map((src, idx) => `<img src="${src}" alt="Day ${day} moment ${idx + 1}">`).join('')}</div>`
        : '';
      const noteHtml = note ? `<div class="memory-note">${escape(note)}</div>` : '';
      cards.push(`<article class="memory-card">
        <div class="memory-head">
          <div><span class="micro-tag">DAY ${String(day).padStart(2, '0')} / 90</span> <span class="muted small">${escape(dateStr)}</span></div>
          <button type="button" class="button secondary" data-jump-memory-day="${day}">Open day</button>
        </div>
        ${noteHtml}
        ${photosHtml}
      </article>`);
    }
    container.innerHTML = cards.length
      ? cards.join('')
      : '<div class="notice">No reflection notes or happy-moment photos yet. Add one today and replay your 90-day journey here!</div>';
    dialog.showModal();
    icons();
  }
  const JOURNEY_MODE_KEY = 'reset90.journey_mode.v1';
  let journeyMode = 'calendar';
  try {
    const savedMode = localStorage.getItem(JOURNEY_MODE_KEY);
    if (savedMode === 'grid' || savedMode === 'calendar') journeyMode = savedMode;
  } catch {}
  function renderJourney() {
    const container = $('#journey-grid');
    if (!container) return;
    document.querySelectorAll('[data-journey-mode]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.journeyMode === journeyMode);
    });
    const todayIso = C.localDate();
    if (journeyMode === 'calendar') {
      container.classList.add('is-calendar');
      const months = [];
      const monthMap = new Map();
      for (let day = 1; day <= 90; day++) {
        const d = C.dateFor(state.start, day - 1);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        if (!monthMap.has(key)) {
          const bucket = {
            title: d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }).toUpperCase(),
            days: [],
            completeCount: 0
          };
          monthMap.set(key, bucket);
          months.push(bucket);
        }
        const st = C.dayStats(state, day);
        if (st.percent === 100) monthMap.get(key).completeCount++;
        monthMap.get(key).days.push({ day, date: d, stats: st });
      }
      const weekdays = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
      container.innerHTML = months.map(month => {
        const firstOffset = (month.days[0].date.getDay() + 6) % 7;
        const blanks = Array.from({ length: firstOffset }, () => '<span class="cal-empty" aria-hidden="true"></span>').join('');
        const cells = month.days.map(({ day, date, stats }) => {
          const future = !canLog(day);
          const style = future ? 'future' : stats.percent === 100 ? 'complete' : stats.done ? 'partial' : stats.missed ? 'missed' : '';
          const isToday = C.localDate(date) === todayIso;
          const label = `Day ${day}, ${dateLabel(date, { weekday: 'short', month: 'short', day: 'numeric' })}: ${future ? 'upcoming' : `${stats.done} of ${state.habits.length} done`}`;
          return `<button type="button" class="cal-day ${style} ${isToday ? 'is-today' : ''} ${selectedDay === day ? 'selected' : ''}" data-day="${day}" aria-label="${escape(label)}"><strong>${date.getDate()}</strong><small>D${day}</small></button>`;
        }).join('');
        return `<section class="cal-month">
          <div class="cal-month-head"><strong>${escape(month.title)}</strong><span>${month.completeCount}/${month.days.length} done</span></div>
          <div class="cal-weekdays" aria-hidden="true">${weekdays.map(w => `<span>${w}</span>`).join('')}</div>
          <div class="cal-days">${blanks}${cells}</div>
        </section>`;
      }).join('');
    } else {
      container.classList.remove('is-calendar');
      container.innerHTML = Array.from({ length: 90 }, (_, index) => {
        const day = index + 1;
        const stats = C.dayStats(state, day);
        const future = !canLog(day);
        const style = future ? 'future' : stats.percent === 100 ? 'complete' : stats.done ? 'partial' : stats.missed ? 'missed' : '';
        return `<button class="journey-day ${style} ${selectedDay === day ? 'selected' : ''}" data-day="${day}" aria-label="Day ${day}, ${future ? 'upcoming' : `${stats.done} of ${state.habits.length} done`}"><strong>${String(day).padStart(2, '0')}</strong><span>${future ? 'Upcoming' : stats.done || stats.missed ? `${stats.done}/${state.habits.length}` : 'Not logged'}</span></button>`;
      }).join('');
    }
    $('#milestones').innerHTML = [7, 30, 60, 90].map(day => {
      const loggedDays = Array.from({ length: day }, (_, index) => C.dayStats(state, index + 1)).filter(stats => stats.done + stats.missed > 0).length;
      return `<div class="milestone ${loggedDays === day ? 'achieved' : ''}">${icon(day === 90 ? 'trophy' : 'flag')}<span>${day}-day check-ins<br>${loggedDays}/${day} days logged</span></div>`;
    }).join('');
  }
  function renderInsights() {
    const stats = C.analytics(state);
    $('#weekly-chart').innerHTML = Array.from({ length: 13 }, (_, index) => {
      const start = index * 7 + 1;
      const end = Math.min(start + 6, stats.elapsed);
      let done = 0;
      for (let day = start; day <= end; day++) done += C.dayStats(state, day).done;
      const percent = end >= start ? Math.round(done / ((end - start + 1) * state.habits.length) * 100) : 0;
      return `<div class="chart-column ${stats.elapsed >= start && stats.elapsed <= start + 6 ? 'current' : ''}" aria-label="Week ${index + 1}: ${start > stats.elapsed ? 'upcoming' : `${percent}%`} "><span class="chart-value">${start > stats.elapsed ? '-' : `${percent}%`}</span><div class="chart-bar" style="height:${percent * 1.5}px;${start > stats.elapsed ? 'background:#e7ece2' : ''}"></div><span class="chart-week">W${index + 1}</span></div>`;
    }).join('');
    $('#checkin-summary').innerHTML = [['Done', stats.done], ['Missed', stats.missed], ['Not logged', stats.unlogged]].map(([label, count]) => `<div class="summary-line"><span>${label}</span><strong>${count}</strong></div>`).join('');
    $('#habit-breakdown').innerHTML = state.habits.map(habit => {
      let done = 0;
      for (let day = 1; day <= stats.elapsed; day++) if (state.entries[day]?.[habit.id] === 'done') done++;
      const percent = stats.elapsed ? Math.round(done / stats.elapsed * 100) : 0;
      return `<div class="breakdown-row"><div class="breakdown-title">${icon(habit.icon)}<span>${escape(habit.name)}</span></div><div class="breakdown-track" role="meter" aria-label="${escape(habit.name)} completion" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}"><span style="width:${percent}%"></span></div><div class="breakdown-score">${percent}%<small>${done}/${stats.elapsed} days</small></div></div>`;
    }).join('');
  }
  const WIDGET_STYLE_KEY = 'reset90.widget_style.v1';
  let activeWidgetStyle = 'obsidian';
  try {
    const savedStyle = localStorage.getItem(WIDGET_STYLE_KEY);
    if (['obsidian', 'sage', 'midnight', 'sunset'].includes(savedStyle)) activeWidgetStyle = savedStyle;
  } catch {}
  function buildWidgetCardHtml(style, data) {
    const { dayNum, dayPad, done, total, pct, streak, nextHabit, miniHabits } = data;
    if (style === 'sage') {
      const circ = 2 * Math.PI * 28;
      const offset = (circ * (1 - pct / 100)).toFixed(2);
      return `<article class="widget-card w-sage">
        <header class="aw-head"><span class="aw-brand">RESET 90<span class="aw-dot">.</span></span><span class="aw-day-pill">DAY ${dayPad} / 90</span></header>
        <div class="w-sage-body">
          <div class="w-sage-ring"><svg viewBox="0 0 72 72" aria-hidden="true"><circle class="trk" cx="36" cy="36" r="28"></circle><circle class="val" cx="36" cy="36" r="28" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${offset}"></circle></svg><span>${pct}%</span></div>
          <div class="w-sage-copy"><strong>${escape(nextHabit ? nextHabit.name : 'All locked in!')}</strong><small>${done}/${total} done · ${streak}d streak</small></div>
        </div>
        <footer class="aw-foot"><span class="aw-cta">${nextHabit ? 'UP NEXT · TAP TO LOG →' : 'DAY COMPLETE · SHARE →'}</span></footer>
      </article>`;
    }
    if (style === 'midnight') {
      const itemsHtml = miniHabits.map(h => `<div class="w-mid-item ${h.done ? 'is-done' : ''}"><span class="w-mid-check">${h.done ? '✓' : ''}</span><span>${escape(h.name)}</span></div>`).join('');
      return `<article class="widget-card w-midnight">
        <div class="w-mid-top"><div class="w-mid-day">Day ${dayPad}<small>/ 90</small></div><span class="aw-streak-pill">${streak}D STREAK</span></div>
        <div class="w-mid-list">${itemsHtml}</div>
        <footer class="aw-foot"><span class="aw-cta">${done}/${total} DONE · ${pct}%</span><span class="aw-cta">RESET 90 →</span></footer>
      </article>`;
    }
    if (style === 'sunset') {
      const msg = pct === 100 ? 'Unstoppable. Day locked in!' : pct >= 50 ? 'Past halfway — finish strong.' : 'One promise starts momentum.';
      return `<article class="widget-card w-sunset">
        <header class="aw-head"><span class="aw-brand">RESET 90<span class="aw-dot">.</span></span><span class="w-sun-badge">🔥 ${streak}D STREAK</span></header>
        <div class="w-sun-hero"><div class="w-sun-pct">${pct}<small>%</small></div><span class="aw-day-pill">DAY ${dayPad}/90</span></div>
        <div class="w-sun-bar"><span style="width:${pct}%"></span></div>
        <footer class="aw-foot"><span class="w-sun-msg">${msg}</span><span class="aw-cta">${done}/${total}</span></footer>
      </article>`;
    }
    // Default: Obsidian 90-dot Matrix
    const dots = Array.from({ length: 90 }, (_, idx) => {
      const d = idx + 1;
      const st = C.dayStats(state, d);
      const cls = d === dayNum ? 'is-now' : d < dayNum && st.percent === 100 ? 'is-done' : d < dayNum && st.done > 0 ? 'is-partial' : '';
      return `<span class="w-matrix-dot ${cls}"></span>`;
    }).join('');
    return `<article class="widget-card w-obsidian">
      <header class="aw-head"><span class="aw-brand">RESET 90<span class="aw-dot">.</span></span><span class="aw-streak-pill">${streak}D STREAK</span></header>
      <div class="aw-metrics"><div class="aw-ratio-block"><strong>DAY ${dayPad} / 90</strong><span>${done}/${total} HABITS LOGGED</span></div><span class="aw-pct">${pct}%</span></div>
      <div class="w-matrix-grid" aria-hidden="true">${dots}</div>
      <footer class="aw-foot"><span class="aw-cta">90-DOT MATRIX</span><span class="aw-cta" style="color:#ff3b30">TAP TO LOG →</span></footer>
    </article>`;
  }
  function syncNativeAndPreviewWidget() {
    const dayNum = Math.max(1, C.elapsed(state.start));
    const stats = C.dayStats(state, dayNum);
    const overall = C.analytics(state);
    const total = state.habits.length;
    const done = stats.done;
    const pct = stats.percent;
    const streak = overall.streak;
    const dayEntries = state.entries[dayNum] || {};
    const nextHabit = state.habits.find(h => dayEntries[h.id] !== 'done' && dayEntries[h.id] !== 'rescue') || null;
    const miniHabits = state.habits.slice(0, 3).map(h => ({
      name: h.name,
      done: dayEntries[h.id] === 'done' || dayEntries[h.id] === 'rescue'
    }));
    const data = { dayNum, dayPad: String(dayNum).padStart(2, '0'), done, total, pct, streak, nextHabit, miniHabits };

    const stageSlot = $('#widget-stage-slot');
    const stage = document.querySelector('.phone-stage');
    if (stageSlot) stageSlot.innerHTML = buildWidgetCardHtml(activeWidgetStyle, data);
    if (stage) stage.dataset.wallpaper = activeWidgetStyle;
    document.querySelectorAll('[data-widget-style]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.widgetStyle === activeWidgetStyle);
    });
    const gallery = $('#widget-gallery');
    if (gallery) {
      const options = [
        ['obsidian', 'Obsidian Matrix', 'Nothing OS'],
        ['sage', 'Sage Ring', 'Botanical Glass'],
        ['midnight', 'Midnight Focus', 'Checklist'],
        ['sunset', 'Sunset Acid', 'Gen-Z Glow']
      ];
      gallery.innerHTML = options.map(([id, title, tag]) => `<button type="button" class="widget-option ${id === activeWidgetStyle ? 'active' : ''}" data-widget-pick="${id}">
        <div class="widget-option-meta"><span>${title}</span><span class="muted">${tag}</span></div>
        ${buildWidgetCardHtml(id, data)}
      </button>`).join('');
    }
    try {
      const widgetPlugin = window.Capacitor?.Plugins?.Reset90Widget;
      if (widgetPlugin && typeof widgetPlugin.updateWidget === 'function') {
        widgetPlugin.updateWidget({
          day: dayNum,
          done,
          total,
          streak,
          blueprint: state.blueprint || 'personal',
          style: activeWidgetStyle
        });
      }
    } catch {}
  }
  function render() {
    renderOverview();
    renderDaily();
    if (view === 'journey') renderJourney();
    if (view === 'insights') renderInsights();
    syncNativeAndPreviewWidget();
    icons();
  }
  function setView(next) {
    const nextView = ['today', 'journey', 'insights', 'widget'].includes(next) ? next : 'today';
    const applyView = () => {
      view = nextView;
      document.querySelectorAll('.view').forEach(element => { element.hidden = element.id !== `${view}-view`; });
      if ($('.challenge-banner')) $('.challenge-banner').hidden = view !== 'today' && view !== 'journey';
      if ($('.stat-grid')) $('.stat-grid').hidden = view !== 'insights';
      document.querySelectorAll('[data-view]').forEach(element => { element.classList.toggle('active', element.dataset.view === view); element.setAttribute('aria-current', element.dataset.view === view ? 'page' : 'false'); });
      const copy = {
        today: ['YOUR NEXT CHAPTER', 'Make room for you.', "A fresh start. Small promises. A day that's yours."],
        journey: ['ONE DAY AT A TIME', 'Look how far you go.', 'Every day is a new place to begin.'],
        insights: ['YOUR PERSONAL PATTERNS', 'Small steps, adding up.', 'A little perspective on the promises you keep.'],
        widget: ['ANDROID HOME SCREEN', 'Keep Day 1 in sight.', 'Your live 4×2 Bento widget updates automatically every time you log a habit.']
      }[view];
      ['#page-eyebrow', '#page-title', '#page-subtitle'].forEach((selector, index) => { $(selector).textContent = copy[index]; });
      render();
    };
    if (document.startViewTransition && view !== nextView && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      document.startViewTransition(applyView);
    } else {
      applyView();
    }
  }
  function renderManage() {
    $('#manage-count').textContent = `${state.habits.length}/30 habits`;
    $('#manage-list').innerHTML = state.habits.map(habit => `<div class="manage-row"><span>${escape(habit.name)}</span><button class="icon-button" data-edit="${escape(habit.id)}" title="Edit ${escape(habit.name)}" aria-label="Edit ${escape(habit.name)}">${icon('pencil')}</button><button class="icon-button delete-habit" data-delete="${escape(habit.id)}" title="Delete ${escape(habit.name)}" aria-label="Delete ${escape(habit.name)}">${icon('trash-2')}</button></div>`).join('');
    $('#add-habit').disabled = state.habits.length >= 30;
    icons();
  }
  function openSettings() { $('#start-date').value = state.start; renderManage(); $('#settings-dialog').showModal(); }
  function openHabit(id) {
    const habit = state.habits.find(item => item.id === id);
    $('#habit-dialog-title').textContent = habit ? 'Edit your habit' : 'A new small promise';
    $('#habit-id').value = habit?.id || '';
    $('#habit-name').value = habit?.name || '';
    $('#habit-target').value = habit?.target || '';
    $('#habit-category').value = habit?.category || 'Mind';
    $('#habit-dialog').showModal();
  }
  function commitHabitStatus(habitId, nextStatus, { forceSet = false } = {}) {
    if (!canLog()) return;
    const wasComplete = C.dayStats(state, selectedDay).percent === 100;
    const entries = state.entries[selectedDay] ||= {};
    const clearing = !forceSet && entries[habitId] === nextStatus;
    if (clearing) delete entries[habitId];
    else entries[habitId] = nextStatus;
    save();
    render();
    if (!clearing && (nextStatus === 'done' || nextStatus === 'rescue')) {
      playLockSound(nextStatus);
      spawnXpFloat(habitId, nextStatus === 'rescue' ? '+5 XP 🛡️' : '+10 XP ✓');
      spawnSparkBurst(habitId, nextStatus === 'rescue' ? '#d97706' : 'var(--green)');
      const habit = state.habits.find(item => item.id === habitId);
      if (habit && nextStatus === 'done') showEffortPill(habit.name);
    } else if (!clearing && nextStatus === 'missed') {
      playLockSound('missed');
    }
    const nowComplete = C.dayStats(state, selectedDay).percent === 100;
    if (!wasComplete && nowComplete) openDayComplete();
    const replacement = document.querySelector(`[data-habit="${habitId}"][data-status="${nextStatus}"]`);
    replacement?.focus({ preventScroll: true });
  }
  let holdTimer = null;
  let holdTriggered = false;
  let activeSwipeRow = null;
  document.addEventListener('pointerdown', event => {
    const doneBtn = event.target.closest('.status-button.done:not(:disabled)');
    if (doneBtn) {
      holdTriggered = false;
      doneBtn.classList.add('holding');
      clearTimeout(holdTimer);
      holdTimer = setTimeout(() => {
        holdTriggered = true;
        doneBtn.classList.remove('holding');
        commitHabitStatus(doneBtn.dataset.habit, 'done', { forceSet: true });
      }, 420);
      return;
    }
    const row = event.target.closest('.habit-row');
    if (row && canLog() && !event.target.closest('button')) {
      activeSwipeRow = row;
      row.dataset.swipeStartX = String(event.clientX);
    }
  });
  document.addEventListener('pointermove', event => {
    const row = activeSwipeRow;
    if (!row || !row.dataset.swipeStartX) return;
    const rawDx = event.clientX - Number(row.dataset.swipeStartX);
    const dx = Math.max(-96, Math.min(96, rawDx));
    if (Math.abs(dx) > 10) {
      row.classList.toggle('swiping', dx > 10);
      row.classList.toggle('swiping-left', dx < -10);
      row.style.transform = `translateX(${dx}px)`;
    }
  });
  const clearPointerGestures = event => {
    clearTimeout(holdTimer);
    document.querySelectorAll('.status-button.done.holding').forEach(el => el.classList.remove('holding'));
    const row = activeSwipeRow;
    activeSwipeRow = null;
    if (row && row.dataset.swipeStartX) {
      const dx = event.clientX - Number(row.dataset.swipeStartX);
      delete row.dataset.swipeStartX;
      row.classList.remove('swiping', 'swiping-left');
      row.style.transform = '';
      if (dx > 60 && row.dataset.habitRow) {
        commitHabitStatus(row.dataset.habitRow, 'done', { forceSet: true });
      } else if (dx < -60 && row.dataset.habitRow) {
        commitHabitStatus(row.dataset.habitRow, 'rescue', { forceSet: true });
      }
    }
  };
  document.addEventListener('pointerup', clearPointerGestures);
  document.addEventListener('pointercancel', clearPointerGestures);
  document.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.view) { location.hash = button.dataset.view; setView(button.dataset.view); }
    if (button.dataset.close) $(`#${button.dataset.close}`).close();
    if (button.dataset.day) { selectedDay = Number(button.dataset.day); if (view !== 'today') { location.hash = 'today'; setView('today'); } else render(); }
    if (button.id === 'palette-toggle') {
      const cur = document.documentElement.dataset.palette || 'kyoto';
      const idx = PALETTES.findIndex(p => p.id === cur);
      const next = PALETTES[(idx + 1) % PALETTES.length];
      applyPalette(next.id, true);
    }
    if (button.dataset.categoryFilter) { category = button.dataset.categoryFilter; renderDaily(); icons(); }
    if (button.dataset.mood && canLog()) {
      const tag = `[${button.dataset.mood}]`;
      const cur = (state.notes[selectedDay] || '').trim();
      let nextNote = cur;
      if (cur.includes(tag)) {
        nextNote = cur.replace(tag, '').replace(/\s{2,}/g, ' ').trim();
      } else {
        nextNote = cur ? `${tag} ${cur}` : `${tag} `;
      }
      if (nextNote) state.notes[selectedDay] = nextNote.slice(0, 5000);
      else delete state.notes[selectedDay];
      save();
      renderDaily();
      icons();
    }
    if (button.dataset.habit && canLog()) {
      if (holdTriggered && button.dataset.status === 'done') {
        holdTriggered = false;
        return;
      }
      commitHabitStatus(button.dataset.habit, button.dataset.status);
    }
    if (button.dataset.edit) openHabit(button.dataset.edit);
    if (button.dataset.delete) {
      const habit = state.habits.find(item => item.id === button.dataset.delete);
      if (state.habits.length === 1) { toast('Keep at least one habit in your challenge.'); return; }
      if (!confirm(`Delete "${habit.name}" and its check-ins from every day? This changes historical completion percentages.`)) return;
      state.habits = state.habits.filter(item => item.id !== habit.id);
      Object.values(state.entries).forEach(entries => { delete entries[habit.id]; });
      save(); renderManage(); render();
    }
  });
  $('#previous-day').addEventListener('click', () => { selectedDay = Math.max(1, selectedDay - 1); render(); });
  $('#next-day').addEventListener('click', () => { selectedDay = Math.min(90, selectedDay + 1); render(); });
  $('#go-today').addEventListener('click', () => { selectedDay = Math.max(1, C.elapsed(state.start)); render(); });
  $('#settings-button').addEventListener('click', openSettings);
  $('#manage-button').addEventListener('click', openSettings);
  $('#add-habit').addEventListener('click', () => openHabit());
  $('#clear-day').addEventListener('click', () => { if (canLog() && confirm(`Clear all habit check-ins for Day ${selectedDay}? Your reflection will stay.`)) { delete state.entries[selectedDay]; save(); render(); } });
  $('#daily-note').addEventListener('input', () => {
    if (!canLog()) return;
    state.notes[selectedDay] = $('#daily-note').value;
    $('#note-status').textContent = save() ? 'Reflection saved.' : 'Not saved - export a backup.';
  });
  $('#settings-form').addEventListener('submit', event => {
    event.preventDefault();
    const start = $('#start-date').value;
    if (start !== state.start && Object.keys(state.entries).length && !confirm('Move your challenge dates? Existing check-ins stay attached to Day 1, Day 2, and so on.')) return;
    const next = { ...state, start };
    if (!C.validState(next)) { toast('Please choose a valid date.'); return; }
    state = next; selectedDay = Math.max(1, C.elapsed(state.start)); save(); render(); toast('Challenge date updated.');
  });
  $('#habit-form').addEventListener('submit', event => {
    event.preventDefault();
    const name = $('#habit-name').value.trim();
    const target = $('#habit-target').value.trim();
    if (!name || !target) { toast('Add a habit name and a daily goal.'); return; }
    const id = $('#habit-id').value;
    const habitCategory = $('#habit-category').value;
    if (id) Object.assign(state.habits.find(habit => habit.id === id), { name, target, category: habitCategory });
    else {
      if (state.habits.length >= 30) return;
      if (Object.keys(state.entries).length && !confirm('Add this habit to all 90 days? Previous days will show it as not logged, which changes completion percentages.')) return;
      const categoryIcons = { Movement: 'footprints', 'Self-care': 'heart', Nutrition: 'salad', Mind: 'book-open', Other: 'star' };
      state.habits.push({ id: `habit_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`, name, target, category: habitCategory, icon: categoryIcons[habitCategory] });
    }
    save(); $('#habit-dialog').close(); renderManage(); render(); toast('Habit saved.');
  });
  $('#export-data').addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a'); link.href = url; link.download = `reset90-backup-${C.localDate()}.json`; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    try { localStorage.setItem(LAST_BACKUP_KEY, C.localDate()); } catch {}
    refreshProfileBackupBadge();
    toast('Backup exported.');
  });
  $('#import-data').addEventListener('click', () => $('#import-file').click());
  $('#import-file').addEventListener('change', async event => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      if (file.size > 2000000) throw new Error('Too large');
      const parsed = JSON.parse(await file.text());
      if (!C.validState(parsed)) throw new Error('Invalid backup');
      if (!confirm('Replace your current challenge with this backup? Export your current data first if you need it.')) return;
      state = parsed; storageAvailable = true; selectedDay = Math.max(1, C.elapsed(state.start)); save(); renderManage(); render(); $('#start-date').value = state.start; toast('Backup restored.');
    } catch { toast('This file is not a valid Reset 90 backup. Nothing was changed.'); }
    finally { event.target.value = ''; }
  });
  $('#reset-data').addEventListener('click', async () => {
    if (!confirm('Permanently remove every check-in, reflection and custom habit? Export a backup first.')) return;
    if (window.ResetMoments) await window.ResetMoments.clearAllPhotos();
    state = C.initialState(); storageAvailable = true; selectedDay = 1; category = 'All'; save(); renderManage(); render(); $('#start-date').value = state.start; toast('A fresh chapter starts today.');
  });
  $('#moment-photo-btn')?.addEventListener('click', () => $('#moment-photo-file').click());
  $('#moment-photo-file')?.addEventListener('change', async event => {
    const file = event.target.files[0];
    if (!file || !window.ResetMoments || !canLog()) return;
    try {
      const existing = await window.ResetMoments.getDayPhotos(selectedDay);
      if (existing.length >= window.ResetMoments.MAX_PHOTOS_PER_DAY) {
        toast('Maximum 3 photos per day.');
        return;
      }
      const compressed = await window.ResetMoments.compressMomentImage(file);
      await window.ResetMoments.setDayPhotos(selectedDay, [...existing, compressed]);
      renderMomentPhotos(selectedDay, true);
      toast('Happy moment photo saved on this device.');
    } catch (err) {
      toast(err.message || 'Could not add photo.');
    } finally {
      event.target.value = '';
    }
  });
  $('#moment-photos-strip')?.addEventListener('click', async event => {
    const delBtn = event.target.closest('[data-del-moment-photo]');
    if (!delBtn || !window.ResetMoments || !canLog()) return;
    const idx = Number(delBtn.dataset.delMomentPhoto);
    const existing = await window.ResetMoments.getDayPhotos(selectedDay);
    const next = existing.filter((_, i) => i !== idx);
    await window.ResetMoments.setDayPhotos(selectedDay, next);
    renderMomentPhotos(selectedDay, true);
    toast('Photo removed.');
  });
  $('#replay-memories-btn')?.addEventListener('click', openMemoriesReplay);
  $('#memories-timeline')?.addEventListener('click', event => {
    const btn = event.target.closest('[data-jump-memory-day]');
    if (!btn) return;
    selectedDay = Number(btn.dataset.jumpMemoryDay);
    $('#memories-dialog')?.close();
    if (view !== 'today') { location.hash = 'today'; setView('today'); }
    else render();
  });
  let speechRecognition = null;
  let isListening = false;
  $('#voice-note-btn')?.addEventListener('click', () => {
    if (!canLog()) return;
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      toast('Voice dictation is not supported in this browser — use your keyboard mic or type.');
      return;
    }
    if (isListening && speechRecognition) {
      speechRecognition.stop();
      return;
    }
    speechRecognition = new SpeechRec();
    speechRecognition.continuous = true;
    speechRecognition.interimResults = false;
    speechRecognition.lang = navigator.language || 'en-IN';
    const btn = $('#voice-note-btn');
    const baseText = $('#daily-note').value.trim();
    let transcriptAcc = '';
    speechRecognition.onstart = () => {
      isListening = true;
      btn.classList.add('listening');
      btn.setAttribute('aria-pressed', 'true');
      $('#note-status').textContent = 'Listening... tap mic to stop.';
    };
    speechRecognition.onresult = event => {
      let latest = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) latest += `${event.results[i][0].transcript} `;
      }
      if (latest.trim()) {
        transcriptAcc += latest;
        const combined = baseText ? `${baseText}\n${transcriptAcc.trim()}` : transcriptAcc.trim();
        $('#daily-note').value = combined.slice(0, 5000);
        state.notes[selectedDay] = $('#daily-note').value;
        save();
      }
    };
    speechRecognition.onerror = () => {
      toast('Could not capture voice. Check microphone permission.');
    };
    speechRecognition.onend = () => {
      isListening = false;
      btn.classList.remove('listening');
      btn.setAttribute('aria-pressed', 'false');
      $('#note-status').textContent = state.notes[selectedDay] ? 'Saved on this device.' : 'Just for you · Stored locally.';
    };
    speechRecognition.start();
  });
  function getOnboarded() {
    try { return localStorage.getItem(ONBOARDED_KEY) === '1'; } catch { return false; }
  }
  function setOnboarded() {
    try { localStorage.setItem(ONBOARDED_KEY, '1'); } catch {}
  }
  const TOUR_STEPS = [
    {
      view: 'today',
      selector: '#blueprint-button',
      title: '1. Pick your 90-day Blueprint',
      desc: 'Start here to switch from a general tracker to a focused Exam Sprint, Body Reset, or 5AM Discipline protocol.'
    },
    {
      view: 'today',
      selector: '#habit-list',
      title: '2. Tick & log your daily habits',
      desc: 'Tap ✓ Done or ✕ Missed right here. Completing 100% of a day triggers your shareable milestone pop-up!'
    },
    {
      view: 'today',
      selector: '.reflection',
      title: '3. Log your daily reflection',
      desc: 'Write down your wins, study notes, or mindset thoughts here — saved privately on your device.'
    },
    {
      view: 'journey',
      selector: '#journey-grid',
      title: '4. View your 90-day journey grid',
      desc: 'Every day from Day 1 to Day 90 appears here, along with your 7, 30, 60, and 90-day milestones.'
    },
    {
      view: 'insights',
      selector: '#weekly-chart',
      title: '5. Check your weekly insights',
      desc: 'Track your 13-week consistency bars and habit-by-habit completion percentage here.'
    },
    {
      view: 'today',
      selector: '#share-button',
      title: '6. Flex your streak on Insta & Snap',
      desc: 'Drop your daily wins straight on Instagram Stories, Snapchat, or WhatsApp with clean Reset 90 frames & your own photo.'
    },
    {
      view: 'today',
      selector: '#settings-button',
      title: '7. Settings & device backup',
      desc: 'Change your start date, add or edit habits, and export/import a JSON backup from here.'
    }
  ];
  function positionTourStep() {
    const layer = $('#tour-layer');
    if (!layer || layer.hidden) return;
    const step = TOUR_STEPS[onboardingStep];
    const target = $(step.selector);
    if (!target) return;
    const rect = target.getBoundingClientRect();
    const pad = 6;
    const spotlight = $('#tour-spotlight');
    spotlight.style.top = `${Math.max(4, rect.top - pad)}px`;
    spotlight.style.left = `${Math.max(4, rect.left - pad)}px`;
    spotlight.style.width = `${Math.min(window.innerWidth - 8, rect.width + pad * 2)}px`;
    spotlight.style.height = `${Math.min(window.innerHeight - 8, rect.height + pad * 2)}px`;

    const popover = $('#tour-popover');
    const popW = Math.min(340, window.innerWidth - 24);
    const popH = popover.offsetHeight || 190;
    let top = rect.bottom + 14;
    if (top + popH > window.innerHeight - 12) {
      top = Math.max(12, rect.top - popH - 14);
    }
    let left = Math.min(Math.max(12, rect.left), window.innerWidth - popW - 12);
    popover.style.top = `${top}px`;
    popover.style.left = `${left}px`;
  }
  function renderOnboardingStep() {
    const step = TOUR_STEPS[onboardingStep];
    if (view !== step.view) setView(step.view);
    const target = $(step.selector);
    $('#tour-step-label').textContent = `STEP ${onboardingStep + 1} OF ${TOUR_STEPS.length}`;
    $('#tour-title').textContent = step.title;
    $('#tour-desc').textContent = step.desc;
    $('#tour-prev').hidden = onboardingStep === 0;
    $('#tour-next').textContent = onboardingStep === TOUR_STEPS.length - 1 ? 'Finish' : 'Next';
    icons();
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    setTimeout(positionTourStep, 180);
  }
  function openOnboarding(startAt = 0) {
    const layer = $('#tour-layer');
    if (!layer) return;
    onboardingStep = startAt;
    layer.hidden = false;
    renderOnboardingStep();
  }
  function closeOnboarding(markSeen = true) {
    if (markSeen) setOnboarded();
    const layer = $('#tour-layer');
    if (layer) layer.hidden = true;
    if (view !== 'today') setView('today');
  }
  function openDayComplete() {
    const dialog = $('#day-complete-dialog');
    if (!dialog) return;
    const overall = C.analytics(state);
    $('#day-complete-eyebrow').textContent = `DAY ${selectedDay} / 90 COMPLETE`;
    $('#day-complete-copy').textContent = selectedDay === 90
      ? 'You completed all 90 days of Reset 90! Share your Day 90 graduation card on social media.'
      : `You finished 100% of your habits for Day ${selectedDay}. Share your progress card on Instagram Stories or WhatsApp!`;
    $('#day-complete-streak-text').textContent = `${overall.streak} ${overall.streak === 1 ? 'day' : 'days'} streak`;
    dialog.showModal();
    icons();
  }
  function openBlueprints() {
    const list = $('#blueprint-list');
    if (!list || !C.BLUEPRINTS) return;
    const activeId = state.blueprint || 'personal';
    list.innerHTML = Object.values(C.BLUEPRINTS).map(bp => {
      const isActive = bp.id === activeId;
      const pills = bp.habits.map(h => `<span class="blueprint-pill">${escape(h.name)}</span>`).join('');
      return `<article class="blueprint-card ${isActive ? 'active' : ''}">
        <div class="blueprint-head">
          <div><h3>${escape(bp.name)}</h3><p class="muted small">${escape(bp.subtitle)}</p></div>
          <span class="blueprint-badge">${escape(bp.badge)}</span>
        </div>
        <div class="blueprint-habits">${pills}</div>
        <button type="button" class="button ${isActive ? 'secondary' : 'primary'}" data-apply-blueprint="${escape(bp.id)}">
          ${isActive ? 'Reset to this blueprint' : 'Use this blueprint'}
        </button>
      </article>`;
    }).join('');
    $('#blueprint-dialog').showModal();
  }
  function renderSharePreview() {
    const canvas = $('#share-preview');
    if (!canvas || !window.ResetShareCard) return;
    const draw = () => window.ResetShareCard.renderShareCard(canvas, {
      state,
      day: selectedDay,
      template: shareTemplate,
      bgImage: shareBgImage,
      displayName: profile.showOnCard ? profile.name : ''
    });
    draw();
    if (window.ResetShareCard.ensureBrandLogo) {
      window.ResetShareCard.ensureBrandLogo().then(() => draw());
    }
  }
  function openShareCard() {
    document.querySelectorAll('[data-share-template]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.shareTemplate === shareTemplate);
    });
    renderSharePreview();
    $('#share-dialog').showModal();
    icons();
  }
  function canvasToPngBlob(canvas) {
    return new Promise((resolve, reject) => {
      canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('PNG export failed'))), 'image/png');
    });
  }
  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  window.addEventListener('hashchange', () => setView(location.hash.slice(1)));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
  $('#blueprint-button')?.addEventListener('click', openBlueprints);
  $('#share-button')?.addEventListener('click', openShareCard);
  $('#day-complete-share')?.addEventListener('click', () => {
    $('#day-complete-dialog')?.close();
    openShareCard();
  });
  $('#blueprint-list')?.addEventListener('click', event => {
    const btn = event.target.closest('[data-apply-blueprint]');
    if (!btn) return;
    const blueprintId = btn.dataset.applyBlueprint;
    if (Object.keys(state.entries).length && !confirm('Switch blueprint? This replaces your current habit list and resets check-ins for a fresh 90-day sprint.')) return;
    const next = C.applyBlueprint(state, blueprintId, { start: state.start });
    if (!next) return;
    state = next;
    category = 'All';
    save();
    render();
    $('#blueprint-dialog').close();
    toast(`Blueprint applied: ${C.BLUEPRINTS[blueprintId].name}`);
  });
  document.querySelectorAll('[data-share-template]').forEach(btn => {
    btn.addEventListener('click', () => {
      shareTemplate = btn.dataset.shareTemplate;
      document.querySelectorAll('[data-share-template]').forEach(item => {
        item.classList.toggle('active', item === btn);
      });
      renderSharePreview();
    });
  });
  $('#share-bg-pick')?.addEventListener('click', () => $('#share-bg-file').click());
  $('#share-bg-file')?.addEventListener('change', async event => {
    const file = event.target.files[0];
    if (!file || !window.ResetShareCard) return;
    try {
      shareBgImage = await window.ResetShareCard.loadImageFile(file);
      $('#share-bg-clear').hidden = false;
      renderSharePreview();
    } catch (err) {
      toast(err.message || 'Could not load photo.');
    } finally {
      event.target.value = '';
    }
  });
  $('#share-bg-clear')?.addEventListener('click', () => {
    shareBgImage = null;
    $('#share-bg-clear').hidden = true;
    renderSharePreview();
  });
  $('#share-download')?.addEventListener('click', async () => {
    try {
      const blob = await canvasToPngBlob($('#share-preview'));
      downloadBlob(blob, `reset90-day-${selectedDay}-${shareTemplate}.png`);
      toast('Story card PNG downloaded.');
    } catch {
      toast('Could not export Story card.');
    }
  });
  $('#share-native')?.addEventListener('click', async () => {
    try {
      const blob = await canvasToPngBlob($('#share-preview'));
      const filename = `reset90-day-${selectedDay}.png`;
      const file = new File([blob], filename, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
        await navigator.share({
          files: [file],
          title: 'Reset 90',
          text: `Day ${selectedDay} / 90 on Reset 90 — reset90.co.in`
        });
      } else {
        downloadBlob(blob, filename);
        toast('Direct share not supported here — PNG downloaded instead.');
      }
    } catch (err) {
      if (err && err.name !== 'AbortError') toast('Could not share Story card.');
    }
  });
  $('#tour-next')?.addEventListener('click', () => {
    if (onboardingStep < TOUR_STEPS.length - 1) {
      onboardingStep += 1;
      renderOnboardingStep();
    } else {
      closeOnboarding(true);
      toast('Welcome to Reset 90. Day 1 starts now!');
    }
  });
  $('#tour-prev')?.addEventListener('click', () => {
    if (onboardingStep > 0) {
      onboardingStep -= 1;
      renderOnboardingStep();
    }
  });
  $('#tour-skip')?.addEventListener('click', () => closeOnboarding(true));
  $('#tour-skip-x')?.addEventListener('click', () => closeOnboarding(true));
  window.addEventListener('resize', positionTourStep);
  window.addEventListener('scroll', positionTourStep, { passive: true });
  $('#replay-onboarding')?.addEventListener('click', () => {
    $('#settings-dialog')?.close();
    openOnboarding(0);
  });
  function applyPalette(paletteId, announce = false) {
    const p = PALETTES.find(item => item.id === paletteId) || PALETTES[0];
    document.documentElement.dataset.palette = p.id;
    const labelEl = $('#palette-name');
    if (labelEl) labelEl.textContent = p.name;
    try { localStorage.setItem(PALETTE_KEY, p.id); } catch {}
    if (announce) toast(`Palette: ${p.label}`);
  }
  try { applyPalette(localStorage.getItem(PALETTE_KEY) || 'kyoto'); } catch { applyPalette('kyoto'); }
  $('#today-ring')?.addEventListener('click', () => {
    const nextRow = Array.from(document.querySelectorAll('.habit-row')).find(row => {
      const id = row.dataset.habitRow;
      const st = state.entries[selectedDay]?.[id];
      return st !== 'done' && st !== 'rescue';
    });
    if (nextRow) {
      nextRow.scrollIntoView({ behavior: 'smooth', block: 'center' });
      nextRow.classList.remove('focus-pulse');
      void nextRow.offsetWidth;
      nextRow.classList.add('focus-pulse');
    } else {
      toast('All rituals locked in for today!');
    }
  });
  function applyTheme(theme) {
    const next = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', next);
    const btn = $('#theme-toggle');
    if (btn) btn.innerHTML = icon(next === 'dark' ? 'sun' : 'moon');
    try { localStorage.setItem(THEME_KEY, next); } catch {}
    icons();
  }
  try { applyTheme(localStorage.getItem(THEME_KEY) || 'light'); } catch { applyTheme('light'); }
  $('#theme-toggle')?.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    applyTheme(current === 'dark' ? 'light' : 'dark');
  });
  function setWidgetStyle(style) {
    if (!['obsidian', 'sage', 'midnight', 'sunset'].includes(style)) return;
    activeWidgetStyle = style;
    try { localStorage.setItem(WIDGET_STYLE_KEY, style); } catch {}
    syncNativeAndPreviewWidget();
  }
  document.querySelectorAll('[data-widget-style]').forEach(btn => {
    btn.addEventListener('click', () => setWidgetStyle(btn.dataset.widgetStyle));
  });
  $('#widget-gallery')?.addEventListener('click', event => {
    const card = event.target.closest('[data-widget-pick]');
    if (card) setWidgetStyle(card.dataset.widgetPick);
  });
  document.querySelectorAll('[data-journey-mode]').forEach(btn => {
    btn.addEventListener('click', () => {
      journeyMode = btn.dataset.journeyMode === 'grid' ? 'grid' : 'calendar';
      try { localStorage.setItem(JOURNEY_MODE_KEY, journeyMode); } catch {}
      renderJourney();
      icons();
    });
  });
  function syncSoundButton() {
    const btn = $('#sound-toggle');
    if (!btn) return;
    btn.innerHTML = icon(soundEnabled ? 'volume-2' : 'volume-x');
    btn.setAttribute('aria-pressed', String(soundEnabled));
    icons();
  }
  syncSoundButton();
  $('#sound-toggle')?.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    try { localStorage.setItem(SOUND_KEY, soundEnabled ? '1' : '0'); } catch {}
    syncSoundButton();
    if (soundEnabled) playLockSound('done');
    toast(soundEnabled ? 'Lock-in sound & haptics on.' : 'Sound muted.');
  });
  $('#shields-pill')?.addEventListener('click', () => {
    const shields = C.shieldsCount ? C.shieldsCount(state) : 0;
    const stats = C.analytics(state);
    let totalRescues = 0;
    for (let d = 1; d <= stats.elapsed; d++) totalRescues += C.rescueCount(state, d);
    const leftInShield = 3 - (totalRescues % 3);
    toast(`🛡️ ${shields} Shield(s) · ${totalRescues} Mini used (${leftInShield} more Mini = -1 Shield) · Every 7-day streak = +1 Shield.`);
  });
  $('#pending-filter')?.addEventListener('click', () => {
    pendingOnly = !pendingOnly;
    $('#pending-filter').classList.toggle('active', pendingOnly);
    $('#pending-filter').setAttribute('aria-pressed', String(pendingOnly));
    renderDaily();
    icons();
  });
  document.querySelectorAll('.effort-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      $('#effort-pill').hidden = true;
      toast(btn.dataset.effort === 'tough' ? 'Tough days build the strongest discipline.' : 'Momentum locked in!');
    });
  });
  function playIntroChime() {
    if (!soundEnabled || !audioUnlockedByGesture) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const now = audioCtx.currentTime;
      const playTone = (freq, start, dur, vol) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(vol, start + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(start);
        osc.stop(start + dur + 0.02);
      };
      // Original subtle two-note Reset 90 harmonic pulse
      playTone(130.81, now, 0.55, 0.08);
      playTone(261.63, now + 0.14, 0.65, 0.06);
      playTone(392.0, now + 0.28, 0.72, 0.04);
    } catch {}
  }
  let splashTimer;
  let splashCountTimer;
  function hideLaunchSplash() {
    const splash = $('#launch-splash');
    if (!splash || splash.hidden) return;
    clearTimeout(splashTimer);
    clearInterval(splashCountTimer);
    splash.classList.add('is-leaving');
    setTimeout(() => { splash.hidden = true; splash.classList.remove('is-leaving'); }, 460);
  }
  function runLaunchSplash() {
    const splash = $('#launch-splash');
    if (!splash) return;
    splash.hidden = false;
    splash.classList.remove('is-leaving');
    const sweep = splash.querySelector('.splash-mark-sweep');
    const word = splash.querySelector('.splash-wordmark');
    const counterEl = $('#splash-counter');
    [sweep, word].forEach(el => {
      if (!el) return;
      el.style.animation = 'none';
      void el.offsetWidth;
      el.style.animation = '';
    });
    clearInterval(splashCountTimer);
    const startMs = Date.now();
    const durationMs = 1050;
    if (counterEl) counterEl.textContent = 'DAY 01';
    splashCountTimer = setInterval(() => {
      const progress = Math.min(1, (Date.now() - startMs) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const day = Math.max(1, Math.min(90, Math.round(1 + eased * 89)));
      if (counterEl) counterEl.textContent = `DAY ${String(day).padStart(2, '0')}`;
      if (progress >= 1) clearInterval(splashCountTimer);
    }, 30);
    playIntroChime();
    clearTimeout(splashTimer);
    splashTimer = setTimeout(hideLaunchSplash, 1900);
  }
  $('#splash-skip')?.addEventListener('click', hideLaunchSplash);
  $('#replay-splash')?.addEventListener('click', () => {
    $('#settings-dialog')?.close();
    runLaunchSplash();
  });
  const PLAN_KEY = 'reset90.plan_preview.v1';
  let previewPlan = 'pro';
  let planCurrency = 'INR';
  let billingCycle = '90d';
  try {
    const savedPlan = localStorage.getItem(PLAN_KEY);
    if (savedPlan === 'starter' || savedPlan === 'pro') previewPlan = savedPlan;
  } catch {}
  const PLAN_PRICES = {
    INR: {
      '90d': ['₹399', '/ 90 days', 'Matches one full 90-day reset · Save 33%'],
      annual: ['₹999', '/ year', 'Best value · ~₹83/mo · 7-day free trial'],
      monthly: ['₹199', '/ month', 'Flexible monthly billing · Cancel anytime']
    },
    USD: {
      '90d': ['$14.99', '/ 90 days', 'Matches one full 90-day reset · Save 28%'],
      annual: ['$29.99', '/ year', 'Best value · ~$2.50/mo · 7-day free trial'],
      monthly: ['$6.99', '/ month', 'Flexible monthly billing · Cancel anytime']
    }
  };
  function syncPlanUI() {
    const isPro = previewPlan === 'pro';
    document.querySelectorAll('[data-plan-select]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.planSelect === previewPlan);
    });
    document.querySelectorAll('[data-plan-currency]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.planCurrency === planCurrency);
    });
    document.querySelectorAll('[data-billing-cycle]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.billingCycle === billingCycle);
    });
    const starterCard = $('#plan-card-starter');
    const proCard = $('#plan-card-pro');
    if (starterCard) {
      starterCard.classList.toggle('is-selected', !isPro);
      starterCard.setAttribute('aria-pressed', String(!isPro));
    }
    if (proCard) {
      proCard.classList.toggle('is-selected', isPro);
      proCard.setAttribute('aria-pressed', String(isPro));
    }
    const statusBadge = $('#plan-status-badge');
    if (statusBadge) {
      statusBadge.textContent = isPro ? 'PREVIEW · PRO' : 'PREVIEW · STARTER';
      statusBadge.classList.toggle('is-live', isPro);
    }
    const profileBadge = $('#profile-plan-badge');
    if (profileBadge) {
      profileBadge.textContent = isPro ? 'PRO PREVIEW' : 'STARTER';
      profileBadge.classList.toggle('is-pro-tag', isPro);
      profileBadge.classList.toggle('is-live', !isPro);
    }
    const starterBtn = $('#starter-select-btn');
    if (starterBtn) {
      starterBtn.textContent = isPro ? 'Switch to Starter preview' : '✓ Active: Starter (Free)';
      starterBtn.classList.toggle('primary', !isPro);
      starterBtn.classList.toggle('secondary', isPro);
    }
    const proBtn = $('#pro-plan-cta');
    if (proBtn) {
      proBtn.textContent = isPro ? '✓ Active: Reset 90 Pro Preview' : 'Switch to Reset 90 Pro preview';
      proBtn.classList.toggle('primary', isPro);
      proBtn.classList.toggle('secondary', !isPro);
    }
    const [amount, unit, note] = PLAN_PRICES[planCurrency][billingCycle];
    if ($('#pro-price-main')) $('#pro-price-main').innerHTML = `${amount} <small>${unit}</small>`;
    if ($('#pro-price-alt')) $('#pro-price-alt').textContent = note;
  }
  function setPreviewPlan(nextPlan, notify = false) {
    if (nextPlan !== 'starter' && nextPlan !== 'pro') return;
    previewPlan = nextPlan;
    try { localStorage.setItem(PLAN_KEY, nextPlan); } catch {}
    syncPlanUI();
    if (notify) {
      toast(nextPlan === 'pro' ? 'Switched to Reset 90 Pro preview.' : 'Switched to Starter (Free) preview.');
    }
  }
  syncPlanUI();
  $('#plans-button')?.addEventListener('click', () => {
    syncPlanUI();
    $('#plans-dialog')?.showModal();
    icons();
  });
  document.querySelectorAll('[data-plan-select]').forEach(btn => {
    btn.addEventListener('click', () => setPreviewPlan(btn.dataset.planSelect, true));
  });
  document.querySelectorAll('[data-plan-card]').forEach(card => {
    card.addEventListener('click', event => {
      if (event.target.closest('button')) return;
      setPreviewPlan(card.dataset.planCard, true);
    });
    card.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        setPreviewPlan(card.dataset.planCard, true);
      }
    });
  });
  $('#starter-select-btn')?.addEventListener('click', () => setPreviewPlan('starter', true));
  $('#pro-plan-cta')?.addEventListener('click', () => setPreviewPlan('pro', true));
  document.querySelectorAll('[data-plan-currency]').forEach(btn => {
    btn.addEventListener('click', () => {
      planCurrency = btn.dataset.planCurrency === 'USD' ? 'USD' : 'INR';
      syncPlanUI();
    });
  });
  document.querySelectorAll('[data-billing-cycle]').forEach(btn => {
    btn.addEventListener('click', event => {
      event.stopPropagation();
      billingCycle = btn.dataset.billingCycle;
      syncPlanUI();
    });
  });
  function saveProfile() {
    try { localStorage.setItem(PROFILE_KEY, JSON.stringify(profile)); } catch {}
  }
  function getInitials(rawName) {
    const cleaned = (rawName || '').replace(/^@+/, '').trim();
    if (!cleaned) return 'YOU';
    const parts = cleaned.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return cleaned.slice(0, 2).toUpperCase();
  }
  function applyAvatarVisual(el) {
    if (!el) return;
    AVATAR_COLORS.forEach(c => el.classList.remove(`avatar-theme-${c}`));
    el.classList.add(`avatar-theme-${profile.color}`);
    el.textContent = getInitials(profile.name);
  }
  function syncProfileIdentityUI() {
    applyAvatarVisual($('#profile-button'));
    applyAvatarVisual($('#profile-avatar-preview'));
    if ($('#profile-display-name')) {
      $('#profile-display-name').textContent = profile.name.trim() || 'Your Space';
    }
    document.querySelectorAll('[data-avatar-color]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.avatarColor === profile.color);
    });
  }
  function refreshProfileBackupBadge() {
    const badge = $('#profile-backup-status');
    if (!badge) return;
    let last = '';
    try { last = localStorage.getItem(LAST_BACKUP_KEY) || ''; } catch {}
    const today = C.localDate();
    if (last === today) {
      badge.textContent = 'Backed up today';
      badge.className = 'micro-tag is-live';
    } else if (last) {
      badge.textContent = `Last: ${last}`;
      badge.className = 'micro-tag';
    } else {
      const loggedDays = Object.keys(state.entries || {}).length;
      badge.textContent = 'Never backed up';
      badge.className = loggedDays >= 3 ? 'micro-tag is-warn' : 'micro-tag';
    }
  }
  async function openProfileSheet() {
    const dialog = $('#profile-dialog');
    if (!dialog) return;
    syncProfileIdentityUI();
    $('#profile-name-input').value = profile.name;
    $('#profile-why-input').value = profile.why;
    $('#profile-show-on-card').checked = profile.showOnCard;

    const stats = C.analytics(state);
    let rescues = 0;
    for (let d = 1; d <= stats.elapsed; d++) rescues += C.rescueCount ? C.rescueCount(state, d) : 0;
    const pureDone = Math.max(0, stats.done - rescues);
    const totalXp = pureDone * 10 + rescues * 5;
    $('#profile-xp').textContent = `${totalXp} XP`;
    const bp = C.BLUEPRINTS && C.BLUEPRINTS[state.blueprint || 'personal'];
    $('#profile-blueprint-name').textContent = bp ? bp.name.replace(/\s*\(.*\)$/, '') : 'Personal';
    const shields = C.shieldsCount ? C.shieldsCount(state) : 0;
    $('#profile-shields').textContent = `🛡️ ${shields}`;

    const noteCount = Object.values(state.notes || {}).filter(n => typeof n === 'string' && n.trim()).length;
    let photoCount = 0;
    if (window.ResetMoments) {
      const allPhotos = await window.ResetMoments.getAllPhotos();
      photoCount = Object.values(allPhotos).reduce((sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0), 0);
    }
    $('#profile-memories-meta').textContent = photoCount ? `${noteCount} notes · ${photoCount} photos` : `${noteCount} notes`;

    refreshProfileBackupBadge();
    $('#profile-sound-meta').textContent = soundEnabled ? 'On' : 'Muted';
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    $('#profile-theme-meta').textContent = isDark ? 'Night' : 'Light';
    const dayNum = Math.max(1, stats.elapsed);
    const subject = encodeURIComponent(`Reset 90 Feedback (v1.0.0 · Day ${dayNum})`);
    const body = encodeURIComponent('Hi Reset 90 team,\n\n');
    $('#profile-feedback-link').href = `mailto:support.reset90@gmail.com?subject=${subject}&body=${body}`;

    dialog.showModal();
    icons();
  }
  syncProfileIdentityUI();
  $('#profile-button')?.addEventListener('click', openProfileSheet);
  $('#profile-name-input')?.addEventListener('input', event => {
    profile.name = event.target.value.slice(0, 40);
    saveProfile();
    syncProfileIdentityUI();
  });
  $('#profile-why-input')?.addEventListener('input', event => {
    profile.why = event.target.value.slice(0, 120);
    saveProfile();
  });
  $('#profile-show-on-card')?.addEventListener('change', event => {
    profile.showOnCard = Boolean(event.target.checked);
    saveProfile();
  });
  document.querySelectorAll('[data-avatar-color]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (!AVATAR_COLORS.includes(btn.dataset.avatarColor)) return;
      profile.color = btn.dataset.avatarColor;
      saveProfile();
      syncProfileIdentityUI();
    });
  });
  $('#profile-plan-badge')?.addEventListener('click', () => {
    $('#profile-dialog')?.close();
    $('#plans-dialog')?.showModal();
    icons();
  });
  $('#profile-memories-btn')?.addEventListener('click', () => {
    $('#profile-dialog')?.close();
    openMemoriesReplay();
  });
  $('#profile-share-btn')?.addEventListener('click', () => {
    $('#profile-dialog')?.close();
    openShareCard();
  });
  $('#profile-export-btn')?.addEventListener('click', () => $('#export-data')?.click());
  $('#profile-import-btn')?.addEventListener('click', () => $('#import-data')?.click());
  $('#profile-sound-toggle')?.addEventListener('click', () => {
    $('#sound-toggle')?.click();
    $('#profile-sound-meta').textContent = soundEnabled ? 'On' : 'Muted';
  });
  $('#profile-theme-toggle')?.addEventListener('click', () => {
    $('#theme-toggle')?.click();
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    $('#profile-theme-meta').textContent = isDark ? 'Night' : 'Light';
  });
  $('#profile-settings-btn')?.addEventListener('click', () => {
    $('#profile-dialog')?.close();
    openSettings();
  });
  $('#profile-tour-btn')?.addEventListener('click', () => {
    $('#profile-dialog')?.close();
    openOnboarding(0);
  });
  $('#profile-splash-btn')?.addEventListener('click', () => {
    $('#profile-dialog')?.close();
    runLaunchSplash();
  });
  setView(location.hash.slice(1));
  runLaunchSplash();
  if (!getOnboarded()) setTimeout(() => openOnboarding(0), 2150);
  if (startupMessage) { $('#save-status').textContent = 'Not saved - export a backup'; toast(startupMessage); }
})();