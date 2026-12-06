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
  const items: (DndItemDef & { step: number; why: string })[] = [
    {
      id: 'piers',
      step: 1,
      label: 'Свайные опоры и устои',
      icon: '🧱',
      sub: 'Фундамент в русле реки',
      color: '#38bdf8',
      why: 'Свайные опоры уходят в плотный грунт под дном и воспринимают всю массу будущего моста.',
    },
    {
      id: 'caps',
      step: 2,
      label: 'Ригели и подферменники',
      icon: '🏗️',
      sub: 'Несущие оголовки опор',
      color: '#0ea5e9',
      why: 'Ригели объединяют стойки в жёсткую раму и передают давление от пролётных балок на опоры.',
    },
    {
      id: 'deck',
      step: 3,
      label: 'Пролётные балки и плита',
      icon: '🛣️',
      sub: 'Проезжая часть над рекой',
      color: '#f59e0b',
      why: 'Пролётные балки и железобетонная плита связывают оба берега и несут транспортную нагрузку.',
    },
    {
      id: 'arch',
      step: 4,
      label: 'Арочный свод и ограждения',
      icon: '🌉',
      sub: 'Усиление и безопасность',
      color: '#10b981',
      why: 'Арочный свод разгружает главный пролёт, а перила и разметка обеспечивают безопасность движения.',
    },
  ];

  const slotDefs: { slotId: string; acceptItemId: string; label: string; step: number }[] = [
    { slotId: 'slot_4', acceptItemId: 'arch', label: 'Ярус 4: Верхний арочный свод и перила', step: 4 },
    { slotId: 'slot_3', acceptItemId: 'deck', label: 'Ярус 3: Пролётное строение и плита', step: 3 },
    { slotId: 'slot_2', acceptItemId: 'caps', label: 'Ярус 2: Оголовки и ригели опор', step: 2 },
    { slotId: 'slot_1', acceptItemId: 'piers', label: 'Ярус 1: Фундамент и опоры в русле', step: 1 },
  ];

  const placedIds = new Set<string>();
  const scrambledItems = [items[2], items[0], items[3], items[1]];
  let selectedItemId: string | null = null;
  let currentStage = 0;
  let mistakes = 0;
  let cleanupDnd: (() => void) | null = null;
  const chosenStyle: BridgeStyle = 'arch';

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
        why: 'Каждый конструктивный узел занимает строго своё место по высоте: от свайного основания до верхнего свода.',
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
        why: `Сначала установите «${nextNeed.label}» (ярус ${nextNeed.step}), иначе верхним конструкциям не на что опереться.`,
        practice: 'Монтаж мостовых конструкций ведут строго снизу вверх по технологической карте.',
      });
      selectedItemId = null;
      render();
      return;
    }

    // Success placement!
    placedIds.add(itemId);
    selectedItemId = null;
    currentStage = item.step;
    ctx.world.setBridgeAssemblyStage(currentStage);
    ctx.audio.play(currentStage === 4 ? 'success' : 'place');

    const bonus = currentStage === 4 && !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
    const stepPts = 25 + bonus;
    ctx.applyDelta({ reliability: 4, quality: 3 }, stepPts);

    ctx.setSiteStatus({
      stageTitle: `Сборка моста • Установлено ${currentStage}/4`,
      message: `В 3D-сцене смонтирован элемент: «${item.label}».`,
      nextHint:
        currentStage < 4
          ? `Перетащите следующий ярус (${currentStage + 1} из 4).`
          : 'Мост собран! Переходите к расчёту расположения опор.',
      tone: currentStage === 4 ? 'ok' : 'info',
    });

    if (currentStage === 4) {
      setEduFeedback(ctx.feedbackEl, {
        type: 'ok',
        summary: `Мост полностью собран (+${stepPts} очков${bonus > 0 ? `, включая бонус +${bonus} без подсказок` : ''})!`,
        why: `${item.why} Последовательность снизу вверх обеспечила устойчивость на каждом этапе.`,
        practice: 'После завершения сборки моста инженеры переходят к детальной привязке опор и проверке грунтов русла.',
      });
      ctx.showMentor('Отличная сборка! Все ярусы моста появились в 3D-сцене в правильном порядке.');
    } else {
      setEduFeedback(ctx.feedbackEl, {
        type: 'ok',
        summary: `Установлен ярус ${currentStage}/4: «${item.label}» (+25 очков).`,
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
      slotsLabel: 'Конструктивная схема моста (сверху вниз, собирайте от Яруса 1 к Ярусу 4):',
      trayLabel: 'Элементы конструкции (тяните за ⋮⋮ или нажмите для выбора):',
    });

    if (currentStage === 4) {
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
        'Собери мост из элементов',
        'Перетаскивайте конструктивные элементы в сборочную зону снизу вверх (от Яруса 1 к Ярусу 4) — мост будет появляться в 3D.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => {
        const next = items.find((i) => i.step === currentStage + 1);
        return next
          ? `Следующим устанавливается Ярус ${next.step}: «${next.label}». Перетащите его в нижнюю свободную ячейку схемы.`
          : 'Все элементы уже установлены! Нажмите «Далее».';
      });
      ctx.setSiteStatus({
        stageTitle: 'Стройплощадка • Сборка моста',
        message: 'Береговые площадки подготовлены. Начните монтаж с фундамента и свайных опор.',
        nextHint: 'Установите Ярус 1 — свайные опоры и устои.',
        tone: 'info',
      });
      ctx.showMentor('Перетаскивайте элементы пальцем или мышью прямо на схему — или нажмите на деталь и затем на ячейку.');
      render();
    },
    forceComplete: () => {
      currentStage = 4;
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
  interface PierStation {
    id: string;
    x: number;
    label: string;
    geology: string;
    safe: boolean;
    reason: string;
  }

  const stations: PierStation[] = [
    { id: 'w_bank', x: -8.2, label: '−8 м (Зап. берег)', geology: 'Плотный суглинок', safe: true, reason: 'Устойчивый береговой устой' },
    { id: 'w_silt', x: -5.8, label: '−5.8 м (Мелководье)', geology: 'Мягкий ил', safe: false, reason: 'Илистый грунт даст опасную просадку опоры!' },
    { id: 'w_chan', x: -3.2, label: '−3.2 м (Край русла)', geology: 'Скальный грунт', safe: true, reason: 'Прочное основание у края русла' },
    { id: 'center', x: 0.0, label: '0 м (Фарватер)', geology: 'Глубокое течение', safe: false, reason: 'Опора в центре фарватера перекроет проход судам и соберёт ледоход!' },
    { id: 'e_chan', x: 3.2, label: '+3.2 м (Край русла)', geology: 'Скальный грунт', safe: true, reason: 'Прочное основание на восточной стороне русла' },
    { id: 'e_scour', x: 5.8, label: '+5.8 м (Песок)', geology: 'Размываемый песок', safe: false, reason: 'Сильное течение размоет песчаную линзу вокруг сваи!' },
    { id: 'e_bank', x: 8.2, label: '+8 м (Вост. берег)', geology: 'Плотный суглинок', safe: true, reason: 'Устойчивый восточный устой' },
  ];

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
      'выберите ровно 4 точки опор на профиле реки: по краям берегов и на скальных полках, обходя ил, песок и судоходный фарватер.'
    );

    const statusBar = document.createElement('div');
    statusBar.className = 'choice-meta';
    statusBar.innerHTML = `<span class="tag-pill ${selectedIds.size === 4 ? 'green' : 'amber'}">Выбрано опор: ${selectedIds.size} / 4</span>`;
    ctx.container.appendChild(statusBar);

    const scheme = document.createElement('div');
    scheme.className = 'pier-scheme';

    const waterBand = document.createElement('div');
    waterBand.className = 'pier-water-band';
    waterBand.innerHTML = '<span>🌊 Уровень реки и судоходный фарватер</span>';
    scheme.appendChild(waterBand);

    const grid = document.createElement('div');
    grid.className = 'pier-stations-grid';
    for (const st of stations) {
      const active = selectedIds.has(st.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.disabled = done;
      btn.className = `pier-node ${active ? 'active' : ''} ${done && st.safe ? 'ok' : ''}`;
      btn.innerHTML = `
        <div class="pier-pillar-icon">${active ? '🏛️' : '┼'}</div>
        <div class="pier-node-pos">${st.label}</div>
        <div class="pier-node-geo">${ctx.difficulty === 'expert' && !done ? 'Зонд: см. 3D' : st.geology}</div>
      `;
      btn.addEventListener('click', () => {
        if (done) return;
        ctx.audio.play('click');
        if (selectedIds.has(st.id)) {
          selectedIds.delete(st.id);
        } else {
          if (selectedIds.size >= 4) {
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
        if (selectedIds.size !== 4) {
          ctx.audio.play('warning');
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: `Выберите ровно 4 позиции для опор (сейчас выбрано: ${selectedIds.size}).`,
            why: 'Для трёхпролётного моста через реку нужны два береговых устоя и две промежуточные опоры.',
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
            message: 'Все 4 бетонные опоры возведены на плотных береговых и скальных грунтах.',
            nextHint: 'Следующий этап — монтаж пролётного строения башенным краном.',
            tone: 'ok',
          });
          setEduFeedback(ctx.feedbackEl, {
            type: 'ok',
            summary: `Опоры установлены на прочном грунте (+${pts} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`,
            why: 'Опоры встали на береговых устоях (±8 м) и скальных полках (±3.2 м), оставив центральный фарватер свободным для воды и судов.',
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
            practice: 'Попадание опоры на ил или в центр фарватера приводит к перекосу моста или ледовому затору.',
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
      ctx.world.setBridgeTaskMode('planning', { style: 'arch', stage: 0 });
      ctx.world.focusCamera('bridge');
      syncPreview(false);
      ctx.setHeader(
        'ЗАДАНИЕ 2 ИЗ 5 • РАСПОЛОЖЕНИЕ ОПОР',
        'Установи опоры на схеме реки',
        'Выберите 4 надёжные точки опор на профиле реки (исключив мягкий ил, песок и судоходный фарватер) и подтвердите установку в 3D.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => 'Надёжнее всего ставить опоры симметрично на −8 м, −3.2 м, +3.2 м и +8 м — там плотный суглинок и скальный грунт.');
      ctx.setSiteStatus({
        stageTitle: 'Проектирование опор • Схема дна',
        message: 'На реке показана голограмма будущих опор. Выберите 4 безопасные позиции.',
        nextHint: 'Нажмите на 4 точки на схеме и подтвердите установку.',
        tone: 'info',
      });
      ctx.showMentor('Опирайте сваи на плотный грунт и не перекрывайте центральный судоходный фарватер!');
      render();
    },
    forceComplete: () => {
      selectedIds.clear();
      ['w_bank', 'w_chan', 'e_chan', 'e_bank'].forEach((id) => selectedIds.add(id));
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
  interface BayDef {
    idx: number;
    id: string;
    name: string;
    angle: number;
    trolley: number;
    orderGroup: number; // 1 = shore bays (0 or 2), 2 = center closing span (1)
  }

  const bays: BayDef[] = [
    { idx: 0, id: 'west', name: 'Западный береговой пролёт', angle: -0.25, trolley: 7.2, orderGroup: 1 },
    { idx: 1, id: 'center', name: 'Центральный замыкающий пролёт', angle: 0.42, trolley: 9.8, orderGroup: 2 },
    { idx: 2, id: 'east', name: 'Восточный береговой пролёт', angle: 0.92, trolley: 13.6, orderGroup: 1 },
  ];

  const mounted: [boolean, boolean, boolean] = [false, false, false];
  let aimedBayIdx = 0;
  let hookLowered = false;
  let mistakes = 0;

  const syncCrane = () => {
    const b = bays[aimedBayIdx];
    const allMounted = mounted[0] && mounted[1] && mounted[2];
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
    const count = mounted.filter(Boolean).length;
    const allDone = count === 3;

    const consoleBox = document.createElement('div');
    consoleBox.className = 'crane-console';
    consoleBox.innerHTML = `
      <div class="choice-meta">
        <span class="tag-pill ${allDone ? 'green' : 'amber'}">Смонтировано пролётов: ${count} / 3</span>
        <span class="tag-pill">Наведение стрелы: ${bays[aimedBayIdx].name}</span>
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
      const bay = bays[aimedBayIdx];
      const shoreDone = mounted[0] && mounted[2];
      if (bay.orderGroup === 2 && !shoreDone && ctx.difficulty !== 'beginner') {
        mistakes++;
        ctx.audio.play('warning');
        hookLowered = false;
        syncCrane();
        ctx.applyDelta({ schedule: scaledMetricPenalty(ctx, -3) }, -scaledPenalty(ctx, 5));
        setEduFeedback(ctx.feedbackEl, {
          type: 'warn',
          summary: 'Центральный пролёт нельзя замыкать до установки обоих береговых!',
          why: 'Сначала башенный кран монтирует западный и восточный береговые пролёты — они уравновешивают опоры, и только потом замыкается центр.',
          practice: 'Монтаж от берегов к центру исключает опрокидывающий момент на промежуточные опоры.',
        });
        render();
        return;
      }

      mounted[bay.idx] = true;
      hookLowered = false;
      ctx.world.setBridgeSpanBays([...mounted] as [boolean, boolean, boolean], false);
      const nowCount = mounted.filter(Boolean).length;
      const doneNow = nowCount === 3;
      if (doneNow) {
        ctx.world.setBridgeSpanBays([true, true, true], true);
        ctx.world.setBridgeAssemblyStage(4);
      }
      syncCrane();
      ctx.audio.play(doneNow ? 'success' : 'place');
      const bonus = doneNow && !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
      ctx.applyDelta({ quality: 4, reliability: 4 }, 30 + bonus);

      ctx.setSiteStatus({
        stageTitle: doneNow ? 'Пролёты смонтированы!' : `Монтаж краном • ${nowCount} из 3`,
        message: doneNow
          ? 'Все 3 пролётных строения закреплены на опорах и замкнуты в единую арку!'
          : `Кран установил ${bay.name.toLowerCase()} на проектные опоры.`,
        nextHint: doneNow ? 'Переходите к диагностике слабых мест конструкции.' : 'Выберите следующий пролёт и наведите кран.',
        tone: doneNow ? 'ok' : 'info',
      });

      setEduFeedback(ctx.feedbackEl, {
        type: 'ok',
        summary: doneNow
          ? `Смонтирован финальный пролёт (+${30 + bonus} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`
          : `Закреплён ${bay.name.toLowerCase()} (${nowCount}/3, +30 очков).`,
        why: doneNow
          ? 'Центральный пролёт замкнул конструкцию, передав усилия на оба береговых устоя.'
          : 'Береговые пролёты создают надёжную опору для дальнейшего замыкания середины моста.',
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
      ctx.world.setBridgeTaskMode('assembly', { style: 'arch', stage: 2 });
      ctx.world.setBridgeSpanBays([false, false, false], false);
      ctx.world.focusCamera('bridge');
      syncCrane();
      ctx.setHeader(
        'ЗАДАНИЕ 3 ИЗ 5 • МОНТАЖ КРАНОМ',
        'Монтаж пролётного строения',
        'Наведите стрелу башенного крана на пролёт, опустите груз и закрепите его. Начинайте с береговых пролётов, затем замкните центр.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => 'Порядок монтажа: сначала Западный и Восточный пролёты (в любом порядке), последним — Центральный замыкающий пролёт.');
      ctx.setSiteStatus({
        stageTitle: 'Монтаж пролётов • Башенный кран готов',
        message: 'Опоры и ригели готовы к приёму пролётных балок.',
        nextHint: 'Наведите кран на береговой пролёт, опустите крюк и закрепите.',
        tone: 'info',
      });
      ctx.showMentor('Сначала монтируем береговые пролёты, а центральный устанавливаем последним — для равновесия опор.');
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
  interface WeakSpot {
    id: string;
    label: string;
    pos: [number, number, number];
    symptom: string;
    options: { id: string; text: string; ok: boolean; why: string }[];
    fixed: boolean;
  }

  const spots: WeakSpot[] = [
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
              ctx.applyDelta({ reliability: 5, quality: 3 }, 35 + bonus);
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
                  ? `Все слабые места устранены (+${35 + bonus} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`
                  : `Усилен участок «${current.label}» (+35 очков).`,
                why: opt.why,
                practice: 'Мостовики регулярно обследуют узлы крепления, прогибы пролётов и подмыв опор перед испытаниями.',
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
      ctx.world.setBridgeTaskMode('assembly', { style: 'arch', stage: 4, trusses: [0, 1, 0] });
      ctx.world.focusCamera('bridge_close');
      sync3D();
      ctx.setHeader(
        'ЗАДАНИЕ 4 ИЗ 5 • ДИАГНОСТИКА УСТОЙЧИВОСТИ',
        'Найди слабое место моста',
        'Нажимайте на красные маяки на 3D-мосту, осмотрите проблемные зоны и выберите правильный способ усиления.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => 'Для устоя у воды — каменные габионы; для пролёта — стальные фермы; для узла арки — накладка и высокопрочные болты.');
      ctx.setSiteStatus({
        stageTitle: 'Диагностика моста • Обнаружены риски',
        message: 'На 3D-модели моста подсвечены 3 участка с пониженной устойчивостью.',
        nextHint: 'Усильте все 3 проблемных участка.',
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
  let centerTrusses = 1; // needs >= 2 (or >=3 on Expert) to pass heavy 45t convoy
  let convoyTons = 45;
  let sensorsCalibrated = false;
  let testState: 'idle' | 'running' | 'passed' | 'failed' = 'idle';
  let animTimer: number | null = null;

  const limitMm = ctx.difficulty === 'expert' ? 18 : ctx.difficulty === 'beginner' ? 26 : 22;

  const calcDeflectionMm = (): number => {
    const base = convoyTons === 45 ? 31 : 21;
    const reduction = centerTrusses * 7;
    return Math.max(8, base - reduction);
  };

  const drawOscillograph = (canvas: HTMLCanvasElement, deflMm: number, active: boolean) => {
    const c = canvas.getContext('2d');
    if (!c) return;
    const w = canvas.width;
    const h = canvas.height;
    c.fillStyle = '#091526';
    c.fillRect(0, 0, w, h);

    // Grid
    c.strokeStyle = 'rgba(148,197,255,0.16)';
    c.lineWidth = 1;
    for (let y = 20; y < h; y += 20) {
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(w, y);
      c.stroke();
    }

    // Limit line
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
    c.fillText(`Допустимый прогиб: ${limitMm} мм`, 8, limitY - 5);

    // Deflection curve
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
      testState === 'idle' ? 'Ожидание запуска колонны самосвалов...' : `Макс. прогиб пролёта: ${deflMm.toFixed(1)} мм`,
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
    const ok = defl <= limitMm;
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
        ctx.world.setBridgeTaskMode('complete', { style: 'arch', stage: 4, trusses: [1, centerTrusses, 1] });
        ctx.world.setRoadConstructionStage(6, { compacted: true });
        ctx.world.setRoadEquipment({ markings: true, signs: true, guardrails: true, lights: true });
        ctx.world.setTrafficEnabled(true);
        ctx.audio.play('success');
        const bonus = !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
        const pts = 100 + bonus;
        ctx.applyDelta({ reliability: 14, quality: 10 }, pts);
        ctx.setSiteStatus({
          stageTitle: 'Испытание пройдено • Мост открыт!',
          message: `Прогиб ${defl} мм в норме (≤ ${limitMm} мм). Мост принял транспорт!`,
          tone: 'ok',
        });
        setEduFeedback(ctx.feedbackEl, {
          type: 'ok',
          summary: `Мост выдержал испытание нагрузкой (+${pts} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`,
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
          message: `Прогиб ${defl} мм превысил норму (${limitMm} мм). Усильте центр фермами и повторите тест!`,
          tone: 'warn',
        });
        setEduFeedback(ctx.feedbackEl, {
          type: 'warn',
          summary: `Прогиб ${defl} мм > ${limitMm} мм: испытание не пройдено.`,
          why: 'Жёсткости центрального пролёта не хватило под тяжестью колонны. Добавьте стальную ферму усиления и запустите повторное испытание.',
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
        <span>Усиление центра (фермы)</span>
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
        testState === 'running' ? 'ИДЁТ ИСПЫТАНИЕ...' : 'ЗАПУСТИТЬ ИСПЫТАНИЕ МОСТА',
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
        'Испытание моста под нагрузкой',
        'Настройте усиление пролёта, включите датчики прогиба и запустите испытательную колонну самосвалов.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => `Включите датчики и доведите усиление центра до ${ctx.difficulty === 'expert' ? '3' : '2'} ферм, чтобы прогиб не превысил ${limitMm} мм.`);
      ctx.setSiteStatus({
        stageTitle: 'Приёмочное испытание • Подготовка',
        message: 'Два тяжёлых самосвала готовы к испытательному прогону по мосту.',
        nextHint: 'Включите датчики и проверьте запас прочности пролёта.',
        tone: 'info',
      });
      ctx.showMentor('Перед открытием моста для жителей его обязательно испытывают гружёными самосвалами!');
      render();
    },
    forceComplete: () => {
      if (animTimer) window.clearTimeout(animTimer);
      ctx.world.setBridgeTaskMode('complete', { style: 'arch', stage: 4, trusses: [1, 2, 1] });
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
