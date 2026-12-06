import {
  addActionButton,
  appendModelNote,
  clearFeedback,
  preserveTaskScroll,
  renderDragDropBoard,
  scaledMetricPenalty,
  scaledPenalty,
  setEduFeedback,
  type DndItemDef,
  type DndSlotDef,
  type TaskContext,
  type TaskController,
} from './common';

// ============================================================================
// ЗАДАНИЕ 1: «Установка геодезических приборов» (Сборка + горизонтирование уровня)
// ============================================================================
function geodesyTask1(ctx: TaskContext): TaskController {
  const items: (DndItemDef & { step: number; why: string })[] = [
    {
      id: 'tripod',
      step: 1,
      label: 'Геодезический штатив',
      icon: '📐',
      sub: 'Опора над репером РП-0',
      color: '#f59e0b',
      why: 'Ножки штатива надёжно заглубляют в грунт точно над центром геодезического репера РП-0.',
    },
    {
      id: 'station',
      step: 2,
      label: 'Электронный тахеометр',
      icon: '🔭',
      sub: 'Крепление становым винтом',
      color: '#38bdf8',
      why: 'Тахеометр закрепляется на головке штатива для измерения горизонтальных/вертикальных углов и расстояний.',
    },
    {
      id: 'prism',
      step: 3,
      label: 'Веха с отражателем-призмой',
      icon: '🎯',
      sub: 'На контрольные точки РП-1..3',
      color: '#10b981',
      why: 'Отражательная призма возвращает лазерный импульс дальномера точно в объектив тахеометра.',
    },
  ];

  const slotDefs = [
    { slotId: 'gs_1', acceptItemId: 'tripod', label: 'Позиция 1: Базовый пункт РП-0 (основание)' },
    { slotId: 'gs_2', acceptItemId: 'station', label: 'Позиция 2: Площадка штатива (прибор)' },
    { slotId: 'gs_3', acceptItemId: 'prism', label: 'Позиция 3: Точки на трассе и мосту' },
  ];

  const placedIds = new Set<string>();
  const scrambled = [items[1], items[2], items[0]];
  let selectedItemId: string | null = null;
  let stage = 0;
  let bubbleX = 4; // -5..5
  let bubbleY = -3; // -5..5
  let leveled = false;
  let cleanupDnd: (() => void) | null = null;

  const tol = ctx.difficulty === 'expert' ? 0 : 1;

  const sync3D = () => {
    ctx.world.setGeodesyState({
      visible: true,
      tripodPlaced: stage >= 1,
      instrumentPlaced: stage >= 2,
      prismPlaced: stage >= 3,
      leveled,
      aimTargetIdx: leveled ? 0 : null,
    });
  };

  const handleDropAttempt = (itemId: string, slotId: string) => {
    const slot = slotDefs.find((s) => s.slotId === slotId);
    const item = items.find((i) => i.id === itemId);
    if (!slot || !item) return;

    if (slot.acceptItemId !== itemId || item.step !== stage + 1) {
      ctx.audio.play('warning');
      ctx.applyDelta({ quality: scaledMetricPenalty(ctx, -2) }, -scaledPenalty(ctx, 5));
      const need = items.find((i) => i.step === stage + 1)!;
      setEduFeedback(ctx.feedbackEl, {
        type: 'warn',
        summary: `Сначала установите «${need.label}» (шаг ${need.step}) на свою позицию!`,
        why: 'В геодезии сначала центрируют штатив над репером, затем ставят прибор и только после — вехи на точки.',
        practice: 'Нарушение порядка установки сбивает центрирование и даёт ошибку координат.',
      });
      selectedItemId = null;
      render();
      return;
    }

    placedIds.add(itemId);
    selectedItemId = null;
    stage = item.step;
    sync3D();
    ctx.audio.play('place');
    ctx.world.spawnBurst(11.5, 1.5, 4.4, 0x38bdf8);
    ctx.applyDelta({ quality: 3 }, 20);
    setEduFeedback(ctx.feedbackEl, {
      type: 'ok',
      summary: `Установлен узел ${stage}/3: «${item.label}» (+20 очков).`,
      why: item.why,
      practice: stage < 3 ? 'Продолжайте развёртывание станции.' : 'Теперь отгоризонтируйте прибор по круглому уровню!',
    });
    render();
  };

  const checkLevel = () => {
    const ok = Math.abs(bubbleX) <= tol && Math.abs(bubbleY) <= tol;
    if (ok && !leveled) {
      leveled = true;
      sync3D();
      ctx.audio.play('success');
      ctx.world.spawnBurst(11.5, 2.0, 4.4, 0x10b981);
      const bonus = !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
      ctx.applyDelta({ quality: 8, reliability: 6 }, 40 + bonus);
      ctx.setSiteStatus({
        stageTitle: 'Геодезическая станция готова!',
        message: 'Тахеометр отгоризонтирован, лазерный луч захвачен призмой.',
        nextHint: 'Переходите к выполнению замеров на площадке.',
        tone: 'ok',
      });
      setEduFeedback(ctx.feedbackEl, {
        type: 'ok',
        summary: `Прибор отгоризонтирован в допуске (+${40 + bonus} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`,
        why: 'Пузырёк круглого уровня в центре гарантирует вертикальность оси вращения тахеометра.',
        practice: 'Без точного горизонтирования любой угловой и высотный замер будет искажён.',
      });
      ctx.showMentor('Отличная юстировка! Станция РП-0 приведена в рабочее положение.');
    }
  };

  const render = () => preserveTaskScroll(() => {
    if (cleanupDnd) {
      cleanupDnd();
      cleanupDnd = null;
    }
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';

    if (stage < 3) {
      cleanupDnd = renderDragDropBoard({
        parent: ctx.container,
        items: scrambled,
        slots: slotDefs.map((s) => ({
          slotId: s.slotId,
          acceptItemId: s.acceptItemId,
          label: s.label,
          placedItem: placedIds.has(s.acceptItemId) ? items.find((i) => i.id === s.acceptItemId) ?? null : null,
        })),
        placedIds,
        selectedItemId,
        onSelectItem: (id) => {
          ctx.audio.play('click');
          selectedItemId = id;
          render();
        },
        onDropAttempt: handleDropAttempt,
        verticalSlots: true,
        slotsLabel: 'Порядок установки комплекта на площадке (с шага 1 к 3):',
      });
    } else {
      appendModelNote(
        ctx.container,
        `подъёмными винтами подведите пузырёк уровня в центр мишени (допуск ±${tol} дел.).`
      );

      const levelBox = document.createElement('div');
      levelBox.className = 'geodesy-level-box';
      const dist = Math.hypot(bubbleX, bubbleY);
      const inZone = Math.abs(bubbleX) <= tol && Math.abs(bubbleY) <= tol;
      levelBox.innerHTML = `
        <div class="geodesy-bubble-scope ${inZone ? 'ok' : ''}">
          <div class="geodesy-target-ring"></div>
          <div class="geodesy-bubble-dot" style="left:${50 + bubbleX * 7}%;top:${50 - bubbleY * 7}%"></div>
        </div>
        <div class="geodesy-screw-pad">
          <div class="choice-meta">
            <span class="tag-pill ${inZone ? 'green' : 'amber'}">Отклонение X: ${bubbleX}, Y: ${bubbleY} (d=${dist.toFixed(1)})</span>
          </div>
          <div class="mini-btn-row">
            <button type="button" class="btn-chip" data-dx="-1" data-dy="0">◀ Винт X−</button>
            <button type="button" class="btn-chip" data-dx="1" data-dy="0">Винт X+ ▶</button>
            <button type="button" class="btn-chip" data-dx="0" data-dy="1">▲ Винт Y+</button>
            <button type="button" class="btn-chip" data-dx="0" data-dy="-1">▼ Винт Y−</button>
          </div>
        </div>
      `;
      levelBox.querySelectorAll<HTMLButtonElement>('button[data-dx]').forEach((b) => {
        b.disabled = leveled;
        b.addEventListener('click', () => {
          if (leveled) return;
          ctx.audio.play('click');
          bubbleX = Math.max(-5, Math.min(5, bubbleX + Number(b.dataset.dx)));
          bubbleY = Math.max(-5, Math.min(5, bubbleY + Number(b.dataset.dy)));
          checkLevel();
          render();
        });
      });
      ctx.container.appendChild(levelBox);
    }

    if (leveled) {
      addActionButton(ctx.actionsEl, 'ДАЛЕЕ: ВЫПОЛНИТЬ ИЗМЕРЕНИЯ →', 'btn-primary', () => {
        ctx.audio.play('click');
        ctx.onTaskComplete();
      });
    }
  });

  return {
    mount: () => {
      ctx.world.setQualityState({ mode: 'hidden' });
      ctx.world.setBridgeTaskMode('complete', { style: 'arch', stage: 4 });
      ctx.world.setRoadConstructionStage(6, { compacted: true });
      ctx.world.setRoadEquipment({ markings: true, signs: true, guardrails: true, lights: true });
      ctx.world.setTrafficEnabled(false);
      sync3D();
      ctx.world.focusCamera('geodesy');
      ctx.setHeader(
        'ЗАДАНИЕ 1 ИЗ 5 • УСТАНОВКА ПРИБОРОВ',
        'Установи и отгоризонтируй тахеометр',
        'Разместите штатив, тахеометр и веху с призмой на площадке, а затем приведите пузырёк круглого уровня в центр.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() =>
        stage < 3
          ? 'Ставьте по порядку: 1) Штатив над репером РП-0, 2) Тахеометр на штатив, 3) Веху с призмой.'
          : 'Нажимайте кнопки подъёмных винтов X− и Y+, чтобы свести X и Y к 0.'
      );
      ctx.setSiteStatus({
        stageTitle: 'Геодезия • Развёртывание станции',
        message: 'Пункт РП-0 очищен. Установите приборы для начала съёмки.',
        nextHint: 'Соберите комплект и отъюстируйте уровень.',
        tone: 'info',
      });
      ctx.showMentor('Точность всей стройки начинается с устойчивой установки штатива и горизонтирования прибора!');
      render();
    },
    forceComplete: () => {
      stage = 3;
      bubbleX = 0;
      bubbleY = 0;
      leveled = true;
      sync3D();
      ctx.applyDelta({ quality: 14, reliability: 6 }, 100);
      ctx.onTaskComplete();
    },
    cleanup: () => {
      if (cleanupDnd) cleanupDnd();
    },
  };
}

// ============================================================================
// ЗАДАНИЕ 2: «Выполнение измерений» (Наведение на 3 точки в 3D + замер)
// ============================================================================
function geodesyTask2(ctx: TaskContext): TaskController {
  interface SurveyTarget {
    id: string;
    idx: number;
    name: string;
    pos: [number, number, number];
    trueAngle: number;
    distance: string;
    rodRead: string;
    measured: boolean;
  }

  const targets: SurveyTarget[] = [
    { id: 'rp1', idx: 0, name: 'РП-1 (Опора моста)', pos: [4.5, 2.08, 2.3], trueAngle: 25, distance: '7.31 м', rodRead: '1.420 м', measured: false },
    { id: 'rp2', idx: 1, name: 'РП-2 (Ось трассы)', pos: [16.0, 0.45, -2.6], trueAngle: 62, distance: '8.32 м', rodRead: '2.185 м', measured: false },
    { id: 'rp3', idx: 2, name: 'РП-3 (Откос насыпи)', pos: [21.5, 0.75, -6.2], trueAngle: 84, distance: '14.56 м', rodRead: '1.890 м', measured: false },
  ];

  let activeIdx = 0;
  let aimAngle = 15;
  const tol = ctx.difficulty === 'expert' ? 2 : ctx.difficulty === 'beginner' ? 6 : 4;

  const sync3D = () => {
    ctx.world.setGeodesyState({
      visible: true,
      tripodPlaced: true,
      instrumentPlaced: true,
      prismPlaced: true,
      leveled: true,
      aimTargetIdx: activeIdx,
      measuredTargets: targets.map((t) => t.measured),
    });
    ctx.world.setHotspots(
      targets.map((t) => ({
        id: t.id,
        label: t.name,
        position: t.pos,
        color: t.idx === activeIdx ? 0xfbbf24 : 0x38bdf8,
        resolved: t.measured,
      })),
      (id) => {
        const found = targets.find((x) => x.id === id);
        if (found) {
          ctx.audio.play('click');
          activeIdx = found.idx;
          sync3D();
          render();
        }
      }
    );
  };

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';
    const t = targets[activeIdx];
    const diff = Math.abs(aimAngle - t.trueAngle);
    const locked = diff <= tol;
    const doneCount = targets.filter((x) => x.measured).length;

    appendModelNote(
      ctx.container,
      `выбирайте точки (в списке или на 3D-макете), наведите визирную ось (допуск ±${tol}°) и снимите отсчёт.`
    );

    const tabs = document.createElement('div');
    tabs.className = 'mini-btn-row';
    for (const item of targets) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `btn-chip ${item.idx === activeIdx ? 'active' : item.measured ? 'ok' : ''}`;
      b.textContent = `${item.measured ? '✓ ' : ''}${item.name}`;
      b.addEventListener('click', () => {
        ctx.audio.play('click');
        activeIdx = item.idx;
        sync3D();
        render();
      });
      tabs.appendChild(b);
    }
    ctx.container.appendChild(tabs);

    const reticleBox = document.createElement('div');
    reticleBox.className = 'lab-bench';
    const offsetPct = Math.max(-42, Math.min(42, (t.trueAngle - aimAngle) * 1.4));
    reticleBox.innerHTML = `
      <div class="geodesy-scope-view">
        <div class="geodesy-crosshair"></div>
        <div class="geodesy-prism-target ${locked ? 'locked' : ''}" style="left:${50 + offsetPct}%">🎯</div>
      </div>
      <div class="slider-row">
        <div class="slider-top">
          <span>Лимб горизонтального угла:</span>
          <span class="slider-val-label">${aimAngle}° ${locked ? '• ЦЕЛЬ В ПЕРЕКРЕСТИИ ✓' : `(цель ~${t.trueAngle}°)`}</span>
        </div>
        <input id="geo-aim-slider" type="range" min="0" max="100" step="1" value="${aimAngle}" />
      </div>
      <div class="lab-readout">
        <div><strong>Точка:</strong> ${t.name}</div>
        <div><strong>Отсчёт:</strong> ${t.measured ? `S = ${t.distance}, рейка b = ${t.rodRead}, угол = ${t.trueAngle}°` : 'Наведите перекрестие и нажмите «Снять отсчёт»'}</div>
      </div>
    `;
    ctx.container.appendChild(reticleBox);

    const slider = reticleBox.querySelector<HTMLInputElement>('#geo-aim-slider')!;
    slider.addEventListener('input', () => {
      aimAngle = Number(slider.value);
      const valSpan = reticleBox.querySelector('.slider-val-label')!;
      const targetEl = reticleBox.querySelector<HTMLElement>('.geodesy-prism-target')!;
      const nowDiff = Math.abs(aimAngle - t.trueAngle);
      const nowLock = nowDiff <= tol;
      valSpan.textContent = `${aimAngle}° ${nowLock ? '• ЦЕЛЬ В ПЕРЕКРЕСТИИ ✓' : `(цель ~${t.trueAngle}°)`}`;
      targetEl.style.left = `${50 + Math.max(-42, Math.min(42, (t.trueAngle - aimAngle) * 1.4))}%`;
      targetEl.classList.toggle('locked', nowLock);
    });

    if (!t.measured) {
      addActionButton(ctx.actionsEl, `СНЯТЬ ОТСЧЁТ (${t.name.split(' ')[0]})`, 'btn-primary', () => {
        if (Math.abs(aimAngle - t.trueAngle) > tol) {
          ctx.audio.play('warning');
          ctx.applyDelta({ quality: scaledMetricPenalty(ctx, -2) }, -scaledPenalty(ctx, 5));
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: `Призма ещё не в центре сетки нитей (отклонение ${Math.abs(aimAngle - t.trueAngle)}°).`,
            why: `Совместите марку при помощи ползунка угла с точкой ${t.trueAngle}° ± ${tol}°.`,
            practice: 'Неточное визирование на призму даёт поперечное смещение точки на местности.',
          });
          return;
        }
        t.measured = true;
        const allDone = targets.every((x) => x.measured);
        ctx.world.spawnBurst(t.pos[0], t.pos[1] + 2.0, t.pos[2], 0x10b981);
        ctx.audio.play(allDone ? 'success' : 'place');
        const bonus = allDone && !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
        ctx.applyDelta({ quality: 4, schedule: 3 }, 32 + bonus);

        if (!allDone) {
          const next = targets.find((x) => !x.measured)!;
          activeIdx = next.idx;
        }
        sync3D();
        ctx.setSiteStatus({
          stageTitle: allDone ? 'Полевые замеры завершены!' : `Съёмка • Измерено ${doneCount + 1}/3`,
          message: `Лазерный импульс снял координаты и превышение по ${t.name}.`,
          tone: allDone ? 'ok' : 'info',
        });
        setEduFeedback(ctx.feedbackEl, {
          type: 'ok',
          summary: allDone
            ? `Все 3 репера измерены (+${32 + bonus} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`
            : `Замер по ${t.name} записан в журнал (+32 очка).`,
          why: `Дистанция ${t.distance} и отсчёт по рейке ${t.rodRead} сохранены для вычисления отметок.`,
          practice: 'В журнале измерений всегда фиксируют горизонтальный угол, наклонную дальность и высоту визирования.',
        });
        render();
      });
    } else if (doneCount === targets.length) {
      addActionButton(ctx.actionsEl, 'ДАЛЕЕ: РАСЧЁТ КООРДИНАТ И ВЫСОТ →', 'btn-primary', () => {
        ctx.audio.play('click');
        ctx.onTaskComplete();
      });
    }
  };

  return {
    mount: () => {
      ctx.world.focusCamera('geodesy');
      sync3D();
      ctx.setHeader(
        'ЗАДАНИЕ 2 ИЗ 5 • ПОЛЕВЫЕ ИЗМЕРЕНИЯ',
        'Выполни угловые и дальномерные замеры',
        'Наведите лазерный луч тахеометра на все 3 контрольные призмы и снимите отсчёты.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => 'Наведите угол на 25° (РП-1), 62° (РП-2) и 84° (РП-3), нажимая «Снять отсчёт».');
      ctx.showMentor('Поймайте призму в центр сетки нитей — красный луч в 3D-сцене покажет точное наведение!');
      render();
    },
    forceComplete: () => {
      targets.forEach((t) => (t.measured = true));
      sync3D();
      ctx.applyDelta({ quality: 12, schedule: 9 }, 96);
      ctx.onTaskComplete();
    },
    cleanup: () => {
      ctx.world.clearHotspots();
    },
  };
}

// ============================================================================
// ЗАДАНИЕ 3: «Определение координат и высотных отметок» (Интерактивный профиль)
// ============================================================================
function geodesyTask3(ctx: TaskContext): TaskController {
  // H_hor = H0 + a = 42.50 + 1.50 = 44.00 м
  // H_i = H_hor - b_i
  const hHor = 44.0;
  const rows = [
    { id: 'h1', label: 'РП-1 (Опора моста)', b: 1.4, targetH: 42.6, guessH: 42.2 },
    { id: 'h2', label: 'РП-2 (Ось трассы)', b: 2.2, targetH: 41.8, guessH: 42.0 },
    { id: 'h3', label: 'РП-3 (Откос насыпи)', b: 1.9, targetH: 42.1, guessH: 41.6 },
  ];

  let coordX = 108; // target 112 (X0=100 + 12)
  let coordY = 204; // target 209 (Y0=200 + 9)
  let done = false;
  const stepH = ctx.difficulty === 'expert' ? 0.1 : 0.2;

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';

    appendModelNote(
      ctx.container,
      'вычислите высоты H = Hгор − b (где Hгор = 44.00 м) и приращение координат РП-2 (X0=100, ΔX=+12; Y0=200, ΔY=+9).'
    );

    const sheet = document.createElement('div');
    sheet.className = 'ledger-table';
    sheet.innerHTML = `<div class="ledger-summary"><span>Горизонт прибора: Hгор = 44.00 м</span><span class="tag-pill">H = Hгор − b</span></div>`;

    for (const r of rows) {
      const rowEl = document.createElement('div');
      rowEl.className = 'ledger-row';
      const isOk = Math.abs(r.guessH - r.targetH) < 0.05;
      rowEl.innerHTML = `
        <div class="ledger-info">
          <strong>${r.label}</strong>
          <small>Отсчёт по рейке b = ${r.b.toFixed(1)} м</small>
        </div>
        <div class="ledger-controls">
          <button type="button" class="btn-chip" data-act="dec">−</button>
          <span class="ledger-val" style="color:${done && isOk ? '#34d399' : '#f8fafc'}">${r.guessH.toFixed(1)} м</span>
          <button type="button" class="btn-chip" data-act="inc">+</button>
        </div>
      `;
      rowEl.querySelectorAll<HTMLButtonElement>('button').forEach((btn) => {
        btn.disabled = done;
        btn.addEventListener('click', () => {
          if (done) return;
          ctx.audio.play('click');
          r.guessH = Number((r.guessH + (btn.dataset.act === 'inc' ? stepH : -stepH)).toFixed(1));
          render();
        });
      });
      sheet.appendChild(rowEl);
    }

    const coordRow = document.createElement('div');
    coordRow.className = 'ledger-row';
    coordRow.innerHTML = `
      <div class="ledger-info">
        <strong>Координаты РП-2 (X, Y)</strong>
        <small>X0=100 м, ΔX=+12 м • Y0=200 м, ΔY=+9 м</small>
      </div>
      <div class="ledger-controls">
        <button type="button" class="btn-chip" data-c="xm">X−</button>
        <span class="ledger-val">${coordX}</span>
        <button type="button" class="btn-chip" data-c="xp">X+</button>
        <button type="button" class="btn-chip" data-c="ym">Y−</button>
        <span class="ledger-val">${coordY}</span>
        <button type="button" class="btn-chip" data-c="yp">Y+</button>
      </div>
    `;
    coordRow.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
      b.disabled = done;
      b.addEventListener('click', () => {
        if (done) return;
        ctx.audio.play('click');
        if (b.dataset.c === 'xm') coordX--;
        if (b.dataset.c === 'xp') coordX++;
        if (b.dataset.c === 'ym') coordY--;
        if (b.dataset.c === 'yp') coordY++;
        render();
      });
    });
    sheet.appendChild(coordRow);
    ctx.container.appendChild(sheet);

    if (!done) {
      addActionButton(ctx.actionsEl, 'ПРОВЕРИТЬ ВЫЧИСЛЕНИЯ И ПОСТРОИТЬ ПРОФИЛЬ', 'btn-primary', () => {
        const allHOk = rows.every((r) => Math.abs(r.guessH - r.targetH) < 0.05);
        const cOk = coordX === 112 && coordY === 209;
        if (allHOk && cOk) {
          done = true;
          ctx.world.setGeodesyState({ visible: true, showElevations: true, leveled: true });
          ctx.audio.play('success');
          const bonus = !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
          ctx.applyDelta({ quality: 10, reliability: 6 }, 100 + bonus);
          ctx.setSiteStatus({
            stageTitle: 'Отметки и координаты вычислены!',
            message: 'На 3D-участке отображены высотные реперы РП-1..3.',
            tone: 'ok',
          });
          setEduFeedback(ctx.feedbackEl, {
            type: 'ok',
            summary: `Высоты и координаты вычислены точно (+${100 + bonus} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`,
            why: `44.0−1.4 = 42.6 м, 44.0−2.2 = 41.8 м, 44.0−1.9 = 42.1 м; координаты РП-2 (112; 209).`,
            practice: 'По этим отметкам строители задают толщину насыпи и глубину свайных фундаментов.',
          });
          render();
        } else {
          ctx.audio.play('warning');
          ctx.applyDelta({ quality: scaledMetricPenalty(ctx, -3) }, -scaledPenalty(ctx, 10));
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: 'В расчётах есть расхождение с журналом нивелирования.',
            why: `Проверьте вычитание H = ${hHor.toFixed(1)} − b по каждой точке и сложение X = 100+12, Y = 200+9.`,
            practice: 'Двойная проверка ведомости отметок исключает ошибку продольного профиля дороги.',
          });
        }
      });
    } else {
      addActionButton(ctx.actionsEl, 'ДАЛЕЕ: РАЗБИВКА ТРАССЫ И ОПОР →', 'btn-primary', () => {
        ctx.audio.play('click');
        ctx.onTaskComplete();
      });
    }
  };

  return {
    mount: () => {
      ctx.world.setGeodesyState({ visible: true, showElevations: false, leveled: true });
      ctx.world.focusCamera('geodesy');
      ctx.setHeader(
        'ЗАДАНИЕ 3 ИЗ 5 • ВЫЧИСЛЕНИЕ ОТМЕТОК',
        'Определи координаты и высотные отметки',
        'Вычислите проектные высоты трёх точек и плоские координаты РП-2 по результатам измерений.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => 'РП-1 = 42.6 м, РП-2 = 41.8 м, РП-3 = 42.1 м; координаты РП-2: X = 112, Y = 209.');
      ctx.showMentor('Формула геометрического нивелирования: Hточки = Hгоризонта − отсчёт по рейке b.');
      render();
    },
    forceComplete: () => {
      rows.forEach((r) => (r.guessH = r.targetH));
      coordX = 112;
      coordY = 209;
      ctx.world.setGeodesyState({ visible: true, showElevations: true, leveled: true });
      ctx.applyDelta({ quality: 10, reliability: 6 }, 100);
      ctx.onTaskComplete();
    },
  };
}

// ============================================================================
// ЗАДАНИЕ 4: «Разбивка трассы дороги или осей опор моста» (Интерактивная сетка)
// ============================================================================
function geodesyTask4(ctx: TaskContext): TaskController {
  let stakeMode: 'road' | 'bridge' = 'road';
  const stakes: Record<'road' | 'bridge', { id: string; label: string; targetX: number; targetY: number; placed: boolean }[]> = {
    road: [
      { id: 'r1', label: 'ПК0+00 (Начало)', targetX: 20, targetY: 50, placed: false },
      { id: 'r2', label: 'ПК0+45 (Ось 1)', targetX: 40, targetY: 50, placed: false },
      { id: 'r3', label: 'ПК0+90 (Ось 2)', targetX: 60, targetY: 50, placed: false },
      { id: 'r4', label: 'ПК1+35 (Конец)', targetX: 80, targetY: 50, placed: false },
    ],
    bridge: [
      { id: 'b1', label: 'Ось опоры №1', targetX: 18, targetY: 50, placed: false },
      { id: 'b2', label: 'Ось опоры №2', targetX: 39, targetY: 50, placed: false },
      { id: 'b3', label: 'Ось опоры №3', targetX: 61, targetY: 50, placed: false },
      { id: 'b4', label: 'Ось опоры №4', targetX: 82, targetY: 50, placed: false },
    ],
  };

  const getActiveList = () => stakes[stakeMode];
  const sync3D = () => {
    const count = getActiveList().filter((s) => s.placed).length;
    ctx.world.setGeodesyState({
      visible: true,
      stakeoutMode: stakeMode,
      stakeoutCount: count,
      leveled: true,
    });
  };

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';
    const list = getActiveList();
    const count = list.filter((s) => s.placed).length;
    const allDone = count === 4;

    appendModelNote(
      ctx.container,
      'выберите объект разбивки (трасса дороги или оси опор моста) и последовательно забейте 4 проектных колышка на оси.'
    );

    const modeRow = document.createElement('div');
    modeRow.className = 'mini-btn-row';
    (['road', 'bridge'] as const).forEach((m) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `btn-chip ${stakeMode === m ? 'active' : ''}`;
      btn.textContent = m === 'road' ? '🛣️ Ось автодороги' : '🌉 Оси опор моста';
      btn.disabled = count > 0 && count < 4;
      btn.addEventListener('click', () => {
        ctx.audio.play('click');
        stakeMode = m;
        ctx.world.focusCamera(m === 'bridge' ? 'geodesy_bridge' : 'geodesy');
        sync3D();
        render();
      });
      modeRow.appendChild(btn);
    });
    ctx.container.appendChild(modeRow);

    const gridWrap = document.createElement('div');
    gridWrap.className = 'route-map-wrap';
    gridWrap.style.background = stakeMode === 'bridge'
      ? 'linear-gradient(180deg, #0c4a6e 0%, #0284c7 50%, #0c4a6e 100%)'
      : 'linear-gradient(135deg, #27482d 0%, #3a6337 100%)';

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 400 180');
    svg.classList.add('route-map-svg');

    // Design centerline dashed guide
    const axis = document.createElementNS(svgNS, 'line');
    axis.setAttribute('x1', '40');
    axis.setAttribute('y1', '90');
    axis.setAttribute('x2', '360');
    axis.setAttribute('y2', '90');
    axis.setAttribute('stroke', allDone ? '#34d399' : '#fbbf24');
    axis.setAttribute('stroke-width', allDone ? '5' : '3');
    if (!allDone) axis.setAttribute('stroke-dasharray', '8 6');
    svg.appendChild(axis);
    gridWrap.appendChild(svg);

    list.forEach((st, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `map-node-btn ${st.placed ? 'fixed' : idx === count ? 'selected' : ''}`;
      btn.style.left = `${st.targetX}%`;
      btn.style.top = `${st.targetY}%`;
      btn.textContent = st.placed ? `📍 ${st.label}` : `${idx + 1}`;
      btn.title = st.label;
      btn.addEventListener('click', () => {
        if (st.placed) return;
        if (idx !== count) {
          ctx.audio.play('warning');
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: `Разбивку ведут последовательно от пикета №1 к №4 (следующий — ${list[count].label}).`,
            why: 'Последовательный вынос осей позволяет сразу проверять шаг и натяжение разбивочного шнура.',
            practice: 'На площадке колышки закрепляют вдоль оси с проверкой пролёта лентой или тахеометром.',
          });
          return;
        }
        st.placed = true;
        const doneNow = list.every((x) => x.placed);
        sync3D();
        ctx.audio.play(doneNow ? 'success' : 'place');
        const bonus = doneNow && !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
        ctx.applyDelta({ reliability: 4, schedule: 3 }, 25 + bonus);
        setEduFeedback(ctx.feedbackEl, {
          type: 'ok',
          summary: doneNow
            ? `Разбивка ${stakeMode === 'bridge' ? 'опор моста' : 'оси дороги'} завершена (+${25 + bonus} очков)!`
            : `Закреплён пикет «${st.label}» (${idx + 1}/4, +25 очков).`,
          why: 'Осевые колышки и шнур задают строителям точное положение фундаментов и полотна в 3D.',
          practice: 'Разбивочные работы выполняются до начала земляных и свайных работ.',
        });
        render();
      });
      gridWrap.appendChild(btn);
    });

    ctx.container.appendChild(gridWrap);

    if (allDone) {
      addActionButton(ctx.actionsEl, 'ДАЛЕЕ: ПОИСК ОШИБКИ ИЗМЕРЕНИЙ →', 'btn-primary', () => {
        ctx.audio.play('click');
        ctx.onTaskComplete();
      });
    }
  };

  return {
    mount: () => {
      ctx.world.focusCamera('geodesy');
      sync3D();
      ctx.setHeader(
        'ЗАДАНИЕ 4 ИЗ 5 • ГЕОДЕЗИЧЕСКАЯ РАЗБИВКА',
        'Выполни разбивку трассы или опор моста',
        'Закрепите 4 проектные точки на местности в правильном порядке, чтобы натянуть разбивочный шнур в 3D.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => 'Нажимайте последовательно по точкам 1 → 2 → 3 → 4 вдоль проектной оси на схеме.');
      ctx.showMentor('Вынос проекта в натуру — это момент, когда чертёж превращается в реальные колышки на стройке!');
      render();
    },
    forceComplete: () => {
      getActiveList().forEach((s) => (s.placed = true));
      sync3D();
      ctx.applyDelta({ reliability: 16, schedule: 12 }, 100);
      ctx.onTaskComplete();
    },
  };
}

// ============================================================================
// ЗАДАНИЕ 5: «Поиск ошибки измерений» (Аудит невязки в журнале + 3D веха)
// ============================================================================
function geodesyTask5(ctx: TaskContext): TaskController {
  interface StationRecord {
    id: string;
    prismIdx: number;
    station: string;
    reading: string;
    closure: string;
    isError: boolean;
    why: string;
    fixed: boolean;
  }

  const records: StationRecord[] = [
    {
      id: 'st1',
      prismIdx: 0,
      station: 'Станция №1 (РП-0 → РП-1)',
      reading: 'a = 1.500 м, b = 1.400 м (Δh = +0.100 м)',
      closure: 'Допуск ±3 мм',
      isError: false,
      why: 'Ход на РП-1 выполнен с вертикальной рейкой, расхождения по плечам нет.',
      fixed: false,
    },
    {
      id: 'st2',
      prismIdx: 1,
      station: 'Станция №2 (РП-1 → РП-2)',
      reading: 'a = 1.620 м, b = 2.185 м (Наклон вехи 14°!)',
      closure: 'Невязка fh = +48 мм (> доп. 12 мм)',
      isError: true,
      why: 'Веха с призмой на РП-2 наклонена на 14° и стоит мимо башмака — даёт грубую ошибку превышения +48 мм!',
      fixed: false,
    },
    {
      id: 'st3',
      prismIdx: 2,
      station: 'Станция №3 (РП-2 → РП-3)',
      reading: 'a = 1.710 м, b = 1.890 м (Δh = −0.180 м)',
      closure: 'Допуск ±4 мм',
      isError: false,
      why: 'Контрольный отсчёт по двум сторонам рейки сошёлся в пределах 1 мм.',
      fixed: false,
    },
  ];

  let inspectedId: string | null = 'st2';
  let done = false;

  const sync3D = () => {
    ctx.world.setGeodesyState({
      visible: true,
      leveled: true,
      errorStationIdx: 1,
      errorFixed: done,
      aimTargetIdx: done ? 1 : null,
    });
  };

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';

    appendModelNote(
      ctx.container,
      'изучите журнал нивелирного хода и 3D-макет (где наклонена одна из вех), найдите станцию с грубой невязкой и исправьте замер.'
    );

    const sheet = document.createElement('div');
    sheet.className = 'invoice-sheet';
    sheet.innerHTML = `
      <div class="invoice-header">
        <span>Журнал замкнутого хода</span>
        <span class="tag-pill ${done ? 'green' : 'red'}">${done ? 'Невязка fh = 2 мм ≤ 12 мм ✓' : 'Невязка fh = +48 мм (БРАК)'}</span>
      </div>
    `;

    for (const r of records) {
      const row = document.createElement('button');
      row.type = 'button';
      row.disabled = done;
      row.className = `invoice-row ${done && r.isError ? 'flagged' : ''}`;
      row.innerHTML = `
        <div class="invoice-row-main">
          <strong>${r.station}</strong>
          <span>${r.reading} • ${r.closure}</span>
        </div>
        <span class="invoice-stamp ${done && r.isError ? 'stamped' : ''}">${done && r.isError ? '✓ ИСПРАВЛЕНО' : inspectedId === r.id ? 'ВЫБРАНО' : 'ПРОВЕРИТЬ'}</span>
      `;
      row.addEventListener('click', () => {
        if (done) return;
        ctx.audio.play('click');
        inspectedId = r.id;
        if (!r.isError) {
          ctx.audio.play('warning');
          ctx.applyDelta({ quality: scaledMetricPenalty(ctx, -3) }, -scaledPenalty(ctx, 10));
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: `${r.station} — здесь измерения выполнены корректно.`,
            why: r.why,
            practice: 'Посмотрите на 3D-макет: красное кольцо указывает на наклонённую веху с грубой невязкой.',
          });
        }
        render();
      });
      sheet.appendChild(row);
    }
    ctx.container.appendChild(sheet);

    if (!done) {
      addActionButton(ctx.actionsEl, 'ВЫРОВНЯТЬ ВЕХУ И ПЕРЕСНЯТЬ ОТСЧЁТ', 'btn-primary', () => {
        const picked = records.find((x) => x.id === inspectedId);
        if (!picked || !picked.isError) {
          ctx.audio.play('warning');
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: 'Сначала выберите в журнале проблемную станцию с невязкой +48 мм.',
            why: 'Ошибка возникает на станции с наклоном рейки/вехи (Станция №2, РП-2).',
            practice: 'Перед повторным замером геодезист выставляет веху строго по уровню на реперный башмак.',
          });
          return;
        }
        done = true;
        picked.fixed = true;
        sync3D();
        ctx.world.spawnBurst(16.0, 2.2, -2.6, 0x10b981);
        ctx.audio.play('success');
        const bonus = !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
        ctx.applyDelta({ quality: 14, reliability: 10 }, 110 + bonus);
        ctx.setSiteStatus({
          stageTitle: 'Невязка устранена • Ход замкнут!',
          message: 'Веха РП-2 выставлена строго вертикально. Итоговая невязка 2 мм в допуске.',
          tone: 'ok',
        });
        setEduFeedback(ctx.feedbackEl, {
          type: 'ok',
          summary: `Ошибка найдена и исправлена (+${110 + bonus} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`,
          why: picked.why,
          practice: 'Проверка невязок замкнутого хода — главный инструмент контроля качества в прикладной геодезии.',
        });
        ctx.showMentor('Блестящая работа! Вы нашли причину невязки и успешно закрыли геодезическую съёмку.');
        render();
      });
    } else {
      addActionButton(ctx.actionsEl, 'ЗАВЕРШИТЬ МИССИЮ ГЕОДЕЗИСТА →', 'btn-primary', () => {
        ctx.audio.play('click');
        ctx.onTaskComplete();
      });
    }
  };

  return {
    mount: () => {
      ctx.world.focusCamera('geodesy');
      sync3D();
      ctx.setHeader(
        'ЗАДАНИЕ 5 ИЗ 5 • ПОИСК ОШИБКИ',
        'Найди ошибку измерений в замкнутом ходе',
        'Выявите станцию с грубой невязкой по 3D-макету и журналу замеров, затем выполните повторное измерение.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => 'На 3D-площадке наклонена веха на РП-2 (Станция №2, невязка +48 мм). Выберите её и нажмите кнопку исправления.');
      ctx.showMentor('Посмотрите на красное кольцо в 3D-сцене — одна из реек наклонена и портит весь нивелирный ход!');
      render();
    },
    forceComplete: () => {
      done = true;
      sync3D();
      ctx.applyDelta({ quality: 14, reliability: 10 }, 110);
      ctx.onTaskComplete();
    },
  };
}

export const GEODESY_TASKS = [geodesyTask1, geodesyTask2, geodesyTask3, geodesyTask4, geodesyTask5];
