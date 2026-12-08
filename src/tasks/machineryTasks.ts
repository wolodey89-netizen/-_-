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
// ЗАДАНИЕ 1: «Выбор подходящей машины для операции» (Drag-and-drop -> 3D)
// ============================================================================
function machineryTask1(ctx: TaskContext): TaskController {
  const isBeg = ctx.difficulty === 'beginner';
  const isExp = ctx.difficulty === 'expert';

  const allMachines: (DndItemDef & { machineKey: 'excavator' | 'roller' | 'paver' | 'truck'; why: string })[] = [
    {
      id: 'm_excavator',
      machineKey: 'excavator',
      label: isExp ? 'Гусеничный экскаватор 25 т' : 'Гусеничный экскаватор',
      icon: '🚜',
      sub: isExp ? 'Ковш 1.5 м³, усилие 165 кН' : 'Ковш 1.2 м³, выемка грунта',
      color: '#f59e0b',
      why: 'Экскаватор разрабатывает котлован под устои и выемку грунта с высокой точностью профиля.',
    },
    {
      id: 'm_truck',
      machineKey: 'truck',
      label: isExp ? 'Самосвал 8×4 (25 т)' : 'Карьерный самосвал',
      icon: '🚛',
      sub: isExp ? 'Плечо возки 14 км с карьера' : 'Доставка и выгрузка щебня',
      color: '#ea580c',
      why: 'Самосвал обеспечивает бесперебойный подвоз щебня, песка и отвоз лишнего грунта.',
    },
    {
      id: 'm_paver',
      machineKey: 'paver',
      label: isExp ? 'Укладчик с подогревом плиты' : 'Асфальтоукладчик',
      icon: '🛣️',
      sub: isExp ? 'Ширина 7.5 м, смесь ЩМА-20' : 'Распределение смеси ЩМА',
      color: '#38bdf8',
      why: 'Асфальтоукладчик укладывает горячую смесь равномерной толщиной по нивелировочным датчикам.',
    },
    {
      id: 'm_roller',
      machineKey: 'roller',
      label: isExp ? 'Тандемный виброкаток 12 т' : 'Вибрационный каток',
      icon: '🛞',
      sub: isExp ? 'Двухвальцовый, К ≥ 0.99' : 'Уплотнение до К=0.98',
      color: '#10b981',
      why: 'Гладковальцовый виброкаток уплотняет слои дорожной одежды до проектной плотности.',
    },
  ];

  const machines = isBeg ? [allMachines[0], allMachines[2], allMachines[3]] : allMachines;
  const totalCount = machines.length;

  const slots = isBeg
    ? [
        { slotId: 'op_1', acceptItemId: 'm_excavator', label: 'Этап 1: Разработка котлована под опору' },
        { slotId: 'op_3', acceptItemId: 'm_paver', label: 'Этап 2: Укладка горячего асфальтобетона' },
        { slotId: 'op_4', acceptItemId: 'm_roller', label: 'Этап 3: Финишное уплотнение покрытия' },
      ]
    : isExp
      ? [
          { slotId: 'op_1', acceptItemId: 'm_excavator', label: 'Выемка 180 м³/смену в плотном суглинке' },
          { slotId: 'op_2', acceptItemId: 'm_truck', label: 'Транспортное плечо 14 км (подвоз ЩПС)' },
          { slotId: 'op_3', acceptItemId: 'm_paver', label: 'Распределение ЩМА-20 полосой 7.5 м при 150 °C' },
          { slotId: 'op_4', acceptItemId: 'm_roller', label: 'Доведение плотности верхнего слоя до К=0.99' },
        ]
      : [
          { slotId: 'op_1', acceptItemId: 'm_excavator', label: 'Операция 1: Разработка котлована под опору' },
          { slotId: 'op_2', acceptItemId: 'm_truck', label: 'Операция 2: Подвоз щебня и вывоз грунта' },
          { slotId: 'op_3', acceptItemId: 'm_paver', label: 'Операция 3: Укладка горячего асфальтобетона' },
          { slotId: 'op_4', acceptItemId: 'm_roller', label: 'Операция 4: Финишное уплотнение покрытия' },
        ];

  const placedIds = new Set<string>();
  const scrambled = isBeg ? [machines[1], machines[0], machines[2]] : [machines[2], machines[0], machines[3], machines[1]];
  let selectedItemId: string | null = null;
  let cleanupDnd: (() => void) | null = null;

  const handleDrop = (itemId: string, slotId: string) => {
    const slot = slots.find((s) => s.slotId === slotId);
    const mach = machines.find((m) => m.id === itemId);
    if (!slot || !mach) return;

    if (slot.acceptItemId !== itemId) {
      ctx.audio.play('warning');
      ctx.applyDelta({ schedule: scaledMetricPenalty(ctx, -3) }, -scaledPenalty(ctx, 5));
      setEduFeedback(ctx.feedbackEl, {
        type: 'warn',
        summary: `Машина «${mach.label}» не предназначена для операции «${slot.label}».`,
        why: 'Каждая дорожно-строительная машина имеет специализированный рабочий орган и технологическое окно.',
        practice: 'Механик парка формирует комплект техники строго по технологической карте участка.',
      });
      selectedItemId = null;
      render();
      return;
    }

    placedIds.add(itemId);
    selectedItemId = null;
    const allDone = placedIds.size === totalCount;
    ctx.world.setMachineryState({
      visible: true,
      activeMachine: mach.machineKey,
      toolActive: true,
    });
    ctx.world.spawnBurst(18, 1.0, 0, 0xfbbf24);
    ctx.audio.play(allDone ? 'success' : 'place');
    const bonus = allDone && !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
    const basePts = isBeg ? 33 : 25;
    ctx.applyDelta({ schedule: 4, quality: 3 }, basePts + bonus);
    setEduFeedback(ctx.feedbackEl, {
      type: 'ok',
      summary: allDone
        ? `Вся техника распределена по операциям (+${basePts + bonus} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`
        : `Назначена машина: «${mach.label}» (+${basePts} очков).`,
      why: mach.why,
      practice: 'Правильный подбор машин исключает простои звена и повышает выработку смены.',
    });
    render();
  };

  const render = () => preserveTaskScroll(() => {
    if (cleanupDnd) {
      cleanupDnd();
      cleanupDnd = null;
    }
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';

    cleanupDnd = renderDragDropBoard({
      parent: ctx.container,
      items: scrambled,
      slots: slots.map((s) => ({
        slotId: s.slotId,
        acceptItemId: s.acceptItemId,
        label: s.label,
        placedItem: placedIds.has(s.acceptItemId) ? machines.find((m) => m.id === s.acceptItemId) ?? null : null,
      })),
      placedIds,
      selectedItemId,
      onSelectItem: (id) => {
        ctx.audio.play('click');
        selectedItemId = id;
        render();
      },
      onDropAttempt: handleDrop,
      verticalSlots: true,
      slotsLabel: isExp ? 'Производственные задачи магистрали I категории:' : 'Технологические операции смены:',
    });

    if (placedIds.size === totalCount) {
      addActionButton(ctx.actionsEl, 'ДАЛЕЕ: ПРЕДПУСКОВАЯ ПОДГОТОВКА →', 'btn-primary', () => {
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
      ctx.world.setMachineryState({ visible: true, activeMachine: 'roller' });
      ctx.world.focusCamera('machinery_yard');
      ctx.setHeader(
        'ЗАДАНИЕ 1 ИЗ 5 • ПОДБОР ТЕХНИКИ',
        isBeg
          ? 'Подбери 3 базовые машины под операции'
          : isExp
            ? 'Комплектация отряда под нормы I кат.'
            : 'Подбери машину под каждую операцию',
        isBeg
          ? 'Назначьте экскаватор, асфальтоукладчик и виброкаток на 3 основные операции.'
          : isExp
            ? 'По техническим параметрам сменного задания укомплектуйте 4 машины дорожного отряда.'
            : 'Назначьте экскаватор, самосвал, асфальтоукладчик и виброкаток на соответствующие работы в 3D-парке.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() =>
        isBeg
          ? 'Котлован → Экскаватор; укладка смеси → Асфальтоукладчик; уплотнение → Виброкаток.'
          : 'Выемка/котлован → Экскаватор; плечо 14 км → Самосвал; распределение ЩМА → Укладчик; уплотнение до К=0.99 → Виброкаток.'
      );
      ctx.setSiteStatus({
        stageTitle: 'Парк ДСМ • Расстановка по объектам',
        message: 'Техника на базе ждёт наряд-задания на смену.',
        tone: 'info',
      });
      ctx.showMentor('Подберите оптимальную машину для каждого этапа — она сразу выйдет на рабочую позицию!');
      render();
    },
    forceComplete: () => {
      machines.forEach((m) => placedIds.add(m.id));
      ctx.world.setMachineryState({ visible: true, activeMachine: 'roller', toolActive: true });
      ctx.applyDelta({ schedule: 16, quality: 12 }, 100);
      ctx.onTaskComplete();
    },
    cleanup: () => {
      if (cleanupDnd) cleanupDnd();
    },
  };
}

// ============================================================================
// ЗАДАНИЕ 2: «Предпусковая подготовка техники (ЕТО)»
// ============================================================================
function machineryTask2(ctx: TaskContext): TaskController {
  const isBeg = ctx.difficulty === 'beginner';
  const isExp = ctx.difficulty === 'expert';

  const oilTarget = isBeg ? 80 : isExp ? 92 : 85;
  const barMin = isBeg ? 2.0 : isExp ? 2.3 : 2.2;
  const barMax = isBeg ? 2.8 : isExp ? 2.5 : 2.6;

  interface SubCheck {
    id: string;
    label: string;
    desc: string;
    checked: boolean;
  }
  const allChecks: SubCheck[] = isExp
    ? [
        { id: 'oil', label: 'Гидросистема и фильтр тонкой очистки', desc: 'Проверка чистоты масла и уровня ≥ 92%', checked: false },
        { id: 'tires', label: 'Калибровка вибровозбудителя и скребков', desc: 'Проверка 2.3–2.5 атм и очистка вальца', checked: false },
        { id: 'pins', label: 'Рукава высокого давления и термодатчик', desc: 'Отсутствие микротрещин РВД и подтёков', checked: false },
        { id: 'brakes', label: 'Аварийный тормоз, рабочие фары и маяк', desc: 'Полный допуск к ночной смене на трассе', checked: false },
      ]
    : [
        { id: 'oil', label: 'Уровень гидравлического и моторного масла', desc: `Щуп и смотровое окно в норме (≥ ${oilTarget}%)`, checked: false },
        { id: 'tires', label: 'Давление в шинах и состояние вальца', desc: `Очистка скребков и проверка ${barMin}–${barMax} атм`, checked: false },
        { id: 'pins', label: 'Шплинты и пальцы навесного оборудования', desc: 'Отсутствие люфта и подтёков РВД', checked: false },
        { id: 'brakes', label: 'Стояночный тормоз и проблесковый маяк', desc: 'Тест аварийного останова и сигнала', checked: false },
      ];

  const checks: SubCheck[] = isBeg ? allChecks.slice(0, 3) : allChecks;

  let oilLevel = isExp ? 54 : 62;
  let tireBar = isExp ? 1.5 : 1.6;
  let done = false;

  const sync3D = () => {
    ctx.world.setMachineryState({
      visible: true,
      activeMachine: 'roller',
      checkStates: [0, 1, 2, 3].map((i) => checks[i]?.checked ?? true),
      driveX: 0.45,
      driveZ: 0,
    });
  };

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';

    appendModelNote(
      ctx.container,
      `выполните все ${checks.length} пункта ${isExp ? 'расширенного ТО-1' : 'ежедневного техосмотра (ЕТО)'} и доведите масло (≥${oilTarget}%) и давление (${barMin.toFixed(1)}–${barMax.toFixed(1)} атм) до нормы.`
    );

    const list = document.createElement('div');
    list.className = 'choice-list';
    checks.forEach((c) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.disabled = done;
      btn.className = `choice-card ${c.checked ? 'done' : ''}`;
      btn.innerHTML = `
        <div class="choice-head">
          <span>🔧 ${c.label}</span>
          <span class="tag-pill ${c.checked ? 'green' : 'amber'}">${c.checked ? '✓ ПРОВЕРЕНО' : 'ОСМОТРЕТЬ'}</span>
        </div>
        <div class="choice-meta"><span>${c.desc}</span></div>
      `;
      btn.addEventListener('click', () => {
        if (done) return;
        c.checked = !c.checked;
        ctx.audio.play('place');
        sync3D();
        render();
      });
      list.appendChild(btn);
    });
    ctx.container.appendChild(list);

    const gauges = document.createElement('div');
    gauges.className = 'lab-bench';
    const oilOk = oilLevel >= oilTarget;
    const barOk = tireBar >= barMin && tireBar <= barMax;
    gauges.innerHTML = `
      <div class="slider-row">
        <div class="slider-top">
          <span>Уровень гидромасла:</span>
          <span class="slider-val-label" style="color:${oilOk ? '#34d399' : '#fbbf24'}">${oilLevel}% (норма ≥ ${oilTarget}%)</span>
        </div>
        <input id="m-oil-sl" type="range" min="50" max="100" step="1" value="${oilLevel}" ${done ? 'disabled' : ''} />
      </div>
      <div class="slider-row">
        <div class="slider-top">
          <span>Давление в шинах / гидролинии:</span>
          <span class="slider-val-label" style="color:${barOk ? '#34d399' : '#fbbf24'}">${tireBar.toFixed(1)} атм (${barMin.toFixed(1)}–${barMax.toFixed(1)})</span>
        </div>
        <input id="m-bar-sl" type="range" min="1.4" max="3.0" step="0.1" value="${tireBar}" ${done ? 'disabled' : ''} />
      </div>
    `;
    ctx.container.appendChild(gauges);

    const oilSl = gauges.querySelector<HTMLInputElement>('#m-oil-sl')!;
    const barSl = gauges.querySelector<HTMLInputElement>('#m-bar-sl')!;
    oilSl.addEventListener('input', () => {
      oilLevel = Number(oilSl.value);
      const lbl = oilSl.previousElementSibling!.querySelector('.slider-val-label') as HTMLElement;
      const ok = oilLevel >= oilTarget;
      lbl.textContent = `${oilLevel}% (норма ≥ ${oilTarget}%)`;
      lbl.style.color = ok ? '#34d399' : '#fbbf24';
    });
    barSl.addEventListener('input', () => {
      tireBar = Number(barSl.value);
      const lbl = barSl.previousElementSibling!.querySelector('.slider-val-label') as HTMLElement;
      const ok = tireBar >= barMin && tireBar <= barMax;
      lbl.textContent = `${tireBar.toFixed(1)} атм (${barMin.toFixed(1)}–${barMax.toFixed(1)})`;
      lbl.style.color = ok ? '#34d399' : '#fbbf24';
    });

    if (!done) {
      addActionButton(ctx.actionsEl, 'ДОПУСТИТЬ МАШИНУ К РАБОТЕ', 'btn-primary', () => {
        const allChecked = checks.every((c) => c.checked);
        const oilNowOk = oilLevel >= oilTarget;
        const barNowOk = tireBar >= barMin && tireBar <= barMax;
        if (allChecked && oilNowOk && barNowOk) {
          done = true;
          ctx.world.spawnBurst(17.5, 1.0, 0, 0x10b981);
          ctx.audio.play('success');
          const bonus = !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
          ctx.applyDelta({ reliability: 10, quality: 8 }, 100 + bonus);
          ctx.setSiteStatus({
            stageTitle: `${isExp ? 'ТО-1' : 'ЕТО'} пройдено • Техника допущена!`,
            message: 'Уровень жидкостей и давление в норме, тормозная система исправна.',
            tone: 'ok',
          });
          setEduFeedback(ctx.feedbackEl, {
            type: 'ok',
            summary: `Предпусковая подготовка завершена (+${100 + bonus} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`,
            why: 'Заправка гидравлики и проверка давления до запуска предотвращают поломку насоса на линии.',
            practice: 'Ежедневное техническое обслуживание (ЕТО) фиксируется механиком в путевом листе перед выездом.',
          });
          render();
        } else {
          ctx.audio.play('warning');
          ctx.applyDelta({ reliability: scaledMetricPenalty(ctx, -3) }, -scaledPenalty(ctx, 10));
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: `Выезд запрещён: проверьте все ${checks.length} узла, масло (≥${oilTarget}%) и давление (${barMin.toFixed(1)}–${barMax.toFixed(1)} атм).`,
            why: 'Запуск машины с сухим гидробаком или спущенной шиной ведёт к аварийному выходу из строя.',
            practice: 'Допуск выписывается только при 100% готовности всех систем безопасности.',
          });
        }
      });
    } else {
      addActionButton(ctx.actionsEl, 'ДАЛЕЕ: УПРАВЛЕНИЕ МАШИНОЙ →', 'btn-primary', () => {
        ctx.audio.play('click');
        ctx.onTaskComplete();
      });
    }
  };

  return {
    mount: () => {
      ctx.world.focusCamera('machinery_work');
      sync3D();
      ctx.setHeader(
        'ЗАДАНИЕ 2 ИЗ 5 • ПОДГОТОВКА ТЕХНИКИ',
        isBeg
          ? 'Базовый осмотр катка (3 пункта)'
          : isExp
            ? 'Расширенное ТО-1 перед ночной сменой'
            : 'Выполни предпусковую подготовку (ЕТО)',
        `Осмотрите ${checks.length} узла машины и настройте давление (${barMin.toFixed(1)}–${barMax.toFixed(1)} атм) и масло (≥${oilTarget}%) перед запуском.`
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => `Отметьте все ${checks.length} пункта осмотра, поднимите масло до ≥${oilTarget}% и поставьте давление 2.4 атм.`);
      ctx.showMentor('Золотое правило механика: 10 минут осмотра до смены экономят дни ремонта!');
      render();
    },
    forceComplete: () => {
      checks.forEach((c) => (c.checked = true));
      oilLevel = 95;
      tireBar = 2.4;
      done = true;
      sync3D();
      ctx.applyDelta({ reliability: 10, quality: 8 }, 100);
      ctx.onTaskComplete();
    },
  };
}

// ============================================================================
// ЗАДАНИЕ 3: «Управление виртуальной машиной» (Интерактивный пульт + 3D ход)
// ============================================================================
function machineryTask3(ctx: TaskContext): TaskController {
  const isBeg = ctx.difficulty === 'beginner';
  const isExp = ctx.difficulty === 'expert';

  const targetX = isBeg ? 0.85 : isExp ? 0.96 : 0.9;
  const maxOffset = isBeg ? 0.65 : isExp ? 0.25 : 0.45;
  const rpmMin = isBeg ? 1600 : isExp ? 1950 : 1800;
  const rpmMax = isBeg ? 2400 : isExp ? 2150 : 2200;

  let driveX = 0.08;
  let laneZ = isExp ? 0.75 : 0; // Expert starts off-axis — player must steer back!
  let rpm = 1400;
  let vibroOn = false;
  let done = false;

  const sync3D = () => {
    ctx.world.setMachineryState({
      visible: true,
      activeMachine: 'roller',
      driveX,
      driveZ: laneZ,
      toolActive: vibroOn,
    });
  };

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';
    const rpmOk = rpm >= rpmMin && rpm <= rpmMax;
    const alignOk = Math.abs(laneZ) <= maxOffset;
    const progressPct = Math.round(driveX * 100);
    const targetPct = Math.round(targetX * 100);

    appendModelNote(
      ctx.container,
      isExp
        ? `узкая кромка мостового полотна! Выровняйте каток на ось (≤ ${(maxOffset * 1.5).toFixed(2)} м), держите ${rpmMin}–${rpmMax} об/мин и пройдите ≥ ${targetPct}%.`
        : `проведите виброкаток по полосе до ≥ ${targetPct}%, удерживая ось траектории и рабочие обороты ${rpmMin}–${rpmMax} об/мин.`
    );

    const deck = document.createElement('div');
    deck.className = 'machinery-deck';
    deck.innerHTML = `
      <div class="lab-readout">
        <div class="choice-meta">
          <span class="tag-pill ${progressPct >= targetPct ? 'green' : 'amber'}">Путь: ${progressPct}% (≥ ${targetPct}%)</span>
          <span class="tag-pill ${alignOk ? 'green' : 'red'}">Отклонение от оси: ${(laneZ * 1.5).toFixed(2)} м</span>
          <span class="tag-pill ${rpmOk ? 'green' : 'amber'}">${rpm} об/мин</span>
        </div>
        <div class="gauge-bar"><div class="gauge-fill" style="width:${progressPct}%;background:${progressPct >= targetPct ? '#10b981' : '#f59e0b'}"></div></div>
      </div>

      <div class="slider-row">
        <div class="slider-top"><span>Позиция на полосе (ручной ход):</span><span class="slider-val-label">${progressPct}%</span></div>
        <input id="vm-drive-x" type="range" min="0" max="100" step="2" value="${progressPct}" ${done ? 'disabled' : ''} />
      </div>

      <div class="mini-btn-row">
        <button type="button" class="btn-chip" id="vm-left" ${done ? 'disabled' : ''}>◀ Левее</button>
        <button type="button" class="btn-chip" id="vm-fwd" ${done ? 'disabled' : ''}>▲ Ход вперёд +15%</button>
        <button type="button" class="btn-chip" id="vm-right" ${done ? 'disabled' : ''}>Правее ▶</button>
        <button type="button" class="btn-chip ${vibroOn ? 'active' : ''}" id="vm-vib" ${done ? 'disabled' : ''}>${vibroOn ? '📳 Вибровалец ВКЛ' : '📳 Вкл. вибровалец'}</button>
      </div>

      <div class="slider-row">
        <div class="slider-top"><span>Обороты двигателя (норма ${rpmMin}–${rpmMax}):</span><span class="slider-val-label">${rpm} об/мин</span></div>
        <input id="vm-rpm" type="range" min="1000" max="2800" step="50" value="${rpm}" ${done ? 'disabled' : ''} />
      </div>
    `;
    ctx.container.appendChild(deck);

    const xSl = deck.querySelector<HTMLInputElement>('#vm-drive-x')!;
    const rpmSl = deck.querySelector<HTMLInputElement>('#vm-rpm')!;
    xSl.addEventListener('input', () => {
      driveX = Number(xSl.value) / 100;
      sync3D();
      render();
    });
    rpmSl.addEventListener('input', () => {
      rpm = Number(rpmSl.value);
      sync3D();
      render();
    });
    deck.querySelector('#vm-left')?.addEventListener('click', () => {
      ctx.audio.play('click');
      laneZ = Math.max(-1, Number((laneZ - 0.25).toFixed(2)));
      sync3D();
      render();
    });
    deck.querySelector('#vm-right')?.addEventListener('click', () => {
      ctx.audio.play('click');
      laneZ = Math.min(1, Number((laneZ + 0.25).toFixed(2)));
      sync3D();
      render();
    });
    deck.querySelector('#vm-fwd')?.addEventListener('click', () => {
      ctx.audio.play('place');
      driveX = Math.min(1, Number((driveX + 0.15).toFixed(2)));
      sync3D();
      render();
    });
    deck.querySelector('#vm-vib')?.addEventListener('click', () => {
      ctx.audio.play('click');
      vibroOn = !vibroOn;
      sync3D();
      render();
    });

    if (!done) {
      addActionButton(ctx.actionsEl, 'ЗАФИКСИРОВАТЬ ПРОХОД ПО ПОЛОСЕ', 'btn-primary', () => {
        if (driveX >= targetX && alignOk && rpmOk && vibroOn) {
          done = true;
          ctx.world.spawnBurst(23, 1.0, 0, 0x10b981);
          ctx.audio.play('success');
          const bonus = !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
          ctx.applyDelta({ schedule: 10, quality: 8 }, 100 + bonus);
          ctx.setSiteStatus({
            stageTitle: 'Управление машиной освоено!',
            message: 'Каток ровно прошёл весь участок при оптимальных оборотах и активной вибрации.',
            tone: 'ok',
          });
          setEduFeedback(ctx.feedbackEl, {
            type: 'ok',
            summary: `Участок пройден точно по оси (+${100 + bonus} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`,
            why: `Стабильные обороты ${rpmMin}–${rpmMax} об/мин поддерживают номинальную частоту гидропривода вальца.`,
            practice: 'Плавный ход без рывков исключает образование волн на горячем покрытии.',
          });
          render();
        } else {
          ctx.audio.play('warning');
          ctx.applyDelta({ quality: scaledMetricPenalty(ctx, -3) }, -scaledPenalty(ctx, 10));
          const errs: string[] = [];
          if (driveX < targetX) errs.push(`доведите машину до конца полосы (≥ ${targetPct}%)`);
          if (!alignOk) errs.push('верните машину на ось полосы');
          if (!rpmOk) errs.push(`установите обороты ${rpmMin}–${rpmMax} об/мин`);
          if (!vibroOn) errs.push('включите вибровалец');
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: `Скорректируйте управление: ${errs.join(', ')}.`,
            why: 'Работа вне номинальных оборотов или со смещением от оси оставляет непрокатанные зоны.',
            practice: 'Машинист контролирует курс по маркеру на кромке полотна и тахометр на приборной панели.',
          });
        }
      });
    } else {
      addActionButton(ctx.actionsEl, 'ДАЛЕЕ: СТРОИТЕЛЬНАЯ ОПЕРАЦИЯ →', 'btn-primary', () => {
        ctx.audio.play('click');
        ctx.onTaskComplete();
      });
    }
  };

  return {
    mount: () => {
      ctx.world.focusCamera('machinery_work');
      sync3D();
      ctx.setHeader(
        'ЗАДАНИЕ 3 ИЗ 5 • УПРАВЛЕНИЕ ТЕХНИКОЙ',
        isExp ? 'Точный проход по узкой кромке моста' : 'Управляй виртуальной машиной на участке',
        isExp
          ? 'Каток смещён к обочине! Выведите его точно на ось, задайте 1950–2150 об/мин, включите вибрацию и пройдите полосу.'
          : 'Управляйте курсом, движением, оборотами двигателя и вибровальцом катка на 3D-площадке.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => `Нажмите «Левее» до выравнивания оси, включите вибровалец, поставьте ~${Math.round((rpmMin + rpmMax) / 2)} об/мин и доведите ход до 100%.`);
      ctx.showMentor('Движение катка синхронизировано с 3D-машиной на дороге — следите за осью и оборотами!');
      render();
    },
    forceComplete: () => {
      driveX = 1;
      laneZ = 0;
      rpm = Math.round((rpmMin + rpmMax) / 2);
      vibroOn = true;
      done = true;
      sync3D();
      ctx.applyDelta({ schedule: 10, quality: 8 }, 100);
      ctx.onTaskComplete();
    },
  };
}

// ============================================================================
// ЗАДАНИЕ 4: «Выполнение строительной операции» (Проходы уплотнения по технологии)
// ============================================================================
function machineryTask4(ctx: TaskContext): TaskController {
  const isBeg = ctx.difficulty === 'beginner';
  const isExp = ctx.difficulty === 'expert';

  const passes = isBeg
    ? [
        {
          step: 1,
          title: 'Проход 1: Прикатка (без вибрации, малая скорость)',
          expectedSpeed: 'slow',
          expectedVib: false,
          done: false,
          why: 'Первый проход выполняют без вибрации на малой скорости, чтобы не сдвинуть горячий асфальт.',
        },
        {
          step: 2,
          title: 'Проход 2: Основное уплотнение (вибрация ВКЛ, средняя скорость)',
          expectedSpeed: 'mid',
          expectedVib: true,
          done: false,
          why: 'Вибрационный режим создаёт максимальное уплотнение минерального скелета смеси.',
        },
      ]
    : isExp
      ? [
          {
            step: 1,
            title: 'Этап 1: Предварительная прикатка горячей смеси ЩМА-20',
            expectedSpeed: 'slow',
            expectedVib: false,
            done: false,
            why: 'Свежую ЩМА-20 прикатывают статически на малой скорости (2 км/ч), чтобы не выдавить битумную мастику.',
          },
          {
            step: 2,
            title: 'Этап 2: Первичное виброуплотнение (тяжёлый режим)',
            expectedSpeed: 'slow',
            expectedVib: true,
            done: false,
            why: 'Первичное виброуплотнение ведут на малой скорости с включённой вибрацией для глубокой осадки щебня.',
          },
          {
            step: 3,
            title: 'Этап 3: Основной рабочий проход по полосе',
            expectedSpeed: 'mid',
            expectedVib: true,
            done: false,
            why: 'Основной вибропроход на средней скорости доводит коэффициент уплотнения до проектного.',
          },
          {
            step: 4,
            title: 'Этап 4: Финишное выглаживание поверхности',
            expectedSpeed: 'mid',
            expectedVib: false,
            done: false,
            why: 'Финишное статическое заглаживание убирает следы вальца и закрывает поры.',
          },
        ]
      : [
          {
            step: 1,
            title: 'Проход 1: Прикатка (без вибрации, малая скорость)',
            expectedSpeed: 'slow',
            expectedVib: false,
            done: false,
            why: 'Первый проход выполняют без вибрации на малой скорости, чтобы не сдвинуть горячий асфальт.',
          },
          {
            step: 2,
            title: 'Проход 2: Основное уплотнение (вибрация ВКЛ, средняя скорость)',
            expectedSpeed: 'mid',
            expectedVib: true,
            done: false,
            why: 'Вибрационный режим создаёт максимальное уплотнение минерального скелета смеси.',
          },
          {
            step: 3,
            title: 'Проход 3: Финишное заглаживание (без вибрации, ровный след)',
            expectedSpeed: 'mid',
            expectedVib: false,
            done: false,
            why: 'Завершающий статический проход убирает следы вальца и доводит коэффициент уплотнения до 0.99.',
          },
        ];

  const totalPasses = passes.length;
  let speedMode: 'slow' | 'mid' | 'fast' = 'slow';
  let vibMode = false;
  let currentStep = 0;

  const sync3D = () => {
    ctx.world.setMachineryState({
      visible: true,
      activeMachine: 'roller',
      passesDone: currentStep,
      driveX: currentStep / totalPasses,
      toolActive: currentStep < totalPasses,
    });
  };

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';
    const compaction = Math.min(100, Math.round(90 + (currentStep / totalPasses) * 10));
    const allDone = currentStep === totalPasses;

    appendModelNote(
      ctx.container,
      `выполните ${totalPasses} технологических прохода катка с правильной скоростью и режимом вибрации, чтобы достичь уплотнения ≥ 98%.`
    );

    const status = document.createElement('div');
    status.className = 'lab-readout';
    status.innerHTML = `
      <div class="choice-meta">
        <span class="tag-pill ${compaction >= 98 ? 'green' : 'amber'}">Плотность покрытия: ${compaction}% (ГОСТ ≥ 98%)</span>
        <span class="tag-pill">Проходов: ${currentStep} / ${totalPasses}</span>
      </div>
      <div class="gauge-bar"><div class="gauge-fill" style="width:${compaction}%;background:${compaction >= 98 ? '#10b981' : '#38bdf8'}"></div></div>
    `;
    ctx.container.appendChild(status);

    const list = document.createElement('div');
    list.className = 'choice-list';
    for (const p of passes) {
      const card = document.createElement('div');
      card.className = `choice-card ${p.done ? 'done' : p.step === currentStep + 1 ? 'selected' : ''}`;
      card.innerHTML = `
        <div class="choice-head">
          <span>${p.done ? '✓ ' : ''}${p.title}</span>
          <span class="tag-pill ${p.done ? 'green' : p.step === currentStep + 1 ? 'amber' : ''}">${p.done ? 'ВЫПОЛНЕНО' : p.step === currentStep + 1 ? 'АКТИВНО' : 'ОЖИДАНИЕ'}</span>
        </div>
      `;
      list.appendChild(card);
    }
    ctx.container.appendChild(list);

    if (!allDone) {
      const ctrl = document.createElement('div');
      ctrl.className = 'lab-bench';
      ctrl.innerHTML = `
        <div class="dnd-section-label">Настройки катка для прохода №${currentStep + 1}:</div>
        <div class="mini-btn-row">
          <button type="button" class="btn-chip ${speedMode === 'slow' ? 'active' : ''}" data-sp="slow">🐢 Малая (2 км/ч)</button>
          <button type="button" class="btn-chip ${speedMode === 'mid' ? 'active' : ''}" data-sp="mid">🚜 Средняя (4 км/ч)</button>
          <button type="button" class="btn-chip ${speedMode === 'fast' ? 'active' : ''}" data-sp="fast">⚡ Быстрая (8 км/ч)</button>
        </div>
        <div class="mini-btn-row">
          <button type="button" class="btn-chip ${!vibMode ? 'active' : ''}" data-vb="off">Статика (Вибро ВЫКЛ)</button>
          <button type="button" class="btn-chip ${vibMode ? 'active' : ''}" data-vb="on">Виброуплотнение (ВКЛ)</button>
        </div>
      `;
      ctrl.querySelectorAll<HTMLButtonElement>('[data-sp]').forEach((b) => {
        b.addEventListener('click', () => {
          ctx.audio.play('click');
          speedMode = b.dataset.sp as 'slow' | 'mid' | 'fast';
          render();
        });
      });
      ctrl.querySelectorAll<HTMLButtonElement>('[data-vb]').forEach((b) => {
        b.addEventListener('click', () => {
          ctx.audio.play('click');
          vibMode = b.dataset.vb === 'on';
          render();
        });
      });
      ctx.container.appendChild(ctrl);

      addActionButton(ctx.actionsEl, `ВЫПОЛНИТЬ ПРОХОД ${currentStep + 1} ИЗ ${totalPasses}`, 'btn-primary', () => {
        const cur = passes[currentStep];
        if (speedMode === cur.expectedSpeed && vibMode === cur.expectedVib) {
          cur.done = true;
          currentStep++;
          const doneNow = currentStep === totalPasses;
          sync3D();
          ctx.world.spawnBurst(14 + currentStep * 3, 1.0, 0, 0x10b981);
          ctx.audio.play(doneNow ? 'success' : 'place');
          const bonus = doneNow && !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
          const basePts = isBeg ? 50 : isExp ? 28 : 35;
          ctx.applyDelta({ quality: 5, schedule: 4 }, basePts + bonus);
          setEduFeedback(ctx.feedbackEl, {
            type: 'ok',
            summary: doneNow
              ? `Все ${totalPasses} прохода выполнены — плотность 100% (+${basePts + bonus} очков)!`
              : `Проход ${currentStep}/${totalPasses} выполнен успешно (+${basePts} очков).`,
            why: cur.why,
            practice: 'Соблюдение режима укатки исключает трещины и преждевременную колею.',
          });
          render();
        } else {
          ctx.audio.play('warning');
          ctx.applyDelta({ quality: scaledMetricPenalty(ctx, -3) }, -scaledPenalty(ctx, 10));
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: `Режим не подходит для этапа «${cur.title}».`,
            why: cur.why,
            practice: 'Слишком высокая скорость или вибрация при прикатке/финише портят ровность слоя.',
          });
        }
      });
    } else {
      addActionButton(ctx.actionsEl, 'ДАЛЕЕ: ДИАГНОСТИКА НЕИСПРАВНОСТИ →', 'btn-primary', () => {
        ctx.audio.play('click');
        ctx.onTaskComplete();
      });
    }
  };

  return {
    mount: () => {
      ctx.world.focusCamera('machinery_work');
      sync3D();
      ctx.setHeader(
        'ЗАДАНИЕ 4 ИЗ 5 • СТРОИТЕЛЬНАЯ ОПЕРАЦИЯ',
        isBeg ? 'Уплотнение полотна (2 базовых прохода)' : isExp ? 'Полный цикл укатки ЩМА-20 (4 прохода)' : 'Выполни технологическое уплотнение полотна',
        `Проведите ${totalPasses} последовательных прохода уплотнения, меняя скорость и режим вибрации катка.`
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() =>
        isBeg
          ? 'Проход 1: Малая + Статика; Проход 2: Средняя + Вибро ВКЛ.'
          : isExp
            ? '1: Малая + Статика; 2: Малая + Вибро ВКЛ; 3: Средняя + Вибро ВКЛ; 4: Средняя + Статика.'
            : 'Проход 1: Малая + Статика; Проход 2: Средняя + Вибро ВКЛ; Проход 3: Средняя + Статика.'
      );
      ctx.showMentor('Технология укатки делится на прикатку, основное виброуплотнение и финишное заглаживание!');
      render();
    },
    forceComplete: () => {
      passes.forEach((p) => (p.done = true));
      currentStep = totalPasses;
      sync3D();
      ctx.applyDelta({ quality: 15, schedule: 12 }, 105);
      ctx.onTaskComplete();
    },
  };
}

// ============================================================================
// ЗАДАНИЕ 5: «Диагностика неисправности и выбор способа устранения»
// ============================================================================
function machineryTask5(ctx: TaskContext): TaskController {
  const isBeg = ctx.difficulty === 'beginner';
  const isExp = ctx.difficulty === 'expert';

  interface DiagProbe {
    id: string;
    name: string;
    reading: string;
    status: 'ok' | 'bad';
    tested: boolean;
  }

  const probes: DiagProbe[] = isExp
    ? [
        { id: 'd_hyd', name: 'Давление в гидросистеме хода и вибрации', reading: '182 бар (норма 175–185 бар)', status: 'ok', tested: false },
        { id: 'd_cool', name: 'Температура охлаждающей жидкости ДВС', reading: '114 °C (КРИТИЧНО! Норма 80–92 °C) • Слабая циркуляция', status: 'bad', tested: false },
        { id: 'd_oilp', name: 'Давление масла в двигателе', reading: '2.1 бар (норма 1.8–3.0 бар)', status: 'ok', tested: false },
        { id: 'd_elec', name: 'Напряжение генератора и АКБ', reading: '27.6 В (норма 27–28.5 В)', status: 'ok', tested: false },
      ]
    : [
        { id: 'd_hyd', name: 'Давление в гидросистеме хода и вибрации', reading: '42 бар (норма 180 бар!) • Подтёк масла у муфты РВД', status: 'bad', tested: false },
        { id: 'd_cool', name: 'Температура охлаждающей жидкости ДВС', reading: '86 °C (норма 80–92 °C)', status: 'ok', tested: false },
        { id: 'd_elec', name: 'Напряжение генератора и АКБ', reading: '27.8 В (норма 27–28.5 В)', status: 'ok', tested: false },
      ];

  const allCauses = isExp
    ? [
        { id: 'c_hose', label: 'Разгерметизация рукава высокого давления (РВД)', correct: false, fix: 'Гидросистема держит штатные 182 бар — замена РВД не устранит перегрев ДВС.' },
        { id: 'c_overheat', label: 'Обрыв ремня водяного насоса и засор радиатора ДВС', correct: true, fix: 'Остановить ДВС, заменить ремень помпы, промыть соты радиатора и восстановить уровень антифриза.' },
        { id: 'c_battery', label: 'Выход из строя генератора и АКБ', correct: false, fix: 'Бортовая сеть выдаёт стабильные 27.6 В — зарядка в норме.' },
      ]
    : [
        { id: 'c_hose', label: 'Разгерметизация и срыв рукава высокого давления (РВД)', correct: true, fix: 'Заменить повреждённый РВД, долить гидравлическое масло до уровня и опрессовать линию.' },
        { id: 'c_overheat', label: 'Перегрев радиатора двигателя', correct: false, fix: 'Промывка радиатора здесь не поможет: температура ДВС в норме (86 °C).' },
        { id: 'c_battery', label: 'Разряд аккумуляторной батареи', correct: false, fix: 'Бортовая сеть выдаёт штатные 27.8 В — электрика исправна.' },
      ];

  const causes = isBeg ? allCauses.slice(0, 2) : allCauses;
  let selectedCause: string | null = null;
  let repaired = false;

  const sync3D = () => {
    ctx.world.setMachineryState({
      visible: true,
      activeMachine: 'roller',
      driveX: 0.55,
      malfunction: !repaired,
      repaired,
      toolActive: repaired,
    });
  };

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';
    const allProbed = probes.every((p) => p.tested);

    appendModelNote(
      ctx.container,
      `снимите показания ${probes.length} диагностических датчиков, определите причину аварии и выберите способ ремонта.`
    );

    const list = document.createElement('div');
    list.className = 'choice-list';
    for (const p of probes) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `choice-card ${p.tested ? (p.status === 'bad' ? 'error' : 'done') : ''}`;
      btn.innerHTML = `
        <div class="choice-head">
          <span>📟 ${p.name}</span>
          <span class="tag-pill ${!p.tested ? 'amber' : p.status === 'bad' ? 'red' : 'green'}">${!p.tested ? 'ДИАГНОСТИКА' : p.status === 'bad' ? 'ОТКЛОНЕНИЕ ⚠' : 'НОРМА ✓'}</span>
        </div>
        <div class="choice-meta"><span>${p.tested ? p.reading : 'Нажмите для замера параметра сканером'}</span></div>
      `;
      btn.addEventListener('click', () => {
        if (p.tested) return;
        p.tested = true;
        ctx.audio.play(p.status === 'bad' ? 'warning' : 'place');
        render();
      });
      list.appendChild(btn);
    }
    ctx.container.appendChild(list);

    if (allProbed) {
      const diagHead = document.createElement('div');
      diagHead.className = 'dnd-section-label';
      diagHead.textContent = 'Выберите диагноз и способ устранения:';
      ctx.container.appendChild(diagHead);

      const cList = document.createElement('div');
      cList.className = 'choice-list';
      for (const c of causes) {
        const b = document.createElement('button');
        b.type = 'button';
        b.disabled = repaired;
        b.className = `choice-card ${selectedCause === c.id ? (repaired && c.correct ? 'done' : 'selected') : ''}`;
        b.innerHTML = `
          <div class="choice-head"><span>🛠️ ${c.label}</span></div>
          <div class="choice-meta"><span>${c.fix}</span></div>
        `;
        b.addEventListener('click', () => {
          if (repaired) return;
          ctx.audio.play('click');
          selectedCause = c.id;
          render();
        });
        cList.appendChild(b);
      }
      ctx.container.appendChild(cList);
    }

    if (!repaired && allProbed) {
      addActionButton(ctx.actionsEl, 'ВЫПОЛНИТЬ РЕМОНТ И ЗАПУСТИТЬ МАШИНУ', 'btn-primary', () => {
        const picked = causes.find((x) => x.id === selectedCause);
        if (!picked) {
          ctx.audio.play('warning');
          return;
        }
        if (picked.correct) {
          repaired = true;
          sync3D();
          ctx.world.spawnBurst(18, 1.2, 0, 0x10b981);
          ctx.audio.play('success');
          const bonus = !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
          ctx.applyDelta({ reliability: 14, schedule: 10 }, 110 + bonus);
          ctx.setSiteStatus({
            stageTitle: 'Неисправность устранена!',
            message: isExp
              ? 'Охлаждение ДВС восстановлено (86 °C). Машина вернулась в работу!'
              : 'Давление в гидросистеме восстановлено до 180 бар. Машина вернулась в работу.',
            tone: 'ok',
          });
          setEduFeedback(ctx.feedbackEl, {
            type: 'ok',
            summary: `Причина найдена и устранена (+${110 + bonus} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`,
            why: picked.fix,
            practice: 'Быстрая диагностика по давлению, температуре и электрике минимизирует простой всего дорожного отряда.',
          });
          ctx.showMentor('Отличная работа механика! Машина снова на линии, график строительства спасён.');
          render();
        } else {
          ctx.audio.play('warning');
          ctx.applyDelta({ budget: scaledMetricPenalty(ctx, -4) }, -scaledPenalty(ctx, 10));
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: 'Неверный диагноз: проблема не в этом узле.',
            why: picked.fix,
            practice: 'Сопоставляйте показания всех датчиков перед заменой деталей.',
          });
        }
      });
    } else if (repaired) {
      addActionButton(ctx.actionsEl, 'ЗАВЕРШИТЬ СМЕНУ МЕХАНИКА →', 'btn-primary', () => {
        ctx.audio.play('click');
        ctx.onTaskComplete();
      });
    }
  };

  return {
    mount: () => {
      ctx.world.focusCamera('machinery_yard');
      sync3D();
      ctx.setHeader(
        'ЗАДАНИЕ 5 ИЗ 5 • ДИАГНОСТИКА И РЕМОНТ',
        isExp ? 'Срочная диагностика перегрева ДВС' : 'Найди причину неисправности и устрани её',
        'На 3D-площадке сработал аварийный маяк техники! Проведите диагностику систем, определите поломку и выберите ремонт.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() =>
        isExp
          ? 'Температура ОЖ достигла критических 114 °C — причина в обрыве ремня помпы и засоре радиатора.'
          : 'Датчик гидравлики показывает 42 бар вместо 180 бар — причина в разгерметизации и замене РВД.'
      );
      ctx.showMentor('Аварийная остановка катка! Проверьте датчики и точно установите причину сбоя.');
      render();
    },
    forceComplete: () => {
      probes.forEach((p) => (p.tested = true));
      selectedCause = causes.find((c) => c.correct)!.id;
      repaired = true;
      sync3D();
      ctx.applyDelta({ reliability: 14, schedule: 10 }, 110);
      ctx.onTaskComplete();
    },
  };
}

export const MACHINERY_TASKS = [machineryTask1, machineryTask2, machineryTask3, machineryTask4, machineryTask5];
