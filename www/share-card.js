(function (root) {
  'use strict';

  const WIDTH = 1080;
  const HEIGHT = 1920;
  const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
  const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

  function drawRoundedRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function drawWatermark(ctx, centerX, baseY, opacity = 0.95) {
    ctx.save();
    ctx.globalAlpha = opacity;

    const r = 30;
    const gap = 22;
    ctx.font = '700 38px "DM Sans", system-ui, -apple-system, sans-serif';
    const titleText = 'RESET 90';
    const titleW = ctx.measureText(titleText).width;

    ctx.font = '500 25px "DM Sans", system-ui, -apple-system, sans-serif';
    const urlText = 'reset90.co.in';
    const urlW = ctx.measureText(urlText).width;

    const textW = Math.max(titleW, urlW);
    const totalW = r * 2 + gap + textW;
    const startX = centerX - totalW / 2;
    const iconX = startX + r;
    const iconY = baseY;

    // Subtle frosted dark pill so watermark pops cleanly on any photo
    const padX = 28;
    const padY = 18;
    drawRoundedRect(ctx, startX - padX, baseY - r - padY, totalW + padX * 2, r * 2 + padY * 2, 24);
    ctx.fillStyle = 'rgba(10, 10, 13, 0.52)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Enso-style broken reset ring + geometric "90" mark
    ctx.strokeStyle = '#F5F5F7';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(iconX, iconY, r - 2, -Math.PI * 0.72, Math.PI * 0.42);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(iconX, iconY, r - 2, Math.PI * 0.65, Math.PI * 1.15);
    ctx.stroke();

    // Vermilion diamond accent
    ctx.save();
    ctx.translate(iconX + (r - 4) * Math.cos(-Math.PI * 0.25), iconY + (r - 4) * Math.sin(-Math.PI * 0.25));
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#FF3B30';
    ctx.fillRect(-5, -5, 10, 10);
    ctx.restore();

    // "90" inside ring
    ctx.fillStyle = '#F5F5F7';
    ctx.font = '700 24px "DM Sans", system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('90', iconX, iconY + 1);

    // Brand lockup text
    const textX = startX + r * 2 + gap;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#F5F5F7';
    ctx.font = '700 38px "DM Sans", system-ui, -apple-system, sans-serif';
    ctx.fillText(titleText, textX, iconY - 1);

    ctx.fillStyle = 'rgba(245, 245, 247, 0.82)';
    ctx.font = '500 25px "DM Sans", system-ui, -apple-system, sans-serif';
    ctx.fillText(urlText, textX, iconY + 29);

    ctx.restore();
  }

  function drawDotMatrix(ctx, state, selectedDay, startX, startY, cols, cellGap, dotRadius) {
    const C = root.ResetCore;
    for (let i = 0; i < 90; i++) {
      const day = i + 1;
      const col = i % cols;
      const row = Math.floor(i / cols);
      const cx = startX + col * cellGap;
      const cy = startY + row * cellGap;
      const stats = C.dayStats(state, day);

      ctx.beginPath();
      ctx.arc(cx, cy, dotRadius, 0, Math.PI * 2);

      if (day === selectedDay) {
        ctx.fillStyle = '#FF3B30';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 59, 48, 0.35)';
        ctx.lineWidth = 8;
        ctx.stroke();
      } else if (day < selectedDay && stats.percent === 100) {
        ctx.fillStyle = '#F5F5F7';
        ctx.fill();
      } else if (day < selectedDay && stats.done > 0) {
        ctx.fillStyle = 'rgba(245, 245, 247, 0.45)';
        ctx.fill();
      } else {
        ctx.strokeStyle = 'rgba(245, 245, 247, 0.2)';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
    }
  }

  function drawCoverImage(ctx, img) {
    const scale = Math.max(WIDTH / img.width, HEIGHT / img.height);
    const drawW = img.width * scale;
    const drawH = img.height * scale;
    const offsetX = (WIDTH - drawW) / 2;
    const offsetY = (HEIGHT - drawH) / 2;
    ctx.drawImage(img, offsetX, offsetY, drawW, drawH);

    // Subtle dark gradient vignette for crisp typography legibility
    const grad = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    grad.addColorStop(0, 'rgba(10, 10, 13, 0.35)');
    grad.addColorStop(0.55, 'rgba(10, 10, 13, 0.45)');
    grad.addColorStop(1, 'rgba(10, 10, 13, 0.85)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  }

  function drawSubtleGrid(ctx) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
    ctx.lineWidth = 1;
    for (let x = 90; x < WIDTH; x += 90) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, HEIGHT);
      ctx.stroke();
    }
    for (let y = 90; y < HEIGHT; y += 90) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(WIDTH, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function getBlueprintLabel(state) {
    const C = root.ResetCore;
    if (state.blueprint && C.BLUEPRINTS && C.BLUEPRINTS[state.blueprint]) {
      return C.BLUEPRINTS[state.blueprint].badge;
    }
    return 'PERSONAL RESET';
  }

  function getCompletedHabitNames(state, day) {
    const entries = state.entries[day] || {};
    return state.habits
      .filter(h => entries[h.id] === 'done')
      .slice(0, 3)
      .map(h => h.name);
  }

  function renderShareCard(canvas, { state, day, template = 'obsidian', bgImage = null, displayName = '' }) {
    const C = root.ResetCore;
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, WIDTH, HEIGHT);

    const dayNum = Math.max(1, Math.min(90, Number(day) || 1));
    const dayStr = String(dayNum).padStart(2, '0');
    const overall = C.analytics(state);
    const todayStats = C.dayStats(state, dayNum);
    const badge = getBlueprintLabel(state);
    const doneHabits = getCompletedHabitNames(state, dayNum);
    const cleanName = typeof displayName === 'string' ? displayName.trim().slice(0, 32) : '';

    if (template === 'transparent') {
      if (bgImage) {
        drawCoverImage(ctx, bgImage);
      }
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(245, 245, 247, 0.8)';
      ctx.font = '600 28px "DM Sans", system-ui, sans-serif';
      ctx.fillText(`90-DAY SPRINT  ·  ${badge}`, WIDTH / 2, 1210);

      ctx.fillStyle = '#F5F5F7';
      ctx.font = '700 132px "DM Sans", system-ui, sans-serif';
      ctx.fillText(`DAY ${dayStr} / 90`, WIDTH / 2, 1345);

      // Minimal progress bar with red tip
      const barW = 720;
      const barH = 12;
      const barX = (WIDTH - barW) / 2;
      const barY = 1395;
      drawRoundedRect(ctx, barX, barY, barW, barH, 6);
      ctx.fillStyle = 'rgba(245, 245, 247, 0.22)';
      ctx.fill();

      const fillW = Math.max(24, Math.round((dayNum / 90) * barW));
      drawRoundedRect(ctx, barX, barY, fillW, barH, 6);
      ctx.fillStyle = '#F5F5F7';
      ctx.fill();

      ctx.fillStyle = '#FF3B30';
      ctx.beginPath();
      ctx.arc(barX + fillW, barY + barH / 2, 10, 0, Math.PI * 2);
      ctx.fill();

      const summaryLine = doneHabits.length
        ? doneHabits.map(name => `✓ ${name.slice(0, 18)}`).join('   ')
        : `${todayStats.done}/${state.habits.length} habits completed today`;
      ctx.fillStyle = 'rgba(245, 245, 247, 0.9)';
      ctx.font = '500 28px "DM Sans", system-ui, sans-serif';
      ctx.fillText(summaryLine, WIDTH / 2, 1480);

      if (cleanName) {
        ctx.fillStyle = 'rgba(245, 245, 247, 0.72)';
        ctx.font = '600 24px "DM Sans", system-ui, sans-serif';
        ctx.fillText(cleanName.toUpperCase(), WIDTH / 2, 1655);
      }
      drawWatermark(ctx, WIDTH / 2, 1730, 0.92);
      return;
    }

    if (template === 'milestone') {
      if (bgImage) {
        drawCoverImage(ctx, bgImage);
      } else {
        ctx.fillStyle = '#0A0A0D';
        ctx.fillRect(0, 0, WIDTH, HEIGHT);
      }
      drawSubtleGrid(ctx);

      // Top red badge
      drawRoundedRect(ctx, WIDTH / 2 - 170, 180, 340, 52, 26);
      ctx.fillStyle = 'rgba(255, 59, 48, 0.16)';
      ctx.fill();
      ctx.strokeStyle = '#FF3B30';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#FF3B30';
      ctx.font = '700 22px "DM Sans", system-ui, sans-serif';
      ctx.fillText(`${badge}  ·  ${overall.percent}% COMPLETE`, WIDTH / 2, 214);

      ctx.fillStyle = '#F5F5F7';
      ctx.font = '700 154px "DM Sans", system-ui, sans-serif';
      ctx.fillText(`${dayStr} / 90`, WIDTH / 2, 410);

      ctx.fillStyle = 'rgba(245, 245, 247, 0.68)';
      ctx.font = '500 30px "DM Sans", system-ui, sans-serif';
      ctx.fillText(dayNum === 90 ? 'RESET COMPLETE' : 'DAYS LOCKED IN', WIDTH / 2, 468);

      // Exact 10x9 = 90 dot matrix
      drawDotMatrix(ctx, state, dayNum, 180, 600, 10, 80, 20);

      // 3 Stat blocks
      const statsY = 1420;
      const colsX = [240, 540, 840];
      const statItems = [
        [`${overall.streak}d`, 'CURRENT STREAK'],
        [`${overall.best}d`, 'BEST STREAK'],
        [`${overall.done}`, 'PROMISES KEPT']
      ];
      statItems.forEach(([val, lbl], idx) => {
        ctx.fillStyle = '#F5F5F7';
        ctx.font = '700 58px "DM Sans", system-ui, sans-serif';
        ctx.fillText(val, colsX[idx], statsY);
        ctx.fillStyle = 'rgba(245, 245, 247, 0.56)';
        ctx.font = '600 20px "DM Sans", system-ui, sans-serif';
        ctx.fillText(lbl, colsX[idx], statsY + 40);
      });

      if (cleanName) {
        ctx.fillStyle = 'rgba(245, 245, 247, 0.68)';
        ctx.font = '600 24px "DM Sans", system-ui, sans-serif';
        ctx.fillText(cleanName.toUpperCase(), WIDTH / 2, 1660);
      }
      drawWatermark(ctx, WIDTH / 2, 1735, 0.9);
      return;
    }

    // Default: 'obsidian' frosted dark card
    if (bgImage) {
      drawCoverImage(ctx, bgImage);
    } else {
      const bgGrad = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
      bgGrad.addColorStop(0, '#09090C');
      bgGrad.addColorStop(1, '#14151B');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }
    drawSubtleGrid(ctx);

    // Floating frosted obsidian card
    const cardX = 90;
    const cardY = 260;
    const cardW = 900;
    const cardH = 1380;
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 48);
    ctx.fillStyle = bgImage ? 'rgba(13, 13, 17, 0.84)' : 'rgba(18, 19, 25, 0.95)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(245, 245, 247, 0.65)';
    ctx.font = '600 24px "DM Sans", system-ui, sans-serif';
    ctx.fillText(`90-DAY SPRINT  ·  ${badge}`, WIDTH / 2, cardY + 95);

    ctx.fillStyle = '#F5F5F7';
    ctx.font = '700 108px "DM Sans", system-ui, sans-serif';
    ctx.fillText(`DAY ${dayStr} / 90`, WIDTH / 2, cardY + 225);

    // Exact 10x9 = 90 dot matrix centered inside card
    drawDotMatrix(ctx, state, dayNum, 225, cardY + 335, 10, 70, 17);

    // Habit pills (up to 3)
    const pillStartY = cardY + 1015;
    if (doneHabits.length) {
      doneHabits.forEach((name, idx) => {
        const py = pillStartY + idx * 68;
        drawRoundedRect(ctx, WIDTH / 2 - 280, py, 560, 52, 26);
        ctx.fillStyle = 'rgba(245, 245, 247, 0.08)';
        ctx.fill();
        ctx.fillStyle = '#F5F5F7';
        ctx.font = '500 24px "DM Sans", system-ui, sans-serif';
        ctx.fillText(`✓  ${name.slice(0, 34)}`, WIDTH / 2, py + 34);
      });
    } else {
      ctx.fillStyle = 'rgba(245, 245, 247, 0.72)';
      ctx.font = '500 28px "DM Sans", system-ui, sans-serif';
      ctx.fillText(`${todayStats.done} of ${state.habits.length} daily promises kept`, WIDTH / 2, pillStartY + 80);
    }

    if (cleanName) {
      ctx.fillStyle = 'rgba(245, 245, 247, 0.68)';
      ctx.font = '600 22px "DM Sans", system-ui, sans-serif';
      ctx.fillText(cleanName.toUpperCase(), WIDTH / 2, cardY + cardH - 148);
    }
    drawWatermark(ctx, WIDTH / 2, cardY + cardH - 85, 0.85);
  }

  function validatePhotoFile(file) {
    if (!file) return { ok: false, error: 'No file selected.' };
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      return { ok: false, error: 'Only PNG, JPG, or WebP images are supported.' };
    }
    if (file.size > MAX_IMAGE_BYTES) {
      return { ok: false, error: 'Image must be smaller than 10 MB.' };
    }
    return { ok: true };
  }

  function loadImageFile(file) {
    const check = validatePhotoFile(file);
    if (!check.ok) return Promise.reject(new Error(check.error));
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Could not decode image file.'));
      };
      img.src = url;
    });
  }

  const api = {
    WIDTH,
    HEIGHT,
    renderShareCard,
    validatePhotoFile,
    loadImageFile
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ResetShareCard = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
