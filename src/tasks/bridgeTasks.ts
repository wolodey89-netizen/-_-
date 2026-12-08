import type { BridgeStyle } from '../world3d';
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
// ЗАДАНИЕ 1: «Собери мост» (Drag-and-drop / tap-to-place сборка в 3D)
// ============================================================================
function bridgeTask1(ctx: TaskContext): TaskController {
  const isBeg = ctx.difficulty === 'beginner';
  const isExp = ctx.difficulty === 'expert';
  const chosenStyle: BridgeStyle = isBeg ? 'beam' : isExp ? 'cable' : 'arch';

  const baseItems: (DndItemDef & { step: number; why: string })[] = [
    {
      id: 'piers',
      step: 1,
      label: isExp ? 'Буронабивные сваи и ростверки' : 'Свайные опоры и устои',
      icon: '🧱',
      sub: isExp ? 'Опирание на коренной грунт' : 'Фундамент в русле реки',
      color: '#38bdf8',
      why: 'Свайные опоры уходят в плотный грунт под дном и воспринимают всю массу будущего моста.',
    },
    {
      id: 'caps',
      step: 2,
      label: isExp ? 'Ригели и опорные части (РОЧ)' : 'Ригели и подферменники',
      icon: '🏗️',
      sub: isExp ? 'Узел передачи усилий' : 'Несущие оголовки опор',
      color: '#0ea5e9',
      why: 'Ригели объединяют стойки в жёсткую раму и передают давление от пролётных балок на опоры.',
    },
    {
      id: 'deck',
      step: 3,
      label: isExp ? 'Ортотропная плита пролёта' : 'Пролётные балки и плита',
      icon: '🛣️',
      sub: isExp ? 'Несущая проезжая часть' : 'Проезжая часть над рекой',
      color: '#f59e0b',
      why: 'Пролётные балки и железобетонная плита связывают оба берега и несут транспортную нагрузку.',
    },
    {
      id: 'arch',
      step: 4,
      label: isExp ? 'Пилоны и вантовая система' : 'Арочный свод и ограждения',
      icon: '🌉',
      sub: isExp ? 'Подвеска главного пролёта' : 'Усиление и безопасность',
      color: '#10b981',
      why: isExp
        ? 'Пилоны с вантами перераспределяют растягивающие усилия и удерживают длинный судоходный пролёт.'
        : 'Арочный свод разгружает главный пролёт, а перила и разметка обеспечивают безопасность движения.',
    },
  ];

  const items = isBeg ? baseItems.slice(0, 3) : baseItems;
  const totalSteps = items.length;

  const slotDefs: { slotId: string; acceptItemId: string; label: string; step: number }[] = isBeg
    ? [
        { slotId: 'slot_3', acceptItemId: 'deck', label: 'Ярус 3 (верх): Пролётные балки и проезжая часть', step: 3 },
        { slotId: 'slot_2', acceptItemId: 'caps', label: 'Ярус 2: Оголовки и ригели опор', step: 2 },
        { slotId: 'slot_1', acceptItemId: 'piers', label: 'Ярус 1 (низ): Фундамент и опоры в русле', step: 1 },
      ]
    : isExp
      ? [
          { slotId: 'slot_4', acceptItemId: 'arch', label: 'Верхний контур: Система подвески и пилоны', step: 4 },
          { slotId: 'slot_3', acceptItemId: 'deck', label: 'Пролётный уровень: Проезжая часть над руслом', step: 3 },
          { slotId: 'slot_2', acceptItemId: 'caps', label: 'Опорный узел: Распределение нагрузки на стойки', step: 2 },
          { slotId: 'slot_1', acceptItemId: 'piers', label: 'Подводный контур: Основание в грунте дна', step: 1 },
        ]
      : [
          { slotId: 'slot_4', acceptItemId: 'arch', label: 'Ярус 4: Верхний арочный свод и перила', step: 4 },
          { slotId: 'slot_3', acceptItemId: 'deck', label: 'Ярус 3: Пролётное строение и плита', step: 3 },
          { slotId: 'slot_2', acceptItemId: 'caps', label: 'Ярус 2: Оголовки и ригели опор', step: 2 },
          { slotId: 'slot_1', acceptItemId: 'piers', label: 'Ярус 1: Фундамент и опоры в русле', step: 1 },
        ];

  const placedIds = new Set<string>();
  const scrambledItems = isBeg ? [items[2], items[0], items[1]] : [items[2], items[0], items[3], items[1]];
  let selectedItemId: string | null = null;
  let currentStage = 0;
  let mistakes = 0;
  let cleanupDnd: (() => void) | null = null;

  const handleDropAttempt = (itemId: string, slotId: string) => {
    const slot = slotDefs.find((s) => s.slotId === slotId);
    const item = items.find((i) => i.id === itemId);
    if (!slot || !item) return;

    if (slot.acceptItemId !== itemId) {
      mistakes++;
      ctx.audio.play('warning');
      ctx.applyDelta(
        { quality: scaledMetricPenalty(ctx, -2) },
        -scaledPenalty(ctx, 5)
      );
      setEduFeedback(ctx.feedbackEl, {
        type: 'warn',
        summary: `Элемент «${item.label}» не подходит для ячейки «${slot.label}».`,
        why: 'Каждый конструктивный узел занимает строго своё место по высоте: от свайного основания до верхних конструкций.',
        practice: 'На монтажных схемах каждый элемент имеет маркировку яруса и оси установки.',
      });
      selectedItemId = null;
      render();
      return;
    }

    if (item.step !== currentStage + 1) {
      mistakes++;
      ctx.audio.play('warning');
      ctx.applyDelta(
        { schedule: scaledMetricPenalty(ctx, -3) },
        -scaledPenalty(ctx, 5)
      );
      const nextNeed = items.find((x) => x.step === currentStage + 1)!;
      setEduFeedback(ctx.feedbackEl, {
        type: 'warn',
        summary: `Нарушен порядок сборки: нельзя монтировать «${item.label}» раньше предыдущего яруса.`,
        why: `Сначала установите «${nextNeed.label}» (этап ${nextNeed.step}), иначе верхним конструкциям не на что опереться.`,
        practice: 'Монтаж мостовых конструкций ведут строго снизу вверх по технологической карте.',
      });
      selectedItemId = null;
      render();
      return;
    }

    placedIds.add(itemId);
    selectedItemId = null;
    currentStage = item.step;
    const isFinished = currentStage === totalSteps;
    ctx.world.setBridgeAssemblyStage(isFinished ? 4 : currentStage);
    ctx.audio.play(isFinished ? 'success' : 'place');

    const bonus = isFinished && !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
    const basePts = isBeg ? 33 : 25;
    const stepPts = basePts + bonus;
    ctx.applyDelta({ reliability: 4, quality: 3 }, stepPts);

    ctx.setSiteStatus({
      stageTitle: `Сборка моста • Установлено ${currentStage}/${totalSteps}`,
      message: `В 3D-сцене смонтирован элемент: «${item.label}».`,
      nextHint:
        !isFinished
          ? `Перетащите следующий ярус (${currentStage + 1} из ${totalSteps}).`
          : 'Мост собран! Переходите к расчёту расположения опор.',
      tone: isFinished ? 'ok' : 'info',
    });

    if (isFinished) {
      setEduFeedback(ctx.feedbackEl, {
        type: 'ok',
        summary: `${isBeg ? 'Балочный' : isExp ? 'Вантовый' : 'Арочный'} мост полностью собран (+${stepPts} очков${bonus > 0 ? `, включая бонус +${bonus} без подсказок` : ''})!`,
        why: `${item.why} Последовательность снизу вверх обеспечила устойчивость на каждом этапе.`,
        practice: 'После завершения сборки моста инженеры переходят к детальной привязке опор и проверке грунтов русла.',
      });
      ctx.showMentor('Отличная сборка! Все ярусы моста появились в 3D-сцене в правильном порядке.');
    } else {
      setEduFeedback(ctx.feedbackEl, {
        type: 'ok',
        summary: `Установлен ярус ${currentStage}/${totalSteps}: «${item.label}» (+${basePts} очков).`,
        why: item.why,
        practice: 'Каждый смонтированный ярус принимает нагрузку от следующего конструктивного элемента.',
      });
    }
    render();
  };

  const render = () => preserveTaskScroll(() => {
    if (cleanupDnd) {
      cleanupDnd();
      cleanupDnd = null;
    }
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';

    const slots: DndSlotDef[] = slotDefs.map((s) => ({
      slotId: s.slotId,
      acceptItemId: s.acceptItemId,
      label: s.label,
      placedItem: placedIds.has(s.acceptItemId) ? items.find((i) => i.id === s.acceptItemId) ?? null : null,
    }));

    cleanupDnd = renderDragDropBoard({
      parent: ctx.container,
      items: scrambledItems,
      slots,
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
        ? 'Конструктивная схема вантового моста (собирайте снизу вверх по инженерной функции):'
        : `Конструктивная схема моста (собирайте снизу вверх от Яруса 1 к Ярусу ${totalSteps}):`,
      trayLabel: 'Элементы конструкции (тяните за ⋮⋮ или нажмите для выбора):',
    });

    if (currentStage === totalSteps) {
      addActionButton(ctx.actionsEl, 'ДАЛЕЕ: УСТАНОВКА ОПОР →', 'btn-primary', () => {
        ctx.audio.play('click');
        ctx.onTaskComplete();
      });
    }
  });

  return {
    mount: () => {
      ctx.world.setQualityState({ mode: 'hidden' });
      ctx.world.setRoadDefectsMode(false);
      ctx.world.setCustomRoutePoints(null);
      ctx.world.setRoadConstructionStage(5, { compacted: true });
      ctx.world.setRoadEquipment({ markings: false, signs: false, guardrails: false, lights: false });
      ctx.world.setBridgeTaskMode('assembly', { style: chosenStyle, stage: 0, trusses: [0, 0, 0] });
      ctx.world.focusCamera('bridge');
      ctx.setHeader(
        'ЗАДАНИЕ 1 ИЗ 5 • СБОРКА МОСТА',
        isBeg ? 'Собери балочный мост (3 яруса)' : isExp ? 'Собери вантовый магистральный мост' : 'Собери арочный мост из элементов',
        isBeg
          ? 'Перетащите 3 базовых элемента в сборочную зону снизу вверх (фундамент → ригели → пролёт) — мост появится в 3D.'
          : isExp
            ? 'Без подсказок номеров ярусов соберите вантовый переход снизу вверх: сваи → РОЧ и ригели → ортотропная плита → пилоны и ванты.'
            : 'Перетаскивайте конструктивные элементы в сборочную зону снизу вверх (от Яруса 1 к Ярусу 4) — мост будет появляться в 3D.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => {
        const next = items.find((i) => i.step === currentStage + 1);
        return next
          ? `Следующим устанавливается этап ${next.step}: «${next.label}». Перетащите его в нижнюю свободную ячейку схемы.`
          : 'Все элементы уже установлены! Нажмите «Далее».';
      });
      ctx.setSiteStatus({
        stageTitle: `Стройплощадка • ${isBeg ? 'Балочный' : isExp ? 'Вантовый' : 'Арочный'} мост`,
        message: 'Береговые площадки подготовлены. Начните монтаж с фундамента и свайных опор.',
        nextHint: `Установите этап 1 — ${items[0].label.toLowerCase()}.`,
        tone: 'info',
      });
      ctx.showMentor('Перетаскивайте элементы пальцем или мышью прямо на схему — или нажмите на деталь и затем на ячейку.');
      render();
    },
    forceComplete: () => {
      currentStage = totalSteps;
      items.forEach((i) => placedIds.add(i.id));
      ctx.world.setBridgeAssemblyStage(4);
      ctx.applyDelta({ reliability: 16, quality: 12 }, 100);
      ctx.onTaskComplete();
    },
    cleanup: () => {
      if (cleanupDnd) cleanupDnd();
    },
  };
}

// ============================================================================
// ЗАДАНИЕ 2: «Установи опоры» (выбор точек на интерактивной схеме реки -> 3D)
// ============================================================================
function bridgeTask2(ctx: TaskContext): TaskController {
  const isBeg = ctx.difficulty === 'beginner';
  const isExp = ctx.difficulty === 'expert';

  interface PierStation {
    id: string;
    x: number;
    label: string;
    geology: string;
    safe: boolean;
    reason: string;
  }

  const stations: PierStation[] = isBeg
    ? [
        { id: 'w_bank', x: -8.2, label: '−8 м (Зап. берег)', geology: 'Плотный суглинок ✓', safe: true, reason: 'Устойчивый береговой устой' },
        { id: 'w_silt', x: -4.2, label: '−4 м (Ил)', geology: 'Мягкий ил ⚠', safe: false, reason: 'Илистый грунт даст опасную просадку опоры!' },
        { id: 'center_rock', x: 0.0, label: '0 м (Островок)', geology: 'Скальный выход ✓', safe: true, reason: 'Прочное скальное основание для центральной опоры малого моста' },
        { id: 'e_scour', x: 4.2, label: '+4 м (Песок)', geology: 'Плывун ⚠', safe: false, reason: 'Сильное течение размоет песок вокруг сваи!' },
        { id: 'e_bank', x: 8.2, label: '+8 м (Вост. берег)', geology: 'Плотный суглинок ✓', safe: true, reason: 'Устойчивый восточный устой' },
      ]
    : isExp
      ? [
          { id: 'w_bank', x: -8.2, label: '−8 м (Устой З)', geology: 'ИГЭ-1: Суглинок', safe: true, reason: 'Устойчивый береговой устой' },
          { id: 'w_ledge', x: -5.8, label: '−5.8 м (Полка)', geology: 'ИГЭ-3: Известняк', safe: true, reason: 'Прочная скальная полка вне зоны размыва' },
          { id: 'w_karst', x: -3.2, label: '−3.2 м (Карст)', geology: 'ИГЭ-4: Карст/фарватер', safe: false, reason: 'Карстовая полость и смещённый фарватер — опора просядет!' },
          { id: 'center', x: 0.0, label: '0 м (Течение)', geology: 'ИГЭ-2: Ил 4.5 м', safe: false, reason: 'Глубокий слой мягкого ила в центре русла!' },
          { id: 'e_chan', x: 3.2, label: '+3.2 м (Гряда)', geology: 'ИГЭ-3: Известняк', safe: true, reason: 'Плотный известняк выдержит свайный ростверк' },
          { id: 'e_scour', x: 5.8, label: '+5.8 м (Линза)', geology: 'ИГЭ-5: Плывун', safe: false, reason: 'Водонасыщенный плывун размывается при паводке!' },
          { id: 'e_bank', x: 8.2, label: '+8 м (Устой В)', geology: 'ИГЭ-1: Суглинок', safe: true, reason: 'Устойчивый восточный устой' },
        ]
      : [
          { id: 'w_bank', x: -8.2, label: '−8 м (Зап. берег)', geology: 'Плотный суглинок', safe: true, reason: 'Устойчивый береговой устой' },
          { id: 'w_silt', x: -5.8, label: '−5.8 м (Мелководье)', geology: 'Мягкий ил', safe: false, reason: 'Илистый грунт даст опасную просадку опоры!' },
          { id: 'w_chan', x: -3.2, label: '−3.2 м (Край русла)', geology: 'Скальный грунт', safe: true, reason: 'Прочное основание у края русла' },
          { id: 'center', x: 0.0, label: '0 м (Фарватер)', geology: 'Глубокое течение', safe: false, reason: 'Опора в центре фарватера перекроет проход судам и соберёт ледоход!' },
          { id: 'e_chan', x: 3.2, label: '+3.2 м (Край русла)', geology: 'Скальный грунт', safe: true, reason: 'Прочное основание на восточной стороне русла' },
          { id: 'e_scour', x: 5.8, label: '+5.8 м (Песок)', geology: 'Размываемый песок', safe: false, reason: 'Сильное течение размоет песчаную линзу вокруг сваи!' },
          { id: 'e_bank', x: 8.2, label: '+8 м (Вост. берег)', geology: 'Плотный суглинок', safe: true, reason: 'Устойчивый восточный устой' },
        ];

  const requiredCount = isBeg ? 3 : 4;
  const selectedIds = new Set<string>(['w_bank', 'e_bank']);
  let done = false;
  let mistakes = 0;

  const syncPreview = (solid = false) => {
    const xs = stations.filter((s) => selectedIds.has(s.id)).map((s) => s.x);
    ctx.world.setBridgePierLayout(xs, !solid);
  };

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';

    appendModelNote(
      ctx.container,
      isBeg
        ? 'выберите ровно 3 опоры на схеме (оба берега и скальный островок в центре), избегая ила и плывуна.'
        : isExp
          ? 'паводковый створ со смещённым фарватером! Выберите ровно 4 опоры на плотных ИГЭ-1 (суглинок) и ИГЭ-3 (известняк), обходя карст, ил и плывун.'
          : 'выберите ровно 4 точки опор на профиле реки: по краям берегов и на скальных полках, обходя ил, песок и судоходный фарватер.'
    );

    const statusBar = document.createElement('div');
    statusBar.className = 'choice-meta';
    statusBar.innerHTML = `<span class="tag-pill ${selectedIds.size === requiredCount ? 'green' : 'amber'}">Выбрано опор: ${selectedIds.size} / ${requiredCount}</span>`;
    ctx.container.appendChild(statusBar);

    const scheme = document.createElement('div');
    scheme.className = 'pier-scheme';

    const waterBand = document.createElement('div');
    waterBand.className = 'pier-water-band';
    waterBand.innerHTML = isExp
      ? '<span>🌊 Сложный паводковый створ • Карта ИГЭ дна</span>'
      : '<span>🌊 Уровень реки и судоходный фарватер</span>';
    scheme.appendChild(waterBand);

    const grid = document.createElement('div');
    grid.className = 'pier-stations-grid';
    if (isBeg) grid.style.gridTemplateColumns = 'repeat(5, minmax(0, 1fr))';
    for (const st of stations) {
      const active = selectedIds.has(st.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.disabled = done;
      btn.className = `pier-node ${active ? 'active' : ''} ${done && st.safe ? 'ok' : ''}`;
      btn.innerHTML = `
        <div class="pier-pillar-icon">${active ? '🏛️' : '┼'}</div>
        <div class="pier-node-pos">${st.label}</div>
        <div class="pier-node-geo">${st.geology}</div>
      `;
      btn.addEventListener('click', () => {
        if (done) return;
        ctx.audio.play('click');
        if (selectedIds.has(st.id)) {
          selectedIds.delete(st.id);
        } else {
          if (selectedIds.size >= requiredCount) {
            const first = selectedIds.values().next().value as string;
            selectedIds.delete(first);
          }
          selectedIds.add(st.id);
        }
        syncPreview(false);
        render();
      });
      grid.appendChild(btn);
    }
    scheme.appendChild(grid);
    ctx.container.appendChild(scheme);

    if (!done) {
      addActionButton(ctx.actionsEl, 'ПОДТВЕРДИТЬ И УСТАНОВИТЬ ОПОРЫ', 'btn-primary', () => {
        if (selectedIds.size !== requiredCount) {
          ctx.audio.play('warning');
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: `Выберите ровно ${requiredCount} позиции для опор (сейчас выбрано: ${selectedIds.size}).`,
            why: 'Каждая опора должна опираться на плотный грунт, равномерно разделяя пролёты.',
            practice: 'Геологическая разведка дна определяет точные оси свайных фундаментов.',
          });
          return;
        }
        const picked = stations.filter((s) => selectedIds.has(s.id));
        const bad = picked.filter((s) => !s.safe);
        if (bad.length === 0) {
          done = true;
          syncPreview(true);
          const bonus = !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
          const pts = Math.max(60, 100 - mistakes * scaledPenalty(ctx, 10)) + bonus;
          ctx.audio.play('success');
          ctx.applyDelta({ reliability: 12, quality: 8 }, pts);
          ctx.setSiteStatus({
            stageTitle: 'Опоры моста установлены!',
            message: `Все ${requiredCount} бетонные опоры возведены на плотных грунтах.`,
            nextHint: 'Следующий этап — монтаж пролётного строения башенным краном.',
            tone: 'ok',
          });
          setEduFeedback(ctx.feedbackEl, {
            type: 'ok',
            summary: `Опоры установлены на прочном грунте (+${pts} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`,
            why: isExp
              ? 'Опоры встали на суглинке (±8 м) и известняковых полках (−5.8 м и +3.2 м), обойдя карстовую полость и плывун.'
              : 'Опоры встали на плотных береговых и скальных грунтах, обеспечив устойчивость моста.',
            practice: 'Инженер-мостовик всегда совмещает проектную схему пролётов с картой инженерной геологии дна.',
          });
          ctx.showMentor('Отличная привязка! Теперь пролёты равномерно распределяют нагрузку, а русло не загромождено.');
          render();
        } else {
          mistakes++;
          ctx.audio.play('warning');
          ctx.applyDelta({ reliability: scaledMetricPenalty(ctx, -5) }, -scaledPenalty(ctx, 10));
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: `Проблема на точке «${bad[0].label}» — опоры не утверждены.`,
            why: bad.map((b) => `${b.label}: ${b.reason}`).join(' '),
            practice: 'Попадание опоры на ил, карст или в центр фарватера приводит к перекосу моста или ледовому затору.',
          });
        }
      });
    } else {
      addActionButton(ctx.actionsEl, 'ДАЛЕЕ: МОНТАЖ КРАНОМ →', 'btn-primary', () => {
        ctx.audio.play('click');
        ctx.onTaskComplete();
      });
    }
  };

  return {
    mount: () => {
      ctx.world.setBridgeTaskMode('planning', { style: isBeg ? 'beam' : isExp ? 'cable' : 'arch', stage: 0 });
      ctx.world.focusCamera('bridge');
      syncPreview(false);
      ctx.setHeader(
        'ЗАДАНИЕ 2 ИЗ 5 • РАСПОЛОЖЕНИЕ ОПОР',
        isBeg ? 'Установи 3 опоры через малый створ' : isExp ? 'Привязка опор в карстовом створе' : 'Установи опоры на схеме реки',
        isBeg
          ? 'Выберите 3 прочные позиции для опор (оба берега и скальный островок) и подтвердите установку.'
          : isExp
            ? 'Изучите инженерно-геологические элементы (ИГЭ) и расставьте 4 опоры на суглинке и известняке, избегая карста и плывуна.'
            : 'Выберите 4 надёжные точки опор на профиле реки (исключив мягкий ил, песок и судоходный фарватер) и подтвердите установку в 3D.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() =>
        isBeg
          ? 'Выберите −8 м (Зап. берег), 0 м (Скальный островок) и +8 м (Вост. берег).'
          : isExp
            ? 'Прочные слои ИГЭ-1 и ИГЭ-3 находятся на −8 м, −5.8 м, +3.2 м и +8 м.'
            : 'Надёжнее всего ставить опоры симметрично на −8 м, −3.2 м, +3.2 м и +8 м — там плотный суглинок и скальный грунт.'
      );
      ctx.setSiteStatus({
        stageTitle: 'Проектирование опор • Схема дна',
        message: `На реке показана голограмма будущих опор. Выберите ${requiredCount} безопасные позиции.`,
        nextHint: `Нажмите на ${requiredCount} точки на схеме и подтвердите установку.`,
        tone: 'info',
      });
      ctx.showMentor('Опирайте сваи на плотный грунт и не перекрывайте судоходный фарватер!');
      render();
    },
    forceComplete: () => {
      selectedIds.clear();
      stations.filter((s) => s.safe).forEach((s) => selectedIds.add(s.id));
      syncPreview(true);
      ctx.applyDelta({ reliability: 12, quality: 8 }, 100);
      ctx.onTaskComplete();
    },
  };
}

// ============================================================================
// ЗАДАНИЕ 3: «Монтаж пролётного строения» (Управление краном + порядок монтажа)
// ============================================================================
function bridgeTask3(ctx: TaskContext): TaskController {
  const isBeg = ctx.difficulty === 'beginner';
  const isExp = ctx.difficulty === 'expert';
  const bridgeStyle: BridgeStyle = isBeg ? 'beam' : isExp ? 'cable' : 'arch';

  interface BayDef {
    idx: number;
    id: string;
    name: string;
    angle: number;
    trolley: number;
    orderGroup: number; // 1 = shore bays (0 or 2), 2 = center closing span (1)
  }

  const allBays: BayDef[] = isExp
    ? [
        { idx: 0, id: 'west', name: 'Левобережная вантовая секция', angle: -0.25, trolley: 7.2, orderGroup: 1 },
        { idx: 1, id: 'center', name: 'Русловая замыкающая секция', angle: 0.42, trolley: 9.8, orderGroup: 2 },
        { idx: 2, id: 'east', name: 'Правобережная вантовая секция', angle: 0.92, trolley: 13.6, orderGroup: 1 },
      ]
    : [
        { idx: 0, id: 'west', name: 'Западный береговой пролёт', angle: -0.25, trolley: 7.2, orderGroup: 1 },
        { idx: 1, id: 'center', name: 'Центральный замыкающий пролёт', angle: 0.42, trolley: 9.8, orderGroup: 2 },
        { idx: 2, id: 'east', name: 'Восточный береговой пролёт', angle: 0.92, trolley: 13.6, orderGroup: 1 },
      ];

  const bays: BayDef[] = isBeg ? [allBays[0], allBays[2]] : allBays;
  const mounted: [boolean, boolean, boolean] = isBeg ? [false, true, false] : [false, false, false];
  const targetCount = bays.length;
  let aimedBayIdx = bays[0].idx;
  let hookLowered = false;
  let windStabilizerOn = !isExp;
  let mistakes = 0;

  const getMountedTargetCount = () => bays.filter((b) => mounted[b.idx]).length;

  const syncCrane = () => {
    const b = allBays[aimedBayIdx];
    const allMounted = getMountedTargetCount() === targetCount;
    ctx.world.setCraneState({
      manual: !allMounted,
      angle: b.angle,
      trolleyDist: b.trolley,
      hookDrop: hookLowered ? 6.4 : 2.5,
      carryingSpan: !allMounted && !mounted[aimedBayIdx],
    });
  };

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';
    const count = getMountedTargetCount();
    const allDone = count === targetCount;

    const consoleBox = document.createElement('div');
    consoleBox.className = 'crane-console';
    consoleBox.innerHTML = `
      <div class="choice-meta">
        <span class="tag-pill ${allDone ? 'green' : 'amber'}">Смонтировано секций: ${count} / ${targetCount}</span>
        <span class="tag-pill">Наведение стрелы: ${allBays[aimedBayIdx].name}</span>
        ${isExp ? `<span class="tag-pill ${windStabilizerOn ? 'green' : 'red'}">Ветер 14 м/с • ${windStabilizerOn ? 'Гаситель ВКЛ ✓' : 'Нужна стабилизация!'}</span>` : ''}
      </div>
    `;

    const bayRow = document.createElement('div');
    bayRow.className = 'mini-btn-row';
    for (const b of bays) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.disabled = allDone;
      btn.className = `btn-chip ${aimedBayIdx === b.idx ? 'active' : ''} ${mounted[b.idx] ? 'ok' : ''}`;
      btn.textContent = `${mounted[b.idx] ? '✓ ' : '🎯 '}${b.name.split(' ')[0]}`;
      btn.addEventListener('click', () => {
        ctx.audio.play('click');
        aimedBayIdx = b.idx;
        hookLowered = false;
        syncCrane();
        render();
      });
      bayRow.appendChild(btn);
    }
    consoleBox.appendChild(bayRow);

    if (isExp && !allDone) {
      const windRow = document.createElement('div');
      windRow.className = 'mini-btn-row';
      const btnWind = document.createElement('button');
      btnWind.type = 'button';
      btnWind.className = `btn-chip ${windStabilizerOn ? 'ok' : 'active'}`;
      btnWind.textContent = windStabilizerOn
        ? '✓ Гаситель раскачки крюка включён'
        : '🌬 Включить гаситель раскачки крюка (ветер 14 м/с)';
      btnWind.addEventListener('click', () => {
        ctx.audio.play('place');
        windStabilizerOn = true;
        render();
      });
      windRow.appendChild(btnWind);
      consoleBox.appendChild(windRow);
    }

    const hookControl = document.createElement('div');
    hookControl.className = 'slider-row';
    hookControl.style.marginTop = '8px';
    hookControl.innerHTML = `
      <div class="slider-top">
        <span>Шаг 2. Управление крюком крана</span>
        <span class="tag-pill ${hookLowered ? 'green' : 'amber'}">${hookLowered ? 'Опущен к опорам' : 'Поднят на стреле'}</span>
      </div>
    `;
    const hookBtns = document.createElement('div');
    hookBtns.className = 'mini-btn-row';

    const btnLower = document.createElement('button');
    btnLower.type = 'button';
    btnLower.className = `btn-chip ${hookLowered ? 'active' : ''}`;
    btnLower.textContent = '⬇ Опустить пролёт к опорам';
    btnLower.disabled = allDone || mounted[aimedBayIdx];
    btnLower.addEventListener('click', () => {
      if (isExp && !windStabilizerOn) {
        mistakes++;
        ctx.audio.play('warning');
        ctx.applyDelta({ reliability: scaledMetricPenalty(ctx, -3) }, -scaledPenalty(ctx, 5));
        setEduFeedback(ctx.feedbackEl, {
          type: 'warn',
          summary: 'Опускать секцию при боковом ветре 14 м/с без гасителя раскачки опасно!',
          why: 'Сначала включите систему ветровой стабилизации крюка, чтобы пролёт не ударил по бетонным опорам.',
          practice: 'На высоких пролётах монтаж при порывистом ветре ведут только с оттяжками и демпферами раскачки.',
        });
        return;
      }
      ctx.audio.play('click');
      hookLowered = true;
      syncCrane();
      render();
    });

    const btnLock = document.createElement('button');
    btnLock.type = 'button';
    btnLock.className = 'btn-primary';
    btnLock.style.padding = '8px 14px';
    btnLock.style.fontSize = '12.5px';
    btnLock.textContent = '🔩 Закрепить пролёт';
    btnLock.disabled = allDone || mounted[aimedBayIdx] || !hookLowered;
    btnLock.addEventListener('click', () => {
      const bay = allBays[aimedBayIdx];
      const shoreDone = mounted[0] && mounted[2];
      if (bay.orderGroup === 2 && !shoreDone && !isBeg) {
        mistakes++;
        ctx.audio.play('warning');
        hookLowered = false;
        syncCrane();
        ctx.applyDelta({ schedule: scaledMetricPenalty(ctx, -3) }, -scaledPenalty(ctx, 5));
        setEduFeedback(ctx.feedbackEl, {
          type: 'warn',
          summary: 'Центральный пролёт нельзя замыкать до установки обоих береговых!',
          why: 'Сначала башенный кран монтирует береговые пролёты — они уравновешивают опоры, и только потом замыкается центр.',
          practice: 'Монтаж от берегов к центру исключает опрокидывающий момент на промежуточные опоры.',
        });
        render();
        return;
      }

      mounted[bay.idx] = true;
      hookLowered = false;
      ctx.world.setBridgeSpanBays([...mounted] as [boolean, boolean, boolean], false);
      const nowCount = getMountedTargetCount();
      const doneNow = nowCount === targetCount;
      if (doneNow) {
        ctx.world.setBridgeSpanBays([true, true, true], true);
        ctx.world.setBridgeAssemblyStage(4);
      } else {
        const nextBay = bays.find((x) => !mounted[x.idx]);
        if (nextBay) aimedBayIdx = nextBay.idx;
      }
      syncCrane();
      ctx.audio.play(doneNow ? 'success' : 'place');
      const bonus = doneNow && !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
      const basePts = isBeg ? 45 : 30;
      ctx.applyDelta({ quality: 4, reliability: 4 }, basePts + bonus);

      ctx.setSiteStatus({
        stageTitle: doneNow ? 'Пролёты смонтированы!' : `Монтаж краном • ${nowCount} из ${targetCount}`,
        message: doneNow
          ? `Все ${targetCount} секции закреплены на опорах и замкнуты в единое пролётное строение!`
          : `Кран установил «${bay.name}» на проектные опоры.`,
        nextHint: doneNow ? 'Переходите к диагностике слабых мест конструкции.' : 'Выберите следующую секцию и наведите кран.',
        tone: doneNow ? 'ok' : 'info',
      });

      setEduFeedback(ctx.feedbackEl, {
        type: 'ok',
        summary: doneNow
          ? `Смонтирована финальная секция (+${basePts + bonus} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`
          : `Закреплена «${bay.name}» (${nowCount}/${targetCount}, +${basePts} очков).`,
        why: doneNow
          ? 'Пролётное строение полностью замкнуто и передаёт усилия на береговые устои.'
          : 'Береговые секции создают надёжную опору для дальнейшего замыкания моста.',
        practice: 'Машинист башенного крана и монтажник работают в связке по радиосвязи, точно совмещая анкерные болты.',
      });
      render();
    });

    hookBtns.append(btnLower, btnLock);
    hookControl.appendChild(hookBtns);
    consoleBox.appendChild(hookControl);
    ctx.container.appendChild(consoleBox);

    if (allDone) {
      addActionButton(ctx.actionsEl, 'ДАЛЕЕ: ПОИСК СЛАБОГО МЕСТА →', 'btn-primary', () => {
        ctx.audio.play('click');
        ctx.onTaskComplete();
      });
    }
  };

  return {
    mount: () => {
      ctx.world.setBridgeTaskMode('assembly', { style: bridgeStyle, stage: 2 });
      ctx.world.setBridgeSpanBays([...mounted] as [boolean, boolean, boolean], false);
      ctx.world.focusCamera('bridge');
      syncCrane();
      ctx.setHeader(
        'ЗАДАНИЕ 3 ИЗ 5 • МОНТАЖ КРАНОМ',
        isBeg
          ? 'Монтаж балочных пролётов (2 секции)'
          : isExp
            ? 'Монтаж вантовых секций при боковом ветре'
            : 'Монтаж пролётного строения',
        isBeg
          ? 'Центральная секция уже на месте. Наведите башенный кран на 2 береговых пролёта, опустите крюк и закрепите их.'
          : isExp
            ? 'При боковом ветре 14 м/с сначала включите гаситель раскачки крюка, затем смонтируйте береговые вантовые секции и замкните русловой пролёт.'
            : 'Наведите стрелу башенного крана на пролёт, опустите груз и закрепите его. Начинайте с береговых пролётов, затем замкните центр.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() =>
        isBeg
          ? 'Выберите Западный и Восточный пролёты по очереди: опустите крюк и нажмите «Закрепить пролёт».'
          : isExp
            ? 'Сначала включите гаситель раскачки крюка, затем смонтируйте Левобережную и Правобережную секции, а последней — Русловую.'
            : 'Порядок монтажа: сначала Западный и Восточный пролёты (в любом порядке), последним — Центральный замыкающий пролёт.'
      );
      ctx.setSiteStatus({
        stageTitle: isExp ? 'Монтаж краном • Боковой ветер 14 м/с' : 'Монтаж пролётов • Башенный кран готов',
        message: 'Опоры и ригели готовы к приёму пролётных секций.',
        nextHint: isExp ? 'Включите гаситель раскачки и начните с береговых секций.' : 'Наведите кран на береговой пролёт, опустите крюк и закрепите.',
        tone: isExp ? 'warn' : 'info',
      });
      ctx.showMentor(
        isExp
          ? 'Над рекой порывистый ветер! Не забудьте стабилизировать крюк и замкнуть центр только после береговых секций.'
          : 'Сначала монтируем береговые пролёты, а центральный устанавливаем последним — для равновесия опор.'
      );
      render();
    },
    forceComplete: () => {
      mounted[0] = true;
      mounted[1] = true;
      mounted[2] = true;
      ctx.world.setCraneState({ manual: false });
      ctx.world.setBridgeSpanBays([true, true, true], true);
      ctx.world.setBridgeAssemblyStage(4);
      ctx.applyDelta({ quality: 12, reliability: 12 }, 90);
      ctx.onTaskComplete();
    },
    cleanup: () => {
      ctx.world.setCraneState({ manual: false });
    },
  };
}

// ============================================================================
// ЗАДАНИЕ 4: «Найди слабое место» (Осмотр 3D-моста + выбор усиления)
// ============================================================================
function bridgeTask4(ctx: TaskContext): TaskController {
  const isBeg = ctx.difficulty === 'beginner';
  const isExp = ctx.difficulty === 'expert';

  interface WeakSpot {
    id: string;
    label: string;
    pos: [number, number, number];
    symptom: string;
    options: { id: string; text: string; ok: boolean; why: string }[];
    fixed: boolean;
  }

  const specialistSpots: WeakSpot[] = [
    {
      id: 'pier_scour',
      label: 'Западный устой (подмыв)',
      pos: [-8.5, 0.7, 2.3],
      symptom: 'Течение подмывает грунт у основания берегового устоя.',
      fixed: false,
      options: [
        { id: 'paint', text: 'Покрасить бетон краской', ok: false, why: 'Краска не удержит грунт от размыва течением.' },
        { id: 'gabion', text: 'Уложить каменные габионы', ok: true, why: 'Сетчатые корзины с камнем гасят энергию потока и защищают устой от размыва.' },
        { id: 'sand', text: 'Подсыпать сухой песок', ok: false, why: 'Песок мгновенно смоет первым паводком.' },
      ],
    },
    {
      id: 'span_crack',
      label: 'Центральный пролёт (прогиб)',
      pos: [0, 1.85, 2.55],
      symptom: 'При проверке выявлен повышенный прогиб середины пролёта.',
      fixed: false,
      options: [
        { id: 'truss', text: 'Добавить стальные фермы усиления', ok: true, why: 'Дополнительная стальная ферма увеличивает жёсткость и снижает прогиб под фурами.' },
        { id: 'signs', text: 'Поставить больше фонарей', ok: false, why: 'Освещение не повышает несущую способность балки.' },
        { id: 'asphalt', text: 'Уложить толстый слой асфальта', ok: false, why: 'Лишний вес асфальта только увеличит нагрузку на пролёт!' },
      ],
    },
    {
      id: 'arch_bolt',
      label: 'Болтовой узел арки',
      pos: [3.8, 4.9, 2.55],
      symptom: 'Вибрация выявила люфт в соединении подвески с аркой.',
      fixed: false,
      options: [
        { id: 'wood', text: 'Забить деревянный клин', ok: false, why: 'Дерево разрушится от вибрации и влаги.' },
        { id: 'bolts', text: 'Установить накладку и высокопрочные болты', ok: true, why: 'Стальная накладка с высокопрочными болтами восстанавливает жёсткость узла.' },
      ],
    },
  ];

  const expertSpots: WeakSpot[] = [
    {
      id: 'pier_scour',
      label: 'Опорная часть РОЧ (перекос)',
      pos: [-8.5, 0.7, 2.3],
      symptom: 'Резинометаллическая опорная часть заклинена от коррозии — пролёт не расширяется при нагреве.',
      fixed: false,
      options: [
        { id: 'weld', text: 'Приварить балку намертво к ригелю', ok: false, why: 'Жёсткая сварка вызовет температурные трещины в бетоне опоры!' },
        { id: 'replace_roch', text: 'Поддомкратить пролёт и заменить РОЧ', ok: true, why: 'Замена опорной части на новую эластомерную восстанавливает свободу температурных перемещений.' },
        { id: 'grease', text: 'Смазать сверху солидолом', ok: false, why: 'Поверхностная смазка не устранит внутреннюю коррозию и разрушение эластомера.' },
      ],
    },
    {
      id: 'span_crack',
      label: 'Ригель опоры №2 (микротрещины)',
      pos: [0, 1.85, 2.55],
      symptom: 'Ультразвук показал раскрытие трещин 0.4 мм в растянутой зоне ригеля.',
      fixed: false,
      options: [
        { id: 'carbon', text: 'Инъектирование эпоксидом и усиление углеволокном', ok: true, why: 'Эпоксидное инъектирование герметизирует трещину, а углеволоконные холсты восстанавливают несущую способность.' },
        { id: 'plaster', text: 'Заштукатурить цементным раствором', ok: false, why: 'Обычная штукатурка не воспринимает растягивающие усилия в ригеле.' },
        { id: 'limit', text: 'Уменьшить высоту перил', ok: false, why: 'Это никак не разгружает растянутую зону железобетонного ригеля.' },
      ],
    },
    {
      id: 'arch_bolt',
      label: 'Вантовый анкер пилона (резонанс)',
      pos: [3.8, 4.9, 2.55],
      symptom: 'При боковом ветре 18 м/с возникает раскачка вант у верхнего анкера.',
      fixed: false,
      options: [
        { id: 'damper', text: 'Установить гидравлические демпферы колебаний', ok: true, why: 'Демпферы гасят аэродинамическую вибрацию вант и защищают анкер от усталостных трещин.' },
        { id: 'loosen', text: 'Ослабить натяжение вант на 30%', ok: false, why: 'Ослабление вант вызовет опасный прогиб всего главного пролёта!' },
        { id: 'paint_cable', text: 'Нанести толстый слой краски', ok: false, why: 'Краска не гасит ветровой резонанс.' },
      ],
    },
  ];

  const spots: WeakSpot[] = isBeg
    ? specialistSpots.slice(0, 2).map((s) => ({ ...s, options: s.options.slice(0, 2) }))
    : isExp
      ? expertSpots
      : specialistSpots;

  let activeId: string | null = spots[0].id;
  let mistakes = 0;

  const sync3D = () => {
    ctx.world.setBridgeInspection(
      true,
      spots.map((s) => ({ id: s.id, fixed: s.fixed }))
    );
    ctx.world.setHotspots(
      spots.map((s) => ({
        id: s.id,
        label: s.label,
        position: s.pos,
        color: 0xf43f5e,
        resolved: s.fixed,
      })),
      (id) => {
        ctx.audio.play('click');
        activeId = id;
        render();
      }
    );
  };

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';
    const fixedCount = spots.filter((s) => s.fixed).length;
    const allFixed = fixedCount === spots.length;

    const status = document.createElement('div');
    status.className = 'choice-meta';
    status.innerHTML = `<span class="tag-pill ${allFixed ? 'green' : 'amber'}">Устранено слабых мест: ${fixedCount} / ${spots.length}</span>`;
    ctx.container.appendChild(status);

    const chipsRow = document.createElement('div');
    chipsRow.className = 'mini-btn-row';
    for (const s of spots) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `btn-chip ${activeId === s.id ? 'active' : ''} ${s.fixed ? 'ok' : ''}`;
      btn.textContent = `${s.fixed ? '✓ ' : '⚠ '}${s.label}`;
      btn.addEventListener('click', () => {
        ctx.audio.play('click');
        activeId = s.id;
        render();
      });
      chipsRow.appendChild(btn);
    }
    ctx.container.appendChild(chipsRow);

    const current = spots.find((s) => s.id === activeId);
    if (current) {
      const box = document.createElement('div');
      box.className = 'slider-row';
      box.innerHTML = `
        <div class="slider-top">
          <span>🔍 ${current.label}</span>
          <span class="tag-pill ${current.fixed ? 'green' : 'red'}">${current.fixed ? 'УСИЛЕНО' : 'ТРЕБУЕТ РЕШЕНИЯ'}</span>
        </div>
        <div style="font-size:12px;color:#cbd5e1;margin-bottom:6px;">${current.symptom}</div>
      `;
      if (!current.fixed) {
        const optList = document.createElement('div');
        optList.className = 'choice-list';
        for (const opt of current.options) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'choice-card';
          b.innerHTML = `<div class="choice-head"><span>🔧 ${opt.text}</span></div>`;
          b.addEventListener('click', () => {
            if (opt.ok) {
              current.fixed = true;
              const nowFixed = spots.filter((x) => x.fixed).length;
              const isAll = nowFixed === spots.length;
              sync3D();
              ctx.audio.play(isAll ? 'success' : 'place');
              const bonus = isAll && !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
              const basePts = isBeg ? 50 : 35;
              ctx.applyDelta({ reliability: 5, quality: 3 }, basePts + bonus);
              if (!isAll) {
                const next = spots.find((x) => !x.fixed);
                if (next) activeId = next.id;
              }
              ctx.setSiteStatus({
                stageTitle: isAll ? 'Усиление моста завершено!' : `Диагностика моста • ${nowFixed}/${spots.length}`,
                message: isAll
                  ? 'Все слабые зоны моста усилены — конструкция готова к приёмочным испытаниям.'
                  : `Узел «${current.label}» усилен прямо на 3D-модели.`,
                tone: isAll ? 'ok' : 'info',
              });
              setEduFeedback(ctx.feedbackEl, {
                type: 'ok',
                summary: isAll
                  ? `Все слабые места устранены (+${basePts + bonus} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`
                  : `Усилен участок «${current.label}» (+${basePts} очков).`,
                why: opt.why,
                practice: 'Мостовики регулярно обследуют узлы крепления, прогибы пролётов и опорные части перед испытаниями.',
              });
              render();
            } else {
              mistakes++;
              ctx.audio.play('warning');
              ctx.applyDelta({ reliability: scaledMetricPenalty(ctx, -3) }, -scaledPenalty(ctx, 5));
              setEduFeedback(ctx.feedbackEl, {
                type: 'warn',
                summary: `Способ «${opt.text}» не устраняет проблему.`,
                why: opt.why,
                practice: 'Выбор усиления должен воздействовать именно на причину снижения устойчивости.',
              });
            }
          });
          optList.appendChild(b);
        }
        box.appendChild(optList);
      }
      ctx.container.appendChild(box);
    }

    if (allFixed) {
      addActionButton(ctx.actionsEl, 'ДАЛЕЕ: ИСПЫТАНИЕ МОСТА →', 'btn-primary', () => {
        ctx.audio.play('click');
        ctx.world.clearHotspots();
        ctx.world.setBridgeInspection(false);
        ctx.onTaskComplete();
      });
    }
  };

  return {
    mount: () => {
      ctx.world.setBridgeTaskMode('assembly', { style: isBeg ? 'beam' : isExp ? 'cable' : 'arch', stage: 4, trusses: [0, 1, 0] });
      ctx.world.focusCamera('bridge_close');
      sync3D();
      ctx.setHeader(
        'ЗАДАНИЕ 4 ИЗ 5 • ДИАГНОСТИКА УСТОЙЧИВОСТИ',
        isBeg ? 'Устрани 2 слабых места моста' : isExp ? 'Экспертная диагностика узлов моста' : 'Найди слабое место моста',
        isExp
          ? 'Ультразвук и датчики выявили 3 сложных дефекта (РОЧ, трещины ригеля, резонанс вант). Выберите инженерно точное усиление.'
          : 'Нажимайте на красные маяки на 3D-мосту, осмотрите проблемные зоны и выберите правильный способ усиления.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() =>
        isBeg
          ? 'Для устоя у воды — каменные габионы; для пролёта — стальные фермы усиления.'
          : isExp
            ? 'РОЧ → поддомкратить и заменить; ригель → инъектирование эпоксидом и углеволокно; ванты → гидравлические демпферы.'
            : 'Для устоя у воды — каменные габионы; для пролёта — стальные фермы; для узла арки — накладка и высокопрочные болты.'
      );
      ctx.setSiteStatus({
        stageTitle: 'Диагностика моста • Обнаружены риски',
        message: `На 3D-модели моста подсвечены ${spots.length} участка с пониженной устойчивостью.`,
        nextHint: `Усильте все ${spots.length} проблемных участка.`,
        tone: 'warn',
      });
      ctx.showMentor('Осмотрите 3D-модель моста — вращайте камеру и нажимайте на красные индикаторы.');
      render();
    },
    forceComplete: () => {
      spots.forEach((s) => (s.fixed = true));
      ctx.world.clearHotspots();
      ctx.world.setBridgeInspection(false);
      ctx.applyDelta({ reliability: 15, quality: 9 }, 105);
      ctx.onTaskComplete();
    },
    cleanup: () => {
      ctx.world.clearHotspots();
      ctx.world.setBridgeInspection(false);
    },
  };
}

// ============================================================================
// ЗАДАНИЕ 5: «Испытание моста» (Прогон нагрузки + визуализация прогиба)
// ============================================================================
function bridgeTask5(ctx: TaskContext): TaskController {
  const isBeg = ctx.difficulty === 'beginner';
  const isExp = ctx.difficulty === 'expert';

  let centerTrusses = isBeg ? 1 : 0;
  const convoyTons = isBeg ? 30 : isExp ? 60 : 45;
  let sensorsCalibrated = false;
  let convoyScheme: 'symmetric' | 'edge' = isExp ? 'edge' : 'symmetric';
  let testState: 'idle' | 'running' | 'passed' | 'failed' = 'idle';
  let animTimer: number | null = null;

  const limitMm = isExp ? 17 : isBeg ? 26 : 22;

  const calcDeflectionMm = (): number => {
    const base = convoyTons === 60 ? 37 : convoyTons === 45 ? 31 : 24;
    const schemePenalty = isExp && convoyScheme === 'edge' ? 6 : 0;
    const reduction = centerTrusses * 7;
    return Math.max(8, base + schemePenalty - reduction);
  };

  const drawOscillograph = (canvas: HTMLCanvasElement, deflMm: number, active: boolean) => {
    const c = canvas.getContext('2d');
    if (!c) return;
    const w = canvas.width;
    const h = canvas.height;
    c.fillStyle = '#091526';
    c.fillRect(0, 0, w, h);

    c.strokeStyle = 'rgba(148,197,255,0.16)';
    c.lineWidth = 1;
    for (let y = 20; y < h; y += 20) {
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(w, y);
      c.stroke();
    }

    const limitY = h * 0.72;
    c.strokeStyle = '#f43f5e';
    c.setLineDash([6, 4]);
    c.beginPath();
    c.moveTo(0, limitY);
    c.lineTo(w, limitY);
    c.stroke();
    c.setLineDash([]);

    c.fillStyle = '#fda4af';
    c.font = 'bold 11px sans-serif';
    c.fillText(`Допустимый прогиб: ${limitMm} мм (колонна ${convoyTons} т)`, 8, limitY - 5);

    const ratio = Math.min(1.3, deflMm / limitMm);
    const peakY = 18 + ratio * (limitY - 18);
    c.strokeStyle = deflMm <= limitMm ? '#34d399' : '#fb7185';
    c.lineWidth = 3;
    c.beginPath();
    for (let x = 0; x <= w; x += 6) {
      const nx = x / w;
      const bell = Math.sin(nx * Math.PI);
      const y = active || testState !== 'idle' ? 18 + bell * (peakY - 18) : 18;
      if (x === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();

    c.fillStyle = '#f8fafc';
    c.font = 'bold 12px sans-serif';
    c.fillText(
      testState === 'idle' ? `Ожидание колонны самосвалов (${convoyTons} т)...` : `Макс. прогиб пролёта: ${deflMm.toFixed(1)} мм`,
      8,
      15
    );
  };

  const runTest = () => {
    if (!sensorsCalibrated) {
      ctx.audio.play('warning');
      setEduFeedback(ctx.feedbackEl, {
        type: 'warn',
        summary: 'Перед запуском грузовиков включите датчики прогиба!',
        why: 'Без калибровки тензодатчиков испытание не фиксирует реальную деформацию пролёта.',
        practice: 'При статических и динамических испытаниях на пролёты устанавливают прогибомеры и тензодатчики.',
      });
      return;
    }

    testState = 'running';
    const defl = calcDeflectionMm();
    const ok = defl <= limitMm && (!isExp || convoyScheme === 'symmetric');
    ctx.world.setBridgeTrusses([1, centerTrusses, 1]);
    ctx.world.setBridgeLoadTest({
      active: true,
      deflectionAmp: ok ? 0.06 : 0.24,
      loadStatuses: [ok ? 'safe' : 'safe', ok ? 'safe' : 'over', 'safe'],
    });
    ctx.audio.play('place');
    render();

    if (animTimer) window.clearTimeout(animTimer);
    animTimer = window.setTimeout(() => {
      if (ok) {
        testState = 'passed';
        ctx.world.setBridgeTaskMode('complete', { style: isBeg ? 'beam' : isExp ? 'cable' : 'arch', stage: 4, trusses: [1, centerTrusses, 1] });
        ctx.world.setRoadConstructionStage(6, { compacted: true });
        ctx.world.setRoadEquipment({ markings: true, signs: true, guardrails: true, lights: true });
        ctx.world.setTrafficEnabled(true);
        ctx.audio.play('success');
        const bonus = !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
        const pts = 100 + bonus;
        ctx.applyDelta({ reliability: 14, quality: 10 }, pts);
        ctx.setSiteStatus({
          stageTitle: 'Испытание пройдено • Мост открыт!',
          message: `Прогиб ${defl} мм в норме (≤ ${limitMm} мм) под колонной ${convoyTons} т. Мост принял транспорт!`,
          tone: 'ok',
        });
        setEduFeedback(ctx.feedbackEl, {
          type: 'ok',
          summary: `Мост выдержал испытание нагрузкой ${convoyTons} т (+${pts} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`,
          why: `При ${centerTrusses} фермах усиления прогиб составил ${defl} мм при норме до ${limitMm} мм — конструкция работает в упругом диапазоне без остаточных деформаций.`,
          practice: 'После успешного прогона гружёных самосвалов комиссия подписывает акт ввода моста в эксплуатацию.',
        });
        ctx.showMentor('Поздравляю! Мост прошёл все проверки и открыт для движения!');
      } else {
        testState = 'failed';
        ctx.world.setBridgeLoadTest({
          active: false,
          deflectionAmp: 0.22,
          loadStatuses: ['safe', 'over', 'safe'],
        });
        ctx.audio.play('warning');
        ctx.applyDelta({ reliability: scaledMetricPenalty(ctx, -4) }, -scaledPenalty(ctx, 10));
        ctx.setSiteStatus({
          stageTitle: 'Испытание не пройдено • Большой прогиб!',
          message: `Прогиб ${defl} мм превысил норму (${limitMm} мм). Усильте центр и проверьте схему колонны!`,
          tone: 'warn',
        });
        setEduFeedback(ctx.feedbackEl, {
          type: 'warn',
          summary: `Прогиб ${defl} мм > ${limitMm} мм: испытание не пройдено.`,
          why: isExp && convoyScheme === 'edge'
            ? 'Несимметричная расстановка самосвалов по одной кромке создала крутящий момент! Переведите колонну в симметричную схему и доведите усиление до 3 ферм.'
            : 'Жёсткости центрального пролёта не хватило под тяжестью колонны. Добавьте стальные фермы усиления и повторите тест.',
          practice: 'Если при испытаниях прогиб превышает расчётный, мост не открывают до усиления несущих балок.',
        });
      }
      render();
    }, 1100);
  };

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';
    const defl = calcDeflectionMm();

    const controls = document.createElement('div');
    controls.className = 'slider-row';
    controls.innerHTML = `
      <div class="slider-top">
        <span>Усиление центра (фермы • колонна ${convoyTons} т)</span>
        <span class="tag-pill ${defl <= limitMm ? 'green' : 'red'}" style="white-space:nowrap;">${centerTrusses} шт. • ${defl} мм</span>
      </div>
    `;
    const row = document.createElement('div');
    row.className = 'mini-btn-row';
    const bMinus = document.createElement('button');
    bMinus.type = 'button';
    bMinus.className = 'btn-chip';
    bMinus.textContent = '− Убрать ферму';
    bMinus.disabled = testState === 'passed' || testState === 'running' || centerTrusses <= 0;
    bMinus.addEventListener('click', () => {
      centerTrusses--;
      ctx.world.setBridgeTrusses([1, centerTrusses, 1]);
      render();
    });

    const bPlus = document.createElement('button');
    bPlus.type = 'button';
    bPlus.className = 'btn-chip active';
    bPlus.textContent = '+ Добавить ферму';
    bPlus.disabled = testState === 'passed' || testState === 'running' || centerTrusses >= 3;
    bPlus.addEventListener('click', () => {
      centerTrusses++;
      ctx.audio.play('place');
      ctx.world.setBridgeTrusses([1, centerTrusses, 1]);
      render();
    });

    const bSensor = document.createElement('button');
    bSensor.type = 'button';
    bSensor.className = `btn-chip ${sensorsCalibrated ? 'ok' : ''}`;
    bSensor.textContent = sensorsCalibrated ? '✓ Датчики включены' : '📡 Включить датчики';
    bSensor.disabled = testState === 'passed' || testState === 'running';
    bSensor.addEventListener('click', () => {
      sensorsCalibrated = true;
      ctx.audio.play('click');
      render();
    });

    row.append(bMinus, bPlus, bSensor);
    controls.appendChild(row);

    if (isExp) {
      const schemeRow = document.createElement('div');
      schemeRow.className = 'mini-btn-row';
      schemeRow.style.marginTop = '6px';
      const bSym = document.createElement('button');
      bSym.type = 'button';
      bSym.className = `btn-chip ${convoyScheme === 'symmetric' ? 'ok' : ''}`;
      bSym.textContent = '⚖ Схема: Симметрично по оси';
      bSym.disabled = testState === 'passed' || testState === 'running';
      bSym.addEventListener('click', () => {
        convoyScheme = 'symmetric';
        ctx.audio.play('click');
        render();
      });

      const bEdge = document.createElement('button');
      bEdge.type = 'button';
      bEdge.className = `btn-chip ${convoyScheme === 'edge' ? 'active' : ''}`;
      bEdge.textContent = '⚠ Схема: По одной кромке';
      bEdge.disabled = testState === 'passed' || testState === 'running';
      bEdge.addEventListener('click', () => {
        convoyScheme = 'edge';
        ctx.audio.play('click');
        render();
      });
      schemeRow.append(bSym, bEdge);
      controls.appendChild(schemeRow);
    }

    ctx.container.appendChild(controls);

    const chart = document.createElement('canvas');
    chart.className = 'deflection-chart';
    chart.width = 380;
    chart.height = 110;
    drawOscillograph(chart, defl, testState === 'running');
    ctx.container.appendChild(chart);

    if (testState !== 'passed') {
      addActionButton(
        ctx.actionsEl,
        testState === 'running' ? 'ИДЁТ ИСПЫТАНИЕ...' : `ЗАПУСТИТЬ КОЛОННУ ${convoyTons} Т`,
        'btn-primary',
        () => {
          if (testState !== 'running') runTest();
        }
      );
    } else {
      addActionButton(ctx.actionsEl, 'ЗАВЕРШИТЬ МИССИЮ МОСТОВИКА →', 'btn-primary', () => {
        ctx.audio.play('click');
        ctx.onTaskComplete();
      });
    }
  };

  return {
    mount: () => {
      ctx.world.setBridgeLoadTest({ active: false, deflectionAmp: 0.08, loadStatuses: ['safe', 'over', 'safe'] });
      ctx.world.setBridgeTrusses([1, centerTrusses, 1]);
      ctx.world.focusCamera('bridge_test');
      ctx.setHeader(
        'ЗАДАНИЕ 5 ИЗ 5 • ИСПЫТАНИЕ МОСТА',
        isBeg ? 'Испытание моста колонной 30 т' : isExp ? 'Сверхтяжёлое испытание 60 т' : 'Испытание моста под нагрузкой',
        isExp
          ? 'Настройте усиление пролёта (допуск ≤ 17 мм), выберите симметричную схему колонны 60 т, включите датчики и проведите тест.'
          : `Настройте усиление пролёта (допуск ≤ ${limitMm} мм), включите датчики прогиба и запустите испытательную колонну ${convoyTons} т.`
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() =>
        isBeg
          ? 'Включите датчики и запустите испытание — для 30 т достаточно 1–2 ферм.'
          : isExp
            ? 'Установите 3 фермы усиления, выберите схему «Симметрично по оси» и включите датчики.'
            : `Включите датчики и доведите усиление центра до 2 ферм, чтобы прогиб не превысил ${limitMm} мм.`
      );
      ctx.setSiteStatus({
        stageTitle: `Приёмочное испытание • Колонна ${convoyTons} т`,
        message: `Тяжёлые самосвалы (${convoyTons} т) готовы к испытательному прогону по мосту.`,
        nextHint: 'Включите датчики и проверьте запас прочности пролёта.',
        tone: 'info',
      });
      ctx.showMentor('Перед открытием моста для жителей его обязательно испытывают гружёными самосвалами!');
      render();
    },
    forceComplete: () => {
      if (animTimer) window.clearTimeout(animTimer);
      ctx.world.setBridgeTaskMode('complete', { style: isBeg ? 'beam' : isExp ? 'cable' : 'arch', stage: 4, trusses: [1, 3, 1] });
      ctx.world.setTrafficEnabled(true);
      ctx.applyDelta({ reliability: 14, quality: 10 }, 100);
      ctx.onTaskComplete();
    },
    cleanup: () => {
      if (animTimer) window.clearTimeout(animTimer);
    },
  };
}

export const BRIDGE_TASKS = [bridgeTask1, bridgeTask2, bridgeTask3, bridgeTask4, bridgeTask5];
