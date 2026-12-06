import {
  addActionButton,
  appendModelNote,
  clearFeedback,
  scaledMetricPenalty,
  scaledPenalty,
  setEduFeedback,
  type TaskContext,
  type TaskController,
} from './common';

// ============================================================================
// ЗАДАНИЕ 1: «Оценка рисков строительного проекта» (Матрица рисков + 3D-зоны)
// ============================================================================
function insuranceTask1(ctx: TaskContext): TaskController {
  interface RiskZone {
    id: string;
    idx: number;
    name: string;
    pos: [number, number, number];
    desc: string;
    expectedLevel: 'critical' | 'high' | 'medium';
    pickedLevel: 'critical' | 'high' | 'medium' | null;
    why: string;
  }

  const zones: RiskZone[] = [
    {
      id: 'rz_flood',
      idx: 0,
      name: 'Зона 1: Мостовые опоры в русле реки',
      pos: [0, 2.0, 0],
      desc: 'Весенний паводок и ледоход (вероятность 45%, ущерб > 8 млн ₽)',
      expectedLevel: 'critical',
      pickedLevel: null,
      why: 'Высокая вероятность паводка и катастрофический ущерб делают зону критическим риском.',
    },
    {
      id: 'rz_crane',
      idx: 1,
      name: 'Зона 2: Площадка башенного крана',
      pos: [-7.5, 3.0, -7.2],
      desc: 'Подъём пролётных балок, порывы ветра (вероятность 30%, ущерб ~ 5 млн ₽)',
      expectedLevel: 'high',
      pickedLevel: null,
      why: 'Повреждение тяжёлой техники и груза относится к высокому риску монтажных работ.',
    },
    {
      id: 'rz_traffic',
      idx: 2,
      name: 'Зона 3: Смежная автодорога с потоком машин',
      pos: [16.5, 1.0, 0],
      desc: 'Риск причинения вреда третьим лицам и автотранспорту (вероятность 25%, ущерб ~ 3 млн ₽)',
      expectedLevel: 'high',
      pickedLevel: null,
      why: 'Вред третьим лицам требует обязательной оценки гражданской ответственности.',
    },
    {
      id: 'rz_yard',
      idx: 3,
      name: 'Зона 4: Охраняемый склад материалов',
      pos: [-17.2, 1.2, 9.6],
      desc: 'Локальное подмокание/мелкая порча упаковки (вероятность 15%, ущерб ~ 400 тыс. ₽)',
      expectedLevel: 'medium',
      pickedLevel: null,
      why: 'При наличии охраны и навесов ущерб по складу оценивается как умеренный (средний).',
    },
  ];

  let activeIdx = 0;
  let done = false;

  const sync3D = () => {
    const assessedCount = zones.filter((z) => z.pickedLevel === z.expectedLevel).length;
    ctx.world.setInsuranceState({
      visible: true,
      zoneStates: zones.map((z) => (z.pickedLevel === z.expectedLevel ? 'assessed' : 'risk')),
      coveragePct: 15 + assessedCount * 12,
      status: assessedCount === 4 ? 'protected' : 'uninsured',
      headline: `Оценка рисков: ${assessedCount}/4`,
      subline: assessedCount === 4 ? 'Карта рисков сформирована' : 'Калибровка матрицы рисков',
    });
    ctx.world.setHotspots(
      zones.map((z) => ({
        id: z.id,
        label: z.name,
        position: z.pos,
        color: z.pickedLevel === z.expectedLevel ? 0x10b981 : 0xf43f5e,
        resolved: z.pickedLevel === z.expectedLevel,
      })),
      (id) => {
        const f = zones.find((x) => x.id === id);
        if (f) {
          ctx.audio.play('click');
          activeIdx = f.idx;
          render();
        }
      }
    );
  };

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';

    appendModelNote(
      ctx.container,
      'изучите 4 зоны риска на 3D-объекте и присвойте каждой уровень риска по матрице «Вероятность × Ущерб».'
    );

    const list = document.createElement('div');
    list.className = 'choice-list';
    zones.forEach((z) => {
      const ok = z.pickedLevel === z.expectedLevel;
      const card = document.createElement('div');
      card.className = `choice-card ${ok && done ? 'done' : z.idx === activeIdx ? 'selected' : ''}`;
      card.innerHTML = `
        <div class="choice-head">
          <span>🛡 ${z.name}</span>
          <span class="tag-pill ${z.pickedLevel ? 'amber' : 'red'}">${z.pickedLevel === 'critical' ? 'КРИТИЧЕСКИЙ' : z.pickedLevel === 'high' ? 'ВЫСОКИЙ' : z.pickedLevel === 'medium' ? 'СРЕДНИЙ' : 'НЕ ОЦЕНЕН'}</span>
        </div>
        <div class="choice-meta"><span>${z.desc}</span></div>
        <div class="mini-btn-row"></div>
      `;
      const row = card.querySelector('.mini-btn-row')!;
      (
        [
          ['critical', '🔴 Критический'],
          ['high', '🟠 Высокий'],
          ['medium', '🟡 Средний'],
        ] as const
      ).forEach(([lvl, label]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.disabled = done;
        b.className = `btn-chip ${z.pickedLevel === lvl ? 'active' : ''}`;
        b.textContent = label;
        b.addEventListener('click', () => {
          if (done) return;
          ctx.audio.play('click');
          z.pickedLevel = lvl;
          activeIdx = z.idx;
          sync3D();
          render();
        });
        row.appendChild(b);
      });
      list.appendChild(card);
    });
    ctx.container.appendChild(list);

    if (!done) {
      addActionButton(ctx.actionsEl, 'УТВЕРДИТЬ КАРТУ РИСКОВ ПРОЕКТА', 'btn-primary', () => {
        const unpicked = zones.find((z) => !z.pickedLevel);
        if (unpicked) {
          ctx.audio.play('warning');
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: `Оцените все 4 зоны риска (не заполнена: ${unpicked.name}).`,
            why: 'Пропуск даже одной опасной зоны оставляет объект без страхового покрытия.',
            practice: 'Андеррайтер составляет полный реестр рисков до расчёта страховых тарифов.',
          });
          return;
        }
        const bad = zones.filter((z) => z.pickedLevel !== z.expectedLevel);
        if (bad.length === 0) {
          done = true;
          sync3D();
          ctx.world.spawnBurst(0, 2.2, 0, 0x10b981);
          ctx.audio.play('success');
          const bonus = !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
          ctx.applyDelta({ reliability: 10, budget: 6 }, 100 + bonus);
          ctx.setSiteStatus({
            stageTitle: 'Карта рисков утверждена!',
            message: 'Все 4 опасные зоны объекта классифицированы по степени угрозы.',
            tone: 'ok',
          });
          setEduFeedback(ctx.feedbackEl, {
            type: 'ok',
            summary: `Оценка рисков завершена точно (+${100 + bonus} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`,
            why: 'Паводок у опор — критический риск, кран и смежная дорога — высокие риски, охраняемый склад — средний риск.',
            practice: 'Собранная карта рисков определяет виды и лимиты страховой защиты.',
          });
          render();
        } else {
          ctx.audio.play('warning');
          ctx.applyDelta({ reliability: scaledMetricPenalty(ctx, -3) }, -scaledPenalty(ctx, 10));
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: `Неверная оценка в зоне «${bad[0].name}».`,
            why: bad[0].why,
            practice: 'Сопоставляйте вероятность события с размером потенциального ущерба.',
          });
        }
      });
    } else {
      addActionButton(ctx.actionsEl, 'ДАЛЕЕ: ВЫБОР СТРАХОВОЙ ЗАЩИТЫ →', 'btn-primary', () => {
        ctx.audio.play('click');
        ctx.onTaskComplete();
      });
    }
  };

  return {
    mount: () => {
      ctx.world.setQualityState({ mode: 'hidden' });
      ctx.world.setBridgeTaskMode('complete', { style: 'arch', stage: 4 });
      ctx.world.setRoadConstructionStage(6, { compacted: true });
      ctx.world.setRoadEquipment({ markings: true, signs: true, guardrails: true, lights: true });
      ctx.world.setTrafficEnabled(true);
      ctx.world.focusCamera('insurance_site');
      sync3D();
      ctx.setHeader(
        'ЗАДАНИЕ 1 ИЗ 5 • ОЦЕНКА РИСКОВ',
        'Оцени строительные риски объекта',
        'Проанализируйте 4 зоны на 3D-макете стройплощадки и определите уровень риска для каждой.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => 'Зона 1 (Паводок > 8 млн) → Критический; Зона 2 (Кран) и Зона 3 (Трафик) → Высокий; Зона 4 (Склад) → Средний.');
      ctx.setSiteStatus({
        stageTitle: 'Страхование • Карта рисков объекта',
        message: 'На 3D-макете подсвечены 4 опасные зоны. Оцените уровень риска каждой.',
        nextHint: 'Выберите уровень риска для всех 4 зон.',
        tone: 'info',
      });
      ctx.showMentor('Страховой специалист начинает не со сметы, а с карты рисков — оцените, где стройке грозит наибольший ущерб!');
      render();
    },
    forceComplete: () => {
      zones.forEach((z) => (z.pickedLevel = z.expectedLevel));
      done = true;
      sync3D();
      ctx.applyDelta({ reliability: 10, budget: 6 }, 100);
      ctx.onTaskComplete();
    },
    cleanup: () => {
      ctx.world.clearHotspots();
    },
  };
}

// ============================================================================
// ЗАДАНИЕ 2: «Выбор подходящих видов страховой защиты» (Портфель полисов в бюджете)
// ============================================================================
function insuranceTask2(ctx: TaskContext): TaskController {
  interface PolicyProduct {
    id: string;
    name: string;
    covers: string;
    premium: number; // тыс. ₽
    required: boolean;
    selected: boolean;
    zoneIdx?: number;
    why: string;
  }

  const maxPremium = ctx.difficulty === 'expert' ? 920 : ctx.difficulty === 'beginner' ? 1100 : 1000;

  const products: PolicyProduct[] = [
    {
      id: 'p_smr',
      name: 'СМР: Страхование строительно-монтажных рисков (вкл. паводок)',
      covers: 'Защищает опоры моста, пролёты и стройматериалы на площадке',
      premium: 480,
      required: true,
      selected: false,
      zoneIdx: 0,
      why: 'Базовый полис СМР — обязательная защита самого строящегося моста и площадки от стихии и обрушений.',
    },
    {
      id: 'p_go',
      name: 'Страхование гражданской ответственности перед третьими лицами',
      covers: 'Покрывает ущерб транспорту и соседним строениям у стройки',
      premium: 220,
      required: true,
      selected: false,
      zoneIdx: 2,
      why: 'Полис ГО при СМР защищает подрядчика от многомиллионных исков сторонних водителей и владельцев зданий.',
    },
    {
      id: 'p_mach',
      name: 'Страхование строительной техники, крана и оборудования',
      covers: 'Защищает башенный кран, катки и приборы от аварий и поломки',
      premium: 200,
      required: true,
      selected: false,
      zoneIdx: 1,
      why: 'Повреждение башенного крана останавливает всю стройку — страхование спецтехники покрывает его ремонт.',
    },
    {
      id: 'p_crop',
      name: 'Агрострахование урожая и лесного фонда',
      covers: 'Сельскохозяйственные риски, не относящиеся к стройке',
      premium: 180,
      required: false,
      selected: false,
      why: 'Непрофильный полис: стройка дороги не нуждается в страховании урожая — это пустая трата премии.',
    },
    {
      id: 'p_dup',
      name: 'Дублирующий VIP-полис на офисную мебель',
      covers: 'Избыточное покрытие на незначительный бытовой инвентарь',
      premium: 260,
      required: false,
      selected: false,
      why: 'Чрезмерная переплата при наличии основного полиса СМР — выводит бюджет премии за лимит.',
    },
  ];

  let done = false;

  const sync3D = () => {
    const reqSelected = products.filter((p) => p.required && p.selected).length;
    const smr = products[0].selected;
    const go = products[1].selected;
    const mach = products[2].selected;
    ctx.world.setInsuranceState({
      visible: true,
      zoneStates: [
        smr ? 'insured' : 'risk',
        mach ? 'insured' : 'risk',
        go ? 'insured' : 'risk',
        smr ? 'insured' : 'risk',
      ],
      coveragePct: Math.round((reqSelected / 3) * 100),
      status: reqSelected === 3 ? 'protected' : 'uninsured',
      headline: reqSelected === 3 ? 'Полный портфель СМР' : `Защита: ${reqSelected}/3 полисов`,
      subline: `Премия: ${products.filter((p) => p.selected).reduce((s, p) => s + p.premium, 0)} тыс. ₽`,
    });
  };

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';
    const totalPrem = products.filter((p) => p.selected).reduce((s, p) => s + p.premium, 0);
    const inLimit = totalPrem <= maxPremium;

    appendModelNote(
      ctx.container,
      `сформируйте страховой портфель объекта в пределах премии ${maxPremium} тыс. ₽, закрыв все строительные риски без лишних полисов.`
    );

    const bar = document.createElement('div');
    bar.className = 'choice-meta';
    bar.innerHTML = `
      <span class="tag-pill ${inLimit ? 'green' : 'red'}">Страховая премия: ${totalPrem} / ${maxPremium} тыс. ₽</span>
      <span class="tag-pill">Выбрано программ: ${products.filter((p) => p.selected).length}</span>
    `;
    ctx.container.appendChild(bar);

    const list = document.createElement('div');
    list.className = 'choice-list';
    for (const p of products) {
      const b = document.createElement('button');
      b.type = 'button';
      b.disabled = done;
      b.className = `choice-card ${p.selected ? (done && p.required ? 'done' : 'selected') : ''}`;
      b.innerHTML = `
        <div class="choice-head">
          <span>📄 ${p.name}</span>
          <span class="tag-pill ${p.selected ? 'green' : 'amber'}">${p.premium} тыс. ₽</span>
        </div>
        <div class="choice-meta"><span>${p.covers}</span></div>
      `;
      b.addEventListener('click', () => {
        if (done) return;
        ctx.audio.play('click');
        p.selected = !p.selected;
        sync3D();
        render();
      });
      list.appendChild(b);
    }
    ctx.container.appendChild(list);

    if (!done) {
      addActionButton(ctx.actionsEl, 'ОФОРМИТЬ СТРАХОВЫЕ ПОЛИСЫ', 'btn-primary', () => {
        const missing = products.filter((p) => p.required && !p.selected);
        const extra = products.filter((p) => !p.required && p.selected);
        if (missing.length === 0 && extra.length === 0 && inLimit) {
          done = true;
          sync3D();
          ctx.world.spawnBurst(-10.2, 2.5, 8.6, 0x10b981);
          ctx.audio.play('success');
          const bonus = !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
          ctx.applyDelta({ budget: 10, reliability: 10 }, 100 + bonus);
          ctx.setSiteStatus({
            stageTitle: 'Объект застрахован на 100%!',
            message: 'Все защитные купола в 3D-сцене перешли в зелёный статус.',
            tone: 'ok',
          });
          setEduFeedback(ctx.feedbackEl, {
            type: 'ok',
            summary: `Страховой портфель сформирован оптимально (+${100 + bonus} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`,
            why: `Выбраны 3 профильных договора (СМР, ГО, Спецтехника) на сумму ${totalPrem} тыс. ₽ ≤ ${maxPremium} тыс. ₽.`,
            practice: 'Грамотный андеррайтинг закрывает критические риски и отсекает ненужные страховки.',
          });
          render();
        } else {
          ctx.audio.play('warning');
          ctx.applyDelta({ budget: scaledMetricPenalty(ctx, -3) }, -scaledPenalty(ctx, 10));
          const msg = extra.length > 0 ? extra[0].why : missing.length > 0 ? missing[0].why : 'Превышен лимит премии.';
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: 'Портфель требует корректировки.',
            why: msg,
            practice: 'Подбирайте только те виды страхования, которые соответствуют реальным рискам стройки.',
          });
        }
      });
    } else {
      addActionButton(ctx.actionsEl, 'ДАЛЕЕ: АНАЛИЗ СТРАХОВОГО СЛУЧАЯ →', 'btn-primary', () => {
        ctx.audio.play('click');
        ctx.onTaskComplete();
      });
    }
  };

  return {
    mount: () => {
      ctx.world.focusCamera('insurance_site');
      sync3D();
      ctx.setHeader(
        'ЗАДАНИЕ 2 ИЗ 5 • СТРАХОВАЯ ЗАЩИТА',
        'Подбери программы страхования проекта',
        `Выберите необходимые договоры страхования в рамках премии ${maxPremium} тыс. ₽ и активируйте защиту на 3D-макете.`
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => 'Выберите первые 3 полиса: СМР (480 тыс.), Гражданская ответственность (220 тыс.) и Спецтехника (200 тыс.) = 900 тыс. ₽.');
      ctx.showMentor('Посмотрите, как на 3D-стройке зажигаются зелёные защитные купола при добавлении нужных полисов!');
      render();
    },
    forceComplete: () => {
      products.forEach((p) => (p.selected = p.required));
      done = true;
      sync3D();
      ctx.applyDelta({ budget: 10, reliability: 10 }, 100);
      ctx.onTaskComplete();
    },
  };
}

// ============================================================================
// ЗАДАНИЕ 3: «Анализ учебного страхового случая» (Разбор инцидента на 3D-объекте)
// ============================================================================
function insuranceTask3(ctx: TaskContext): TaskController {
  interface IncidentFact {
    id: string;
    title: string;
    detail: string;
    tag: string;
    isInsuredLoss: boolean;
    examined: boolean;
    why: string;
  }

  const facts: IncidentFact[] = [
    {
      id: 'f_mchs',
      title: 'Справка Гидрометцентра и акт МЧС',
      detail: 'Ночной ливень и подъём воды на 1.8 м размыли временную опалубку опоры №2',
      tag: 'Стихийное бедствие',
      isInsuredLoss: true,
      examined: false,
      why: 'Подтверждённый документально паводок и ливень входят в перечень застрахованных рисков по полису СМР.',
    },
    {
      id: 'f_tb',
      title: 'Журнал охраны труда и осмотр креплений',
      detail: 'Все анкеры и защитные щиты были смонтированы по ППР, умысла подрядчика нет',
      tag: 'Нарушений ТБ нет',
      isInsuredLoss: true,
      examined: false,
      why: 'Отсутствие грубой неосторожности и соблюдение правил безопасности подтверждает правомерность возмещения.',
    },
    {
      id: 'f_direct',
      title: 'Дефектная ведомость прямого ущерба',
      detail: 'Повреждение опалубки и вымывание бетонной смеси оценено в 1 450 000 ₽',
      tag: 'Прямой ущерб',
      isInsuredLoss: true,
      examined: false,
      why: 'Прямой материальный ущерб застрахованным конструкциям подлежит возмещению (за вычетом франшизы).',
    },
    {
      id: 'f_indirect',
      title: 'Претензия подрядчика об упущенной выгоде',
      detail: 'Заявитель просит доплатить +600 000 ₽ за «неполученную прибыль за 3 дня простоя»',
      tag: 'Не покрывается СМР',
      isInsuredLoss: false,
      examined: false,
      why: 'Косвенные убытки и упущенная выгода стандартным полисом СМР не покрываются!',
    },
  ];

  let excludedPicked: string | null = null;
  let done = false;

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';
    const allExamined = facts.every((f) => f.examined);

    appendModelNote(
      ctx.container,
      'изучите все 4 материала по штормовому инциденту на мосту, затем укажите, какая статья претензии НЕ является страховым убытком.'
    );

    const list = document.createElement('div');
    list.className = 'choice-list';
    for (const f of facts) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `choice-card ${f.examined ? (excludedPicked === f.id && done ? 'done' : 'selected') : ''}`;
      b.innerHTML = `
        <div class="choice-head">
          <span>${f.examined ? '✓ ' : '🔍 '}${f.title}</span>
          <span class="tag-pill ${f.examined ? (!f.isInsuredLoss ? 'red' : 'green') : 'amber'}">${f.examined ? f.tag : 'ИЗУЧИТЬ'}</span>
        </div>
        <div class="choice-meta"><span>${f.detail}</span></div>
      `;
      b.addEventListener('click', () => {
        if (done) return;
        f.examined = true;
        if (allExamined) excludedPicked = f.id;
        ctx.audio.play('click');
        render();
      });
      list.appendChild(b);
    }
    ctx.container.appendChild(list);

    if (allExamined && !done) {
      const pickRow = document.createElement('div');
      pickRow.className = 'lab-bench';
      pickRow.innerHTML = `<div class="dnd-section-label">Отметьте пункт, который НЕ подлежит страховому возмещению по СМР:</div><div class="mini-btn-row"></div>`;
      const row = pickRow.querySelector('.mini-btn-row')!;
      for (const f of facts) {
        const cb = document.createElement('button');
        cb.type = 'button';
        cb.className = `btn-chip ${excludedPicked === f.id ? 'active' : ''}`;
        cb.textContent = f.title.split(' ')[0] + ' ' + (f.title.split(' ')[1] ?? '');
        cb.addEventListener('click', () => {
          ctx.audio.play('click');
          excludedPicked = f.id;
          render();
        });
        row.appendChild(cb);
      }
      ctx.container.appendChild(pickRow);

      addActionButton(ctx.actionsEl, 'ЗАФИКСИРОВАТЬ РАЗБОР СЛУЧАЯ', 'btn-primary', () => {
        const picked = facts.find((x) => x.id === excludedPicked);
        if (!picked) return;
        if (!picked.isInsuredLoss) {
          done = true;
          ctx.world.setRain(false);
          ctx.world.setInsuranceState({
            visible: true,
            zoneStates: ['insured', 'insured', 'insured', 'insured'],
            incidentActive: true,
            incidentResolved: true,
            coveragePct: 100,
            status: 'protected',
            headline: 'Убыток: 1 450 000 ₽',
            subline: 'Упущенная выгода отклонена',
          });
          ctx.audio.play('success');
          const bonus = !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
          ctx.applyDelta({ quality: 10, budget: 8 }, 100 + bonus);
          setEduFeedback(ctx.feedbackEl, {
            type: 'ok',
            summary: `Разбор страхового случая выполнен точно (+${100 + bonus} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`,
            why: picked.why,
            practice: 'Эксперт по урегулированию убытков чётко отделяет прямой материальный ущерб от косвенных финансовых потерь.',
          });
          render();
        } else {
          ctx.audio.play('warning');
          ctx.applyDelta({ quality: scaledMetricPenalty(ctx, -3) }, -scaledPenalty(ctx, 10));
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: `«${picked.title}» относится к подтверждению страхового случая!`,
            why: picked.why,
            practice: 'Ищите в материалах дела косвенные убытки / упущенную выгоду, исключённые из покрытия.',
          });
        }
      });
    } else if (done) {
      addActionButton(ctx.actionsEl, 'ДАЛЕЕ: ПРОВЕРКА ДОГОВОРА И ДОКУМЕНТОВ →', 'btn-primary', () => {
        ctx.audio.play('click');
        ctx.onTaskComplete();
      });
    }
  };

  return {
    mount: () => {
      ctx.world.focusCamera('insurance_claim');
      ctx.world.setRain(true);
      ctx.world.setInsuranceState({
        visible: true,
        zoneStates: ['risk', 'insured', 'insured', 'insured'],
        incidentActive: true,
        incidentResolved: false,
        coveragePct: 75,
        status: 'claim',
        headline: 'Инцидент: Шторм у опоры №2',
        subline: 'Сбор доказательств и актов',
      });
      ctx.setHeader(
        'ЗАДАНИЕ 3 ИЗ 5 • СТРАХОВОЙ СЛУЧАЙ',
        'Проанализируй страховой инцидент',
        'На 3D-объекте прошёл ливень и повредил опалубку. Изучите материалы дела и отделите прямой ущерб от непокрываемых требований.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => 'Изучите все 4 документа, затем выберите «Претензия подрядчика об упущенной выгоде» — она не покрывается СМР.');
      ctx.showMentor('Внимание на опору моста в 3D: после шторма поступило заявление о выплате — разберите каждый факт!');
      render();
    },
    forceComplete: () => {
      facts.forEach((f) => (f.examined = true));
      excludedPicked = 'f_indirect';
      done = true;
      ctx.world.setRain(false);
      ctx.applyDelta({ quality: 10, budget: 8 }, 100);
      ctx.onTaskComplete();
    },
    cleanup: () => {
      ctx.world.setRain(false);
    },
  };
}

// ============================================================================
// ЗАДАНИЕ 4: «Проверка документов и условий договора страхования»
// ============================================================================
function insuranceTask4(ctx: TaskContext): TaskController {
  interface ClauseCheck {
    id: string;
    doc: string;
    text: string;
    isDiscrepancy: boolean;
    flagged: boolean;
    why: string;
  }

  const clauses: ClauseCheck[] = [
    {
      id: 'cl_term',
      doc: 'Раздел 2. Срок действия полиса',
      text: 'Полис СМР действует с 01.03 по 30.11. Инцидент произошёл 14.07 — в период покрытия.',
      isDiscrepancy: false,
      flagged: false,
      why: 'Срок действия договора полностью соблюдён.',
    },
    {
      id: 'cl_zone',
      doc: 'Раздел 3. Территория страхования',
      text: 'Объект км 12–14 магистрали, включая мостовой переход через реку.',
      isDiscrepancy: false,
      flagged: false,
      why: 'Повреждённая опора №2 находится на территории страхования.',
    },
    {
      id: 'cl_fran',
      doc: 'Раздел 5. Безусловная франшиза',
      text: 'Заявитель требует 100% суммы без вычета безусловной франшизы 150 000 ₽ по договору!',
      isDiscrepancy: true,
      flagged: false,
      why: 'Безусловная франшиза 150 000 ₽ всегда вычитается из каждой страховой выплаты по условиям договора.',
    },
    {
      id: 'cl_notice',
      doc: 'Раздел 7. Пакет документов',
      text: 'Акт о случае, справка МЧС, смета на 1 450 000 ₽ поданы в 3-дневный срок (лимит — 5 дней).',
      isDiscrepancy: false,
      flagged: false,
      why: 'Срок уведомления страховщика и комплект документов соответствуют договору.',
    },
    {
      id: 'cl_excl',
      doc: 'Раздел 9. Исключения из покрытия',
      text: 'К пакету приложен счёт на договорную неустойку за просрочку перед заказчиком (+250 000 ₽)!',
      isDiscrepancy: true,
      flagged: false,
      why: 'Штрафы, пени и неустойки подрядчика — прямое исключение из страхового покрытия по разделу 9.',
    },
  ];

  let done = false;

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';
    const flaggedCount = clauses.filter((c) => c.flagged).length;

    appendModelNote(
      ctx.container,
      'проверьте все 5 пунктов договора и пакета документов: отметьте ровно 2 нарушения условий договора.'
    );

    const sheet = document.createElement('div');
    sheet.className = 'invoice-sheet';
    sheet.innerHTML = `
      <div class="invoice-header">
        <span>Договор СМР № 402-РАДК</span>
        <span class="tag-pill ${flaggedCount === 2 ? 'green' : 'amber'}">Выявлено нарушений: ${flaggedCount} / 2</span>
      </div>
    `;

    for (const c of clauses) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.disabled = done;
      btn.className = `invoice-row ${c.flagged ? 'flagged' : ''}`;
      btn.innerHTML = `
        <div class="invoice-row-main">
          <strong>${c.doc}</strong>
          <span>${c.text}</span>
        </div>
        <span class="invoice-stamp ${c.flagged ? 'stamped' : ''}">${c.flagged ? '⚠ НАРУШЕНИЕ' : 'ПРОВЕРИТЬ'}</span>
      `;
      btn.addEventListener('click', () => {
        if (done) return;
        if (!c.isDiscrepancy) {
          ctx.audio.play('warning');
          ctx.applyDelta({ quality: scaledMetricPenalty(ctx, -2) }, -scaledPenalty(ctx, 5));
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: `Пункт «${c.doc}» полностью соответствует договору!`,
            why: c.why,
            practice: 'Ищите пункты, противоречащие франшизе или перечню исключений из покрытия.',
          });
          return;
        }
        c.flagged = !c.flagged;
        ctx.audio.play('place');
        render();
      });
      sheet.appendChild(btn);
    }
    ctx.container.appendChild(sheet);

    if (!done) {
      addActionButton(ctx.actionsEl, 'ПОДТВЕРДИТЬ АУДИТ ДОГОВОРА', 'btn-primary', () => {
        const allOk = clauses.every((c) => c.flagged === c.isDiscrepancy);
        if (allOk) {
          done = true;
          ctx.audio.play('success');
          const bonus = !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
          ctx.applyDelta({ quality: 10, budget: 8 }, 100 + bonus);
          setEduFeedback(ctx.feedbackEl, {
            type: 'ok',
            summary: `Аудит договора и документов завершён (+${100 + bonus} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`,
            why: 'Выявлены два неправомерных требования: попытка обойти безусловную франшизу 150 000 ₽ и включить договорную неустойку в страховую выплату.',
            practice: 'Юридически точная проверка условий полиса защищает страховщика от переплат, а клиента — от необоснованного отказа.',
          });
          render();
        } else {
          ctx.audio.play('warning');
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: 'Отметьте оба нарушения в условиях договора (Раздел 5 и Раздел 9).',
            why: 'В договоре прямо указаны безусловная франшиза и исключение штрафов/неустоек.',
            practice: 'Проверьте каждый раздел сметы претензии по тексту полиса.',
          });
        }
      });
    } else {
      addActionButton(ctx.actionsEl, 'ДАЛЕЕ: РЕШЕНИЕ ПО ВЫПЛАТЕ →', 'btn-primary', () => {
        ctx.audio.play('click');
        ctx.onTaskComplete();
      });
    }
  };

  return {
    mount: () => {
      ctx.world.focusCamera('insurance_claim');
      ctx.setHeader(
        'ЗАДАНИЕ 4 ИЗ 5 • ПРОВЕРКА ДОГОВОРА',
        'Проверь документы и условия полиса',
        'Проведите правовую экспертизу 5 пунктов страхового дела и отметьте 2 противоречия условиям договора.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => 'Отметьте Раздел 5 (игнорирование безусловной франшизы 150 000 ₽) и Раздел 9 (договорная неустойка 250 000 ₽).');
      ctx.showMentor('Внимательно сверьте требования заявителя с разделами договора о франшизе и исключениях!');
      render();
    },
    forceComplete: () => {
      clauses.forEach((c) => (c.flagged = c.isDiscrepancy));
      done = true;
      ctx.applyDelta({ quality: 10, budget: 8 }, 100);
      ctx.onTaskComplete();
    },
  };
}

// ============================================================================
// ЗАДАНИЕ 5: «Принятие решения по страховой ситуации» (Расчёт выплаты и меры)
// ============================================================================
function insuranceTask5(ctx: TaskContext): TaskController {
  // Direct damage = 1,450,000 ₽; Franchise = 150,000 ₽ => Payout = 1,300,000 ₽
  let payoutInput = 1_450_000;
  let decisionType: 'full' | 'partial_franchise' | 'reject' = 'full';
  let preventiveMeasure: 'gabions' | 'none' = 'none';
  let done = false;

  const targetPayout = 1_300_000;

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';

    appendModelNote(
      ctx.container,
      'сформируйте итоговый страховой акт: выберите решение, рассчитайте выплату (Прямой ущерб 1 450 000 ₽ − Франшиза 150 000 ₽) и превентивную меру.'
    );

    const box = document.createElement('div');
    box.className = 'lab-bench';
    box.innerHTML = `
      <div class="dnd-section-label">1. Вердикт по страховому случаю:</div>
      <div class="mini-btn-row">
        <button type="button" class="btn-chip ${decisionType === 'full' ? 'active' : ''}" data-dec="full" ${done ? 'disabled' : ''}>Выплатить всё с неустойкой</button>
        <button type="button" class="btn-chip ${decisionType === 'partial_franchise' ? 'active' : ''}" data-dec="partial_franchise" ${done ? 'disabled' : ''}>Признать и выплатить за вычетом франшизы</button>
        <button type="button" class="btn-chip ${decisionType === 'reject' ? 'active' : ''}" data-dec="reject" ${done ? 'disabled' : ''}>Полный отказ в выплате</button>
      </div>

      <div class="ledger-row" style="margin-top:6px;">
        <div class="ledger-info">
          <strong>2. Сумма страхового возмещения</strong>
          <small>Ущерб 1 450 000 ₽ − франшиза 150 000 ₽</small>
        </div>
        <div class="ledger-controls">
          <button type="button" class="btn-chip" id="ins-dec" ${done ? 'disabled' : ''}>−50 тыс.</button>
          <span class="ledger-val" style="min-width:92px">${(payoutInput / 1_000_000).toFixed(2)} млн ₽</span>
          <button type="button" class="btn-chip" id="ins-inc" ${done ? 'disabled' : ''}>+50 тыс.</button>
        </div>
      </div>

      <div class="dnd-section-label" style="margin-top:4px;">3. Превентивное условие восстановления объекта:</div>
      <div class="mini-btn-row">
        <button type="button" class="btn-chip ${preventiveMeasure === 'gabions' ? 'active' : ''}" data-pm="gabions" ${done ? 'disabled' : ''}>🪨 Укрепить откос габионами от паводка</button>
        <button type="button" class="btn-chip ${preventiveMeasure === 'none' ? 'active' : ''}" data-pm="none" ${done ? 'disabled' : ''}>Без доп. мер защиты</button>
      </div>
    `;
    ctx.container.appendChild(box);

    box.querySelectorAll<HTMLButtonElement>('[data-dec]').forEach((b) => {
      b.addEventListener('click', () => {
        ctx.audio.play('click');
        decisionType = b.dataset.dec as 'full' | 'partial_franchise' | 'reject';
        render();
      });
    });
    box.querySelectorAll<HTMLButtonElement>('[data-pm]').forEach((b) => {
      b.addEventListener('click', () => {
        ctx.audio.play('click');
        preventiveMeasure = b.dataset.pm as 'gabions' | 'none';
        render();
      });
    });
    box.querySelector('#ins-dec')?.addEventListener('click', () => {
      ctx.audio.play('click');
      payoutInput = Math.max(900_000, payoutInput - 50_000);
      render();
    });
    box.querySelector('#ins-inc')?.addEventListener('click', () => {
      ctx.audio.play('click');
      payoutInput = Math.min(2_100_000, payoutInput + 50_000);
      render();
    });

    if (!done) {
      addActionButton(ctx.actionsEl, 'ПОДПИСАТЬ СТРАХОВОЙ АКТ И ВЫПЛАТИТЬ', 'btn-primary', () => {
        if (decisionType === 'partial_franchise' && payoutInput === targetPayout && preventiveMeasure === 'gabions') {
          done = true;
          ctx.world.setFloodProtection(0, true);
          ctx.world.setFloodProtection(1, true);
          ctx.world.setInsuranceState({
            visible: true,
            zoneStates: ['insured', 'insured', 'insured', 'insured'],
            incidentActive: false,
            coveragePct: 100,
            status: 'protected',
            headline: 'Выплата: 1.30 млн ₽',
            subline: 'Акт подписан • Опоры укреплены',
          });
          ctx.world.spawnBurst(-3.2, 2.2, 2.5, 0x10b981);
          ctx.audio.play('success');
          const bonus = !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
          ctx.applyDelta({ budget: 12, reliability: 12, quality: 6 }, 110 + bonus);
          ctx.setSiteStatus({
            stageTitle: 'Страховое возмещение перечислено!',
            message: 'Выплата 1 300 000 ₽ закрыла ремонт опоры, а берег укреплён габионами.',
            tone: 'ok',
          });
          setEduFeedback(ctx.feedbackEl, {
            type: 'ok',
            summary: `Решение принято безупречно (+${110 + bonus} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`,
            why: 'Возмещён прямой ущерб (1 450 000 ₽) за вычетом безусловной франшизы (150 000 ₽) = 1 300 000 ₽, без неустойки и с обязательным укреплением берега.',
            practice: 'Финальное решение страхового специалиста не только компенсирует убыток, но и снижает риск повторной аварии.',
          });
          ctx.showMentor('Блестяще! Стройка получила выплату точно по договору и защищена от новых паводков.');
          render();
        } else {
          ctx.audio.play('warning');
          ctx.applyDelta({ budget: scaledMetricPenalty(ctx, -4) }, -scaledPenalty(ctx, 10));
          const tips: string[] = [];
          if (decisionType !== 'partial_franchise') tips.push('признайте случай за вычетом франшизы');
          if (payoutInput !== targetPayout) tips.push('рассчитайте выплату: 1 450 000 − 150 000 = 1 300 000 ₽ (1.30 млн ₽)');
          if (preventiveMeasure !== 'gabions') tips.push('добавьте укрепление откоса габионами');
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: `Уточните решение: ${tips.join('; ')}.`,
            why: 'Отказ без оснований нарушает права клиента, а переплата сверх франшизы приносит убыток компании.',
            practice: 'Проверьте математику расчёта: Прямой ущерб − Безусловная франшиза.',
          });
        }
      });
    } else {
      addActionButton(ctx.actionsEl, 'ЗАВЕРШИТЬ ДЕЛО СТРАХОВЩИКА →', 'btn-primary', () => {
        ctx.audio.play('click');
        ctx.onTaskComplete();
      });
    }
  };

  return {
    mount: () => {
      ctx.world.focusCamera('insurance_site');
      ctx.setHeader(
        'ЗАДАНИЕ 5 ИЗ 5 • ИТОГОВОЕ РЕШЕНИЕ',
        'Прими решение по страховому случаю',
        'Утвердите справедливую сумму выплаты с учётом франшизы и превентивной защиты объекта.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => 'Выберите «Признать и выплатить за вычетом франшизы», сумму 1.30 млн ₽ и меру «Укрепить откос габионами».');
      ctx.showMentor('Последний шаг урегулирования убытков: рассчитайте выплату и подпишите страховой акт!');
      render();
    },
    forceComplete: () => {
      decisionType = 'partial_franchise';
      payoutInput = targetPayout;
      preventiveMeasure = 'gabions';
      done = true;
      ctx.applyDelta({ budget: 12, reliability: 12, quality: 6 }, 110);
      ctx.onTaskComplete();
    },
  };
}

export const INSURANCE_TASKS = [insuranceTask1, insuranceTask2, insuranceTask3, insuranceTask4, insuranceTask5];
