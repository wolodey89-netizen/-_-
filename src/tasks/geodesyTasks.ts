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
  const isBeg = ctx.difficulty === 'beginner';
  const isExp = ctx.difficulty === 'expert';

  const items: (DndItemDef & { step: number; why: string })[] = [
    {
      id: 'tripod',
      step: 1,
      label: isExp ? 'Штатив с оптическим центриром' : 'Геодезический штатив',
      icon: '📐',
      sub: isExp ? 'Центрирование над РП-0 (±1 мм)' : 'Опора над репером РП-0',
      color: '#f59e0b',
      why: 'Ножки штатива надёжно заглубляют в грунт точно над центром геодезического репера РП-0.',
    },
    {
      id: 'station',
      step: 2,
      label: isExp ? 'Роботизированный тахеометр 1″' : 'Электронный тахеометр',
      icon: '🔭',
      sub: isExp ? 'Двухосевой компенсатор' : 'Крепление становым винтом',
      color: '#38bdf8',
      why: 'Тахеометр закрепляется на головке штатива для измерения горизонтальных/вертикальных углов и расстояний.',
    },
    {
      id: 'prism',
      step: 3,
      label: isExp ? 'Призма-отражатель (пост. −30 мм)' : 'Веха с отражателем-призмой',
      icon: '🎯',
      sub: isExp ? 'Вынос на пункты РП-1..3' : 'На контрольные точки РП-1..3',
      color: '#10b981',
      why: 'Отражательная призма возвращает лазерный импульс дальномера точно в объектив тахеометра.',
    },
  ];

  const slotDefs = isExp
    ? [
        { slotId: 'gs_1', acceptItemId: 'tripod', label: 'Контур основания над репером РП-0' },
        { slotId: 'gs_2', acceptItemId: 'station', label: 'Верхняя площадка с крепёжным винтом' },
        { slotId: 'gs_3', acceptItemId: 'prism', label: 'Опорные марки на оси трассы и моста' },
      ]
    : [
        { slotId: 'gs_1', acceptItemId: 'tripod', label: 'Позиция 1: Базовый пункт РП-0 (основание)' },
        { slotId: 'gs_2', acceptItemId: 'station', label: 'Позиция 2: Площадка штатива (прибор)' },
        { slotId: 'gs_3', acceptItemId: 'prism', label: 'Позиция 3: Точки на трассе и мосту' },
      ];

  const placedIds = new Set<string>();
  const scrambled = [items[1], items[2], items[0]];
  let selectedItemId: string | null = null;
  let stage = 0;
  let bubbleX = isBeg ? 2 : isExp ? -5 : 4;
  let bubbleY = isBeg ? -2 : isExp ? 4 : -3;
  let prismConst: '0' | '-30' | '+15' = isExp ? '0' : '-30';
  let leveled = false;
  let cleanupDnd: (() => void) | null = null;

  const tol = isExp ? 0 : isBeg ? 2 : 1;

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
    const bubbleOk = Math.abs(bubbleX) <= tol && Math.abs(bubbleY) <= tol;
    const constOk = !isExp || prismConst === '-30';
    if (bubbleOk && constOk && !leveled) {
      leveled = true;
      sync3D();
      ctx.audio.play('success');
      ctx.world.spawnBurst(11.5, 2.0, 4.4, 0x10b981);
      const bonus = !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
      ctx.applyDelta({ quality: 8, reliability: 6 }, 40 + bonus);
      ctx.setSiteStatus({
        stageTitle: 'Геодезическая станция готова!',
        message: isExp
          ? 'Тахеометр выведен точно в ноль (0; 0) с поправкой призмы −30 мм.'
          : 'Тахеометр отгоризонтирован, лазерный луч захвачен призмой.',
        nextHint: 'Переходите к выполнению замеров на площадке.',
        tone: 'ok',
      });
      setEduFeedback(ctx.feedbackEl, {
        type: 'ok',
        summary: `Прибор отгоризонтирован в допуске (+${40 + bonus} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`,
        why: isExp
          ? 'Нулевое положение компенсатора (0; 0) и верная постоянная призмы −30 мм исключают систематическую ошибку дальномера.'
          : 'Пузырёк круглого уровня в центре гарантирует вертикальность оси вращения тахеометра.',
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
        slotsLabel: isExp
          ? 'Развёртывание высокоточной станции (снизу вверх по технологии):'
          : 'Порядок установки комплекта на площадке (с шага 1 к 3):',
      });
    } else {
      appendModelNote(
        ctx.container,
        isExp
          ? 'выведите пузырёк строго в центр (X=0, Y=0) и задайте постоянную призмы −30 мм.'
          : `подъёмными винтами подведите пузырёк уровня в центр мишени (допуск ±${tol} дел.).`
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

      if (isExp) {
        const constBox = document.createElement('div');
        constBox.className = 'slider-row';
        constBox.innerHTML = `
          <div class="slider-top">
            <span>Постоянная призмы-отражателя (паспорт: −30 мм):</span>
            <span class="tag-pill ${prismConst === '-30' ? 'green' : 'amber'}">${prismConst} мм</span>
          </div>
          <div class="mini-btn-row">
            <button type="button" class="btn-chip ${prismConst === '0' ? 'active' : ''}" data-pc="0" ${leveled ? 'disabled' : ''}>0 мм (безотраж.)</button>
            <button type="button" class="btn-chip ${prismConst === '-30' ? 'active' : ''}" data-pc="-30" ${leveled ? 'disabled' : ''}>−30 мм (призма)</button>
            <button type="button" class="btn-chip ${prismConst === '+15' ? 'active' : ''}" data-pc="+15" ${leveled ? 'disabled' : ''}>+15 мм (мини)</button>
          </div>
        `;
        constBox.querySelectorAll<HTMLButtonElement>('[data-pc]').forEach((b) => {
          b.addEventListener('click', () => {
            if (leveled) return;
            ctx.audio.play('click');
            prismConst = b.dataset.pc as '0' | '-30' | '+15';
            checkLevel();
            render();
          });
        });
        ctx.container.appendChild(constBox);
      }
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
        isBeg
          ? 'Базовая установка тахеометра (±2 дел.)'
          : isExp
            ? 'Юстировка тахеометра I класса (±0 дел.)'
            : 'Установи и отгоризонтируй тахеометр',
        isExp
          ? 'Разверните высокоточную станцию, выведите уровень строго в (0; 0) и введите постоянную призмы −30 мм.'
          : 'Разместите штатив, тахеометр и веху с призмой на площадке, а затем приведите пузырёк круглого уровня в центр.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() =>
        stage < 3
          ? 'Ставьте по порядку: 1) Штатив над репером РП-0, 2) Тахеометр на штатив, 3) Веху с призмой.'
          : isExp
            ? 'Сведите X и Y строго к 0 кнопками винтов и выберите постоянную призмы «−30 мм».'
            : `Сведите X и Y в пределы ±${tol} кнопками подъёмных винтов.`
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
      prismConst = '-30';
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
  const isBeg = ctx.difficulty === 'beginner';
  const isExp = ctx.difficulty === 'expert';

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

  const targets: SurveyTarget[] = isBeg
    ? [
        { id: 'rp1', idx: 0, name: 'РП-1 (Опора моста)', pos: [4.5, 2.08, 2.3], trueAngle: 30, distance: '7.31 м', rodRead: '1.500 м', measured: false },
        { id: 'rp2', idx: 1, name: 'РП-2 (Ось трассы)', pos: [16.0, 0.45, -2.6], trueAngle: 70, distance: '8.32 м', rodRead: '2.000 м', measured: false },
      ]
    : isExp
      ? [
          { id: 'rp1', idx: 0, name: 'РП-1 (Опора №2)', pos: [4.5, 2.08, 2.3], trueAngle: 18, distance: '7.48 м', rodRead: '1.700 м', measured: false },
          { id: 'rp2', idx: 1, name: 'РП-2 (Кромка I кат.)', pos: [16.0, 0.45, -2.6], trueAngle: 53, distance: '8.94 м', rodRead: '2.500 м', measured: false },
          { id: 'rp3', idx: 2, name: 'РП-3 (Бровка насыпи)', pos: [21.5, 0.75, -6.2], trueAngle: 91, distance: '15.12 м', rodRead: '1.100 м', measured: false },
        ]
      : [
          { id: 'rp1', idx: 0, name: 'РП-1 (Опора моста)', pos: [4.5, 2.08, 2.3], trueAngle: 25, distance: '7.31 м', rodRead: '1.420 м', measured: false },
          { id: 'rp2', idx: 1, name: 'РП-2 (Ось трассы)', pos: [16.0, 0.45, -2.6], trueAngle: 62, distance: '8.32 м', rodRead: '2.185 м', measured: false },
          { id: 'rp3', idx: 2, name: 'РП-3 (Откос насыпи)', pos: [21.5, 0.75, -6.2], trueAngle: 84, distance: '14.56 м', rodRead: '1.890 м', measured: false },
        ];

  let activeIdx = 0;
  let aimAngle = isExp ? 40 : 15;
  const tol = isExp ? 2 : isBeg ? 6 : 4;

  const sync3D = () => {
    ctx.world.setGeodesyState({
      visible: true,
      tripodPlaced: true,
      instrumentPlaced: true,
      prismPlaced: true,
      leveled: true,
      aimTargetIdx: activeIdx,
      measuredTargets: [0, 1, 2].map((i) => targets[i]?.measured ?? true),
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
      isExp
        ? `наведите перекрестие окуляра на призму (целевой угол скрыт, допуск ±${tol}°) и снимите отсчёт по всем 3 реперам.`
        : `выбирайте точки (в списке или на 3D-макете), наведите визирную ось (допуск ±${tol}°) и снимите отсчёт.`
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
    const angleHintText = isExp ? '(ищите в окуляре)' : `(цель ~${t.trueAngle}°)`;
    reticleBox.innerHTML = `
      <div class="geodesy-scope-view">
        <div class="geodesy-crosshair"></div>
        <div class="geodesy-prism-target ${locked ? 'locked' : ''}" style="left:${50 + offsetPct}%">🎯</div>
      </div>
      <div class="slider-row">
        <div class="slider-top">
          <span>Лимб горизонтального угла:</span>
          <span class="slider-val-label">${aimAngle}° ${locked ? '• ЦЕЛЬ В ПЕРЕКРЕСТИИ ✓' : angleHintText}</span>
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
      valSpan.textContent = `${aimAngle}° ${nowLock ? '• ЦЕЛЬ В ПЕРЕКРЕСТИИ ✓' : angleHintText}`;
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
            why: `Совместите марку в окуляре строго с красным перекрестием (допуск ±${tol}°).`,
            practice: 'Неточное визирование на призму даёт поперечное смещение точки на местности.',
          });
          return;
        }
        t.measured = true;
        const allDone = targets.every((x) => x.measured);
        ctx.world.spawnBurst(t.pos[0], t.pos[1] + 2.0, t.pos[2], 0x10b981);
        ctx.audio.play(allDone ? 'success' : 'place');
        const bonus = allDone && !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
        const basePts = isBeg ? 48 : 32;
        ctx.applyDelta({ quality: 4, schedule: 3 }, basePts + bonus);

        if (!allDone) {
          const next = targets.find((x) => !x.measured)!;
          activeIdx = next.idx;
        }
        sync3D();
        ctx.setSiteStatus({
          stageTitle: allDone ? 'Полевые замеры завершены!' : `Съёмка • Измерено ${doneCount + 1}/${targets.length}`,
          message: `Лазерный импульс снял координаты и превышение по ${t.name}.`,
          tone: allDone ? 'ok' : 'info',
        });
        setEduFeedback(ctx.feedbackEl, {
          type: 'ok',
          summary: allDone
            ? `Все ${targets.length} репера измерены (+${basePts + bonus} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`
            : `Замер по ${t.name} записан в журнал (+${basePts} очков).`,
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
        isBeg ? 'Выполни замеры по 2 реперам' : isExp ? 'Высокоточное визирование (±2°)' : 'Выполни угловые и дальномерные замеры',
        `Наведите лазерный луч тахеометра на все ${targets.length} контрольные призмы (допуск ±${tol}°) и снимите отсчёты.`
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() =>
        `Углы визирования: ${targets.map((t) => `${t.name.split(' ')[0]} → ${t.trueAngle}°`).join(', ')}.`
      );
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
  const isBeg = ctx.difficulty === 'beginner';
  const isExp = ctx.difficulty === 'expert';

  const hHor = isBeg ? 50.0 : isExp ? 63.4 : 44.0;
  const rows = isBeg
    ? [
        { id: 'h1', label: 'РП-1 (Опора моста)', b: 1.5, targetH: 48.5, guessH: 48.0 },
        { id: 'h2', label: 'РП-2 (Ось трассы)', b: 2.0, targetH: 48.0, guessH: 48.5 },
      ]
    : isExp
      ? [
          { id: 'h1', label: 'РП-1 (Опора №2)', b: 1.7, targetH: 61.7, guessH: 61.4 },
          { id: 'h2', label: 'РП-2 (Кромка I кат.)', b: 2.5, targetH: 60.9, guessH: 61.2 },
          { id: 'h3', label: 'РП-3 (Бровка насыпи)', b: 1.1, targetH: 62.3, guessH: 62.0 },
        ]
      : [
          { id: 'h1', label: 'РП-1 (Опора моста)', b: 1.4, targetH: 42.6, guessH: 42.2 },
          { id: 'h2', label: 'РП-2 (Ось трассы)', b: 2.2, targetH: 41.8, guessH: 42.0 },
          { id: 'h3', label: 'РП-3 (Откос насыпи)', b: 1.9, targetH: 42.1, guessH: 41.6 },
        ];

  const baseX = isExp ? 150 : 100;
  const deltaX = isBeg ? 10 : isExp ? -8 : 12;
  const baseY = isExp ? 220 : 200;
  const deltaY = isBeg ? 5 : isExp ? 13 : 9;
  const targetX = baseX + deltaX;
  const targetY = baseY + deltaY;

  let coordX = targetX - 3;
  let coordY = targetY - 4;
  let done = false;
  const stepH = 0.05;
  const minH = Math.floor(hHor - 5);
  const maxH = Math.ceil(hHor);
  const minX = baseX - 25;
  const maxX = baseX + 25;
  const minY = baseY - 25;
  const maxY = baseY + 25;

  const formatH = (val: number): string => {
    const rounded = Math.round(val * 100) / 100;
    return Number.isInteger(rounded * 10) ? rounded.toFixed(1) : rounded.toFixed(2);
  };

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';

    const dxStr = deltaX >= 0 ? `+${deltaX}` : `−${Math.abs(deltaX)}`;
    const dyStr = deltaY >= 0 ? `+${deltaY}` : `−${Math.abs(deltaY)}`;
    appendModelNote(
      ctx.container,
      `вычислите высоты H = Hгор − b (где Hгор = ${hHor.toFixed(1)} м) и координаты РП-2 (X0=${baseX}, ΔX=${dxStr}; Y0=${baseY}, ΔY=${dyStr}). Значения можно задавать ползунком, кнопками ± или ввести вручную.`
    );

    const sheet = document.createElement('div');
    sheet.className = 'ledger-table';
    sheet.innerHTML = `<div class="ledger-summary"><span>Горизонт прибора: Hгор = ${hHor.toFixed(1)} м</span><span class="tag-pill">H = Hгор − b</span></div>`;

    for (const r of rows) {
      const rowEl = document.createElement('div');
      rowEl.className = 'ledger-row geodesy-calc-row';
      const isOk = Math.abs(r.guessH - r.targetH) < 0.025;
      rowEl.innerHTML = `
        <div class="geodesy-calc-top">
          <div class="ledger-info">
            <strong>${r.label}</strong>
            <small>Отсчёт по рейке b = ${r.b.toFixed(1)} м</small>
          </div>
          <div class="ledger-controls geodesy-num-controls">
            <button type="button" class="btn-chip geodesy-step-btn" data-act="dec" aria-label="Уменьшить на ${stepH}">−</button>
            <input
              type="number"
              class="geodesy-num-input${done && isOk ? ' is-ok' : ''}"
              data-field="h-num"
              step="0.01"
              inputmode="decimal"
              value="${formatH(r.guessH)}"
              aria-label="${r.label}, высота в метрах"
              ${done ? 'disabled' : ''}
            />
            <span class="geodesy-unit">м</span>
            <button type="button" class="btn-chip geodesy-step-btn" data-act="inc" aria-label="Увеличить на ${stepH}">+</button>
          </div>
        </div>
        <div class="geodesy-slider-wrap">
          <input
            type="range"
            class="geodesy-range-input"
            data-field="h-range"
            min="${minH}"
            max="${maxH}"
            step="${stepH}"
            value="${Math.min(maxH, Math.max(minH, r.guessH))}"
            aria-label="${r.label}, ползунок высоты"
            ${done ? 'disabled' : ''}
          />
        </div>
      `;

      const numInput = rowEl.querySelector<HTMLInputElement>('input[data-field="h-num"]')!;
      const rangeInput = rowEl.querySelector<HTMLInputElement>('input[data-field="h-range"]')!;

      const applyHeight = (nextVal: number, syncNum: boolean) => {
        const rounded = Math.round(nextVal * 100) / 100;
        r.guessH = rounded;
        rangeInput.value = String(Math.min(maxH, Math.max(minH, rounded)));
        if (syncNum) {
          numInput.value = formatH(rounded);
        }
      };

      rangeInput.addEventListener('input', () => {
        if (done) return;
        const parsed = parseFloat(rangeInput.value);
        if (!Number.isNaN(parsed)) {
          applyHeight(parsed, true);
        }
      });

      numInput.addEventListener('input', () => {
        if (done) return;
        const normalized = numInput.value.replace(',', '.');
        const parsed = parseFloat(normalized);
        if (!Number.isNaN(parsed)) {
          applyHeight(parsed, false);
        }
      });

      numInput.addEventListener('blur', () => {
        if (done) return;
        numInput.value = formatH(r.guessH);
      });

      rowEl.querySelectorAll<HTMLButtonElement>('button[data-act]').forEach((btn) => {
        btn.disabled = done;
        btn.addEventListener('click', () => {
          if (done) return;
          ctx.audio.play('click');
          const delta = btn.dataset.act === 'inc' ? stepH : -stepH;
          applyHeight(r.guessH + delta, true);
        });
      });

      sheet.appendChild(rowEl);
    }

    const coordRow = document.createElement('div');
    coordRow.className = 'ledger-row geodesy-calc-row';
    const xOk = Math.abs(coordX - targetX) < 0.01;
    const yOk = Math.abs(coordY - targetY) < 0.01;
    coordRow.innerHTML = `
      <div class="geodesy-calc-top">
        <div class="ledger-info">
          <strong>Координаты РП-2 (X, Y)</strong>
          <small>X0=${baseX} м, ΔX=${dxStr} м • Y0=${baseY} м, ΔY=${dyStr} м</small>
        </div>
      </div>
      <div class="geodesy-coord-grid">
        <div class="geodesy-coord-item">
          <div class="geodesy-coord-head">
            <span class="geodesy-coord-axis">X</span>
            <div class="ledger-controls geodesy-num-controls">
              <button type="button" class="btn-chip geodesy-step-btn" data-c="xm" aria-label="Уменьшить X">−</button>
              <input
                type="number"
                class="geodesy-num-input${done && xOk ? ' is-ok' : ''}"
                data-field="x-num"
                step="1"
                inputmode="numeric"
                value="${coordX}"
                aria-label="Координата X"
                ${done ? 'disabled' : ''}
              />
              <span class="geodesy-unit">м</span>
              <button type="button" class="btn-chip geodesy-step-btn" data-c="xp" aria-label="Увеличить X">+</button>
            </div>
          </div>
          <input
            type="range"
            class="geodesy-range-input"
            data-field="x-range"
            min="${minX}"
            max="${maxX}"
            step="1"
            value="${Math.min(maxX, Math.max(minX, coordX))}"
            aria-label="Ползунок координаты X"
            ${done ? 'disabled' : ''}
          />
        </div>
        <div class="geodesy-coord-item">
          <div class="geodesy-coord-head">
            <span class="geodesy-coord-axis">Y</span>
            <div class="ledger-controls geodesy-num-controls">
              <button type="button" class="btn-chip geodesy-step-btn" data-c="ym" aria-label="Уменьшить Y">−</button>
              <input
                type="number"
                class="geodesy-num-input${done && yOk ? ' is-ok' : ''}"
                data-field="y-num"
                step="1"
                inputmode="numeric"
                value="${coordY}"
                aria-label="Координата Y"
                ${done ? 'disabled' : ''}
              />
              <span class="geodesy-unit">м</span>
              <button type="button" class="btn-chip geodesy-step-btn" data-c="yp" aria-label="Увеличить Y">+</button>
            </div>
          </div>
          <input
            type="range"
            class="geodesy-range-input"
            data-field="y-range"
            min="${minY}"
            max="${maxY}"
            step="1"
            value="${Math.min(maxY, Math.max(minY, coordY))}"
            aria-label="Ползунок координаты Y"
            ${done ? 'disabled' : ''}
          />
        </div>
      </div>
    `;

    const xNumInput = coordRow.querySelector<HTMLInputElement>('input[data-field="x-num"]')!;
    const xRangeInput = coordRow.querySelector<HTMLInputElement>('input[data-field="x-range"]')!;
    const yNumInput = coordRow.querySelector<HTMLInputElement>('input[data-field="y-num"]')!;
    const yRangeInput = coordRow.querySelector<HTMLInputElement>('input[data-field="y-range"]')!;

    const applyX = (nextVal: number, syncNum: boolean) => {
      coordX = Math.round(nextVal * 100) / 100;
      xRangeInput.value = String(Math.min(maxX, Math.max(minX, coordX)));
      if (syncNum) xNumInput.value = String(coordX);
    };
    const applyY = (nextVal: number, syncNum: boolean) => {
      coordY = Math.round(nextVal * 100) / 100;
      yRangeInput.value = String(Math.min(maxY, Math.max(minY, coordY)));
      if (syncNum) yNumInput.value = String(coordY);
    };

    xRangeInput.addEventListener('input', () => {
      if (done) return;
      const parsed = parseFloat(xRangeInput.value);
      if (!Number.isNaN(parsed)) applyX(parsed, true);
    });
    xNumInput.addEventListener('input', () => {
      if (done) return;
      const parsed = parseFloat(xNumInput.value.replace(',', '.'));
      if (!Number.isNaN(parsed)) applyX(parsed, false);
    });
    xNumInput.addEventListener('blur', () => {
      if (done) return;
      xNumInput.value = String(coordX);
    });

    yRangeInput.addEventListener('input', () => {
      if (done) return;
      const parsed = parseFloat(yRangeInput.value);
      if (!Number.isNaN(parsed)) applyY(parsed, true);
    });
    yNumInput.addEventListener('input', () => {
      if (done) return;
      const parsed = parseFloat(yNumInput.value.replace(',', '.'));
      if (!Number.isNaN(parsed)) applyY(parsed, false);
    });
    yNumInput.addEventListener('blur', () => {
      if (done) return;
      yNumInput.value = String(coordY);
    });

    coordRow.querySelectorAll<HTMLButtonElement>('button[data-c]').forEach((b) => {
      b.disabled = done;
      b.addEventListener('click', () => {
        if (done) return;
        ctx.audio.play('click');
        if (b.dataset.c === 'xm') applyX(coordX - 1, true);
        if (b.dataset.c === 'xp') applyX(coordX + 1, true);
        if (b.dataset.c === 'ym') applyY(coordY - 1, true);
        if (b.dataset.c === 'yp') applyY(coordY + 1, true);
      });
    });
    sheet.appendChild(coordRow);
    ctx.container.appendChild(sheet);

    if (!done) {
      addActionButton(ctx.actionsEl, 'ПРОВЕРИТЬ ВЫЧИСЛЕНИЯ И ПОСТРОИТЬ ПРОФИЛЬ', 'btn-primary', () => {
        const allHOk = rows.every((r) => Math.abs(r.guessH - r.targetH) < 0.025);
        const cOk = Math.abs(coordX - targetX) < 0.01 && Math.abs(coordY - targetY) < 0.01;
        if (allHOk && cOk) {
          done = true;
          ctx.world.setGeodesyState({ visible: true, showElevations: true, leveled: true });
          ctx.audio.play('success');
          const bonus = !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
          ctx.applyDelta({ quality: 10, reliability: 6 }, 100 + bonus);
          ctx.setSiteStatus({
            stageTitle: 'Отметки и координаты вычислены!',
            message: 'На 3D-участке отображены высотные реперы.',
            tone: 'ok',
          });
          setEduFeedback(ctx.feedbackEl, {
            type: 'ok',
            summary: `Высоты и координаты вычислены точно (+${100 + bonus} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`,
            why: `${rows.map((r) => `${hHor.toFixed(1)}−${r.b.toFixed(1)}=${r.targetH.toFixed(1)} м`).join(', ')}; координаты РП-2 (${targetX}; ${targetY}).`,
            practice: 'По этим отметкам строители задают толщину насыпи и глубину свайных фундаментов.',
          });
          render();
        } else {
          ctx.audio.play('warning');
          ctx.applyDelta({ quality: scaledMetricPenalty(ctx, -3) }, -scaledPenalty(ctx, 10));
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: 'В расчётах есть расхождение с журналом нивелирования.',
            why: `Проверьте вычитание H = ${hHor.toFixed(1)} − b по каждой точке и координаты X = ${baseX}${dxStr}, Y = ${baseY}${dyStr}.`,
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
        isBeg ? 'Вычисли 2 высотные отметки (Hгор=50 м)' : isExp ? 'Нивелирование I класса (Hгор=63.4 м)' : 'Определи координаты и высотные отметки',
        `Вычислите проектные высоты ${rows.length} точек и плоские координаты РП-2 по результатам измерений.`
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() =>
        `${rows.map((r) => `${r.label.split(' ')[0]} = ${r.targetH.toFixed(1)} м`).join(', ')}; координаты РП-2: X = ${targetX}, Y = ${targetY}.`
      );
      ctx.showMentor('Формула геометрического нивелирования: Hточки = Hгоризонта − отсчёт по рейке b.');
      render();
    },
    forceComplete: () => {
      rows.forEach((r) => (r.guessH = r.targetH));
      coordX = targetX;
      coordY = targetY;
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
  const isBeg = ctx.difficulty === 'beginner';
  const isExp = ctx.difficulty === 'expert';

  let stakeMode: 'road' | 'bridge' = 'road';
  const stakes: Record<'road' | 'bridge', { id: string; label: string; targetX: number; targetY: number; placed: boolean }[]> = isBeg
    ? {
        road: [
          { id: 'r1', label: 'ПК0+00 (Начало)', targetX: 20, targetY: 50, placed: false },
          { id: 'r2', label: 'ПК0+60 (Середина)', targetX: 50, targetY: 50, placed: false },
          { id: 'r3', label: 'ПК1+20 (Конец)', targetX: 80, targetY: 50, placed: false },
        ],
        bridge: [
          { id: 'b1', label: 'Ось устоя №1', targetX: 20, targetY: 50, placed: false },
          { id: 'b2', label: 'Ось центральной опоры', targetX: 50, targetY: 50, placed: false },
          { id: 'b3', label: 'Ось устоя №3', targetX: 80, targetY: 50, placed: false },
        ],
      }
    : isExp
      ? {
          road: [
            { id: 'r1', label: 'ПК0+00 (НК)', targetX: 14, targetY: 64, placed: false },
            { id: 'r2', label: 'ПК0+35 (КК-1)', targetX: 32, targetY: 42, placed: false },
            { id: 'r3', label: 'ПК0+70 (ВУ кривой)', targetX: 50, targetY: 30, placed: false },
            { id: 'r4', label: 'ПК1+05 (КК-2)', targetX: 68, targetY: 42, placed: false },
            { id: 'r5', label: 'ПК1+40 (КК)', targetX: 86, targetY: 64, placed: false },
          ],
          bridge: [
            { id: 'b1', label: 'Устой З (Ось 1)', targetX: 14, targetY: 58, placed: false },
            { id: 'b2', label: 'Опора №2 (Полка)', targetX: 32, targetY: 46, placed: false },
            { id: 'b3', label: 'Пилон центра', targetX: 50, targetY: 38, placed: false },
            { id: 'b4', label: 'Опора №4 (Гряда)', targetX: 68, targetY: 46, placed: false },
            { id: 'b5', label: 'Устой В (Ось 5)', targetX: 86, targetY: 58, placed: false },
          ],
        }
      : {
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
    const list = getActiveList();
    const count = list.filter((s) => s.placed).length;
    const mapped3D = count === list.length ? 4 : Math.min(4, count);
    ctx.world.setGeodesyState({
      visible: true,
      stakeoutMode: stakeMode,
      stakeoutCount: mapped3D,
      leveled: true,
    });
  };

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';
    const list = getActiveList();
    const total = list.length;
    const count = list.filter((s) => s.placed).length;
    const allDone = count === total;

    appendModelNote(
      ctx.container,
      isExp
        ? `выберите объект разбивки и вынесите ${total} проектных пикетов вдоль переходной кривой в строгом порядке 1→${total}.`
        : `выберите объект разбивки (трасса дороги или оси опор моста) и последовательно забейте ${total} проектных колышка на оси.`
    );

    const modeRow = document.createElement('div');
    modeRow.className = 'mini-btn-row';
    (['road', 'bridge'] as const).forEach((m) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `btn-chip ${stakeMode === m ? 'active' : ''}`;
      btn.textContent = m === 'road' ? '🛣️ Ось автодороги' : '🌉 Оси опор моста';
      btn.disabled = count > 0 && count < total;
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

    // Design centerline dashed guide (straight or curved for expert)
    const poly = document.createElementNS(svgNS, 'polyline');
    poly.setAttribute(
      'points',
      list.map((s) => `${(s.targetX / 100) * 400},${(s.targetY / 100) * 180}`).join(' ')
    );
    poly.setAttribute('fill', 'none');
    poly.setAttribute('stroke', allDone ? '#34d399' : '#fbbf24');
    poly.setAttribute('stroke-width', allDone ? '5' : '3');
    if (!allDone) poly.setAttribute('stroke-dasharray', '8 6');
    svg.appendChild(poly);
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
            summary: `Разбивку ведут последовательно от пикета №1 к №${total} (следующий — ${list[count].label}).`,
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
        const basePts = isBeg ? 33 : isExp ? 20 : 25;
        ctx.applyDelta({ reliability: 4, schedule: 3 }, basePts + bonus);
        setEduFeedback(ctx.feedbackEl, {
          type: 'ok',
          summary: doneNow
            ? `Разбивка ${stakeMode === 'bridge' ? 'опор моста' : 'оси дороги'} завершена (+${basePts + bonus} очков)!`
            : `Закреплён пикет «${st.label}» (${idx + 1}/${total}, +${basePts} очков).`,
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
      const total = getActiveList().length;
      ctx.setHeader(
        'ЗАДАНИЕ 4 ИЗ 5 • ГЕОДЕЗИЧЕСКАЯ РАЗБИВКА',
        isBeg
          ? 'Базовая разбивка прямой оси (3 пикета)'
          : isExp
            ? 'Разбивка криволинейной оси (5 пикетов)'
            : 'Выполни разбивку трассы или опор моста',
        `Закрепите ${total} проектные точки на местности в правильном порядке, чтобы натянуть разбивочный шнур в 3D.`
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => `Нажимайте последовательно по точкам 1 → ${total} вдоль проектной оси на схеме.`);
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
  const isBeg = ctx.difficulty === 'beginner';
  const isExp = ctx.difficulty === 'expert';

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

  const baseSpecialistRecords: StationRecord[] = [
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

  const records: StationRecord[] = isBeg
    ? baseSpecialistRecords.slice(0, 2)
    : isExp
      ? [
          {
            id: 'st1',
            prismIdx: 0,
            station: 'Станция №1 (РП-0 → РП-1)',
            reading: 'a = 1.520 м, b = 1.410 м (Δh = +0.110 м)',
            closure: 'Допуск ±2 мм',
            isError: false,
            why: 'Ход на РП-1 замкнут в пределах ±2 мм.',
            fixed: false,
          },
          {
            id: 'st2',
            prismIdx: 1,
            station: 'Станция №2 (РП-1 → РП-2)',
            reading: 'a = 1.605 м, b = 1.880 м (Δh = −0.275 м)',
            closure: 'Допуск ±3 мм',
            isError: false,
            why: 'На РП-2 веха выставлена строго по круглому уровню, невязки нет.',
            fixed: false,
          },
          {
            id: 'st3',
            prismIdx: 2,
            station: 'Станция №3 (РП-2 → РП-3)',
            reading: 'a = 1.710 м, b = 2.044 м (Сбой пятки рейки!)',
            closure: 'Невязка fh = −34 мм (> доп. 8 мм)',
            isError: true,
            why: 'На станции №3 рейка поставлена на рыхлый грунт без башмака — просадка дала грубую невязку −34 мм при допуске 8 мм!',
            fixed: false,
          },
          {
            id: 'st4',
            prismIdx: 0,
            station: 'Станция №4 (РП-3 → РП-0, замыкание)',
            reading: 'a = 1.430 м, b = 1.265 м (Δh = +0.165 м)',
            closure: 'Допуск ±2 мм',
            isError: false,
            why: 'Замыкающий отсчёт на базовый репер РП-0 выполнен корректно.',
            fixed: false,
          },
        ]
      : baseSpecialistRecords;

  const errorStation = records.find((r) => r.isError)!;
  let inspectedId: string | null = isExp ? 'st1' : 'st2';
  let done = false;

  const sync3D = () => {
    ctx.world.setGeodesyState({
      visible: true,
      leveled: true,
      errorStationIdx: errorStation.prismIdx,
      errorFixed: done,
      aimTargetIdx: done ? errorStation.prismIdx : null,
    });
  };

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';

    appendModelNote(
      ctx.container,
      'изучите журнал нивелирного хода и 3D-макет (где подсвечена проблемная веха), найдите станцию с грубой невязкой и исправьте замер.'
    );

    const sheet = document.createElement('div');
    sheet.className = 'invoice-sheet';
    sheet.innerHTML = `
      <div class="invoice-header">
        <span>Журнал замкнутого хода</span>
        <span class="tag-pill ${done ? 'green' : 'red'}">${done ? (isExp ? 'Невязка fh = 1 мм ≤ 8 мм ✓' : 'Невязка fh = 2 мм ≤ 12 мм ✓') : isExp ? 'Невязка fh = −34 мм (БРАК)' : 'Невязка fh = +48 мм (БРАК)'}</span>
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
            practice: 'Посмотрите на 3D-макет и значения невязки в журнале — ищите превышение допуска.',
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
            summary: `Сначала выберите в журнале проблемную станцию (${errorStation.station}).`,
            why: errorStation.why,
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
          message: 'Проблемная станция переснята строго по уровню. Итоговая невязка в допуске.',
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
        isBeg
          ? 'Найди грубую ошибку на 2 станциях'
          : isExp
            ? 'Аудит невязки замкнутого хода (4 станции)'
            : 'Найди ошибку измерений в замкнутом ходе',
        'Выявите станцию с грубой невязкой по 3D-макету и журналу замеров, затем выполните повторное измерение.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() =>
        isExp
          ? 'Ошибка на Станции №3 (РП-3, сбой пятки рейки, невязка −34 мм > 8 мм). Выберите её и нажмите кнопку исправления.'
          : 'На 3D-площадке наклонена веха на РП-2 (Станция №2, невязка +48 мм). Выберите её и нажмите кнопку исправления.'
      );
      ctx.showMentor('Посмотрите на журнал и 3D-сцену — одна из станций даёт грубую невязку и портит весь нивелирный ход!');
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
