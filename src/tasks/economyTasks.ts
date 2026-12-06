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
// ЗАДАНИЕ 1: «Закупка материалов» (Ограниченный бюджет + 3 лота поставщиков)
// ============================================================================
function economyTask1(ctx: TaskContext): TaskController {
  const budgetLimit = ctx.difficulty === 'expert' ? 3_850_000 : ctx.difficulty === 'beginner' ? 4_400_000 : 4_100_000;

  interface SupplierOffer {
    id: string;
    name: string;
    total: number;
    days: number;
    gost: boolean;
    note: string;
  }

  interface MaterialLot {
    id: string;
    title: string;
    volume: string;
    selectedId: string;
    offers: SupplierOffer[];
  }

  const lots: MaterialLot[] = [
    {
      id: 'gravel',
      title: '1. Щебень гранитный фр. 20–40',
      volume: '500 т',
      selectedId: 'g_mid',
      offers: [
        { id: 'g_cheap', name: '«КарьерЮг»', total: 680_000, days: 9, gost: false, note: 'Слабая марка, срок 9 дн.' },
        { id: 'g_mid', name: '«ДонЩебень»', total: 850_000, days: 3, gost: true, note: 'ГОСТ 100%, 3 дня' },
        { id: 'g_vip', name: '«ИмпортГранит»', total: 1_250_000, days: 2, gost: true, note: 'ГОСТ 100%, дорого' },
      ],
    },
    {
      id: 'asphalt',
      title: '2. Асфальтобетонная смесь ЩМА',
      volume: '300 т',
      selectedId: 'a_vip',
      offers: [
        { id: 'a_cheap', name: '«ДешёвыйБит»', total: 1_290_000, days: 7, gost: false, note: 'Ниже ГОСТ, риск брака' },
        { id: 'a_mid', name: 'АО «ДонАсфальт»', total: 1_560_000, days: 3, gost: true, note: 'ГОСТ 100%, 3 дня' },
        { id: 'a_vip', name: 'ТД «ЛюксТрасса»', total: 2_050_000, days: 2, gost: true, note: 'ГОСТ 100%, переплата' },
      ],
    },
    {
      id: 'concrete',
      title: '3. Мостовой бетон М400 (B30)',
      volume: '180 м³',
      selectedId: 'c_mid',
      offers: [
        { id: 'c_cheap', name: '«БетонЭкспресс»', total: 1_120_000, days: 8, gost: false, note: 'Без паспорта качества' },
        { id: 'c_mid', name: '«РостовЖБИ»', total: 1_350_000, days: 3, gost: true, note: 'ГОСТ 100%, 3 дня' },
        { id: 'c_vip', name: '«МостЛюкс»', total: 1_780_000, days: 2, gost: true, note: 'ГОСТ 100%, наценка' },
      ],
    },
  ];

  let done = false;

  const getSummary = () => {
    const picked = lots.map((l) => l.offers.find((o) => o.id === l.selectedId)!);
    const totalSum = picked.reduce((acc, o) => acc + o.total, 0);
    const maxDays = Math.max(...picked.map((o) => o.days));
    const allGost = picked.every((o) => o.gost);
    return { totalSum, maxDays, allGost };
  };

  const syncHQ = () => {
    const { totalSum, maxDays, allGost } = getSummary();
    const over = totalSum > budgetLimit;
    const status = done ? 'healthy' : over ? 'overrun' : !allGost || maxDays > 5 ? 'warning' : 'healthy';
    ctx.world.setEconomyState({
      budgetPct: Math.max(20, Math.min(100, Math.round((budgetLimit / Math.max(totalSum, 1)) * 78))),
      status,
      headline: `${(totalSum / 1_000_000).toFixed(2)} / ${(budgetLimit / 1_000_000).toFixed(2)} млн ₽`,
      subline: !allGost ? 'Есть поставка ниже ГОСТ!' : maxDays > 5 ? `Доставка ${maxDays} дн. (> 5)` : `Срок ${maxDays} дн. • ГОСТ`,
      supplyLevel: allGost && !over ? 3 : 2,
    });
  };

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';
    const { totalSum, maxDays, allGost } = getSummary();
    const inBudget = totalSum <= budgetLimit;

    appendModelNote(
      ctx.container,
      'подберите поставщиков по 3 позициям так, чтобы уложиться в бюджет, срок до 5 дней и стандарт ГОСТ.'
    );

    const bar = document.createElement('div');
    bar.className = 'choice-meta';
    bar.innerHTML = `
      <span class="tag-pill ${inBudget ? 'green' : 'red'}">Сумма: ${totalSum.toLocaleString('ru-RU')} ₽ (лимит ${budgetLimit.toLocaleString('ru-RU')} ₽)</span>
      <span class="tag-pill ${maxDays <= 5 && allGost ? 'green' : 'amber'}">Срок: ${maxDays} дн. • ${allGost ? 'ГОСТ ✓' : 'Есть риск ГОСТ ⚠'}</span>
    `;
    ctx.container.appendChild(bar);

    for (const lot of lots) {
      const box = document.createElement('div');
      box.className = 'slider-row';
      box.innerHTML = `<div class="slider-top"><span>${lot.title}</span><span class="tag-pill">${lot.volume}</span></div>`;
      const row = document.createElement('div');
      row.className = 'choice-list';
      for (const off of lot.offers) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.disabled = done;
        btn.className = `choice-card ${lot.selectedId === off.id ? 'selected' : ''}`;
        btn.innerHTML = `
          <div class="choice-head">
            <span style="font-size:12px;">${off.name}</span>
            <span class="tag-pill ${off.gost ? 'green' : 'red'}">${(off.total / 1000).toFixed(0)} тыс. ₽</span>
          </div>
          <div class="choice-meta"><span>🚚 ${off.days} дн.</span><span>${off.note}</span></div>
        `;
        btn.addEventListener('click', () => {
          if (done) return;
          ctx.audio.play('click');
          lot.selectedId = off.id;
          syncHQ();
          render();
        });
        row.appendChild(btn);
      }
      box.appendChild(row);
      ctx.container.appendChild(box);
    }

    if (!done) {
      addActionButton(ctx.actionsEl, 'ОФОРМИТЬ ЗАКУПКУ МАТЕРИАЛОВ', 'btn-primary', () => {
        if (inBudget && maxDays <= 5 && allGost) {
          done = true;
          syncHQ();
          const bonus = !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
          const pts = 100 + bonus;
          ctx.audio.play('success');
          ctx.applyDelta({ budget: 12, schedule: 8, quality: 6 }, pts);
          ctx.setSiteStatus({
            stageTitle: 'Штаб стройки • Контракты заключены!',
            message: `Материалы на ${(totalSum / 1_000_000).toFixed(2)} млн ₽ отгружаются на площадку в срок.`,
            nextHint: 'Следующий этап — проверка строительных накладных.',
            tone: 'ok',
          });
          setEduFeedback(ctx.feedbackEl, {
            type: 'ok',
            summary: `Закупка утверждена без перерасхода (+${pts} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`,
            why: `Итоговая сумма ${totalSum.toLocaleString('ru-RU')} ₽ уложилась в лимит ${budgetLimit.toLocaleString('ru-RU')} ₽, а все поставщики сертифицированы по ГОСТ.`,
            practice: 'Экономист по снабжению балансирует цену, логистику и сертификацию качества по каждому лоту материалов.',
          });
          ctx.showMentor(`Отличная закупка! Экономия ${((budgetLimit - totalSum) / 1000).toFixed(0)} тыс. ₽ без потери качества!`);
          render();
        } else {
          ctx.audio.play('warning');
          ctx.applyDelta({ budget: scaledMetricPenalty(ctx, -4) }, -scaledPenalty(ctx, 10));
          const issues: string[] = [];
          if (!inBudget) issues.push(`превышен бюджет (${totalSum.toLocaleString('ru-RU')} ₽ > ${budgetLimit.toLocaleString('ru-RU')} ₽)`);
          if (!allGost) issues.push('выбран несертифицированный материал ниже ГОСТ');
          if (maxDays > 5) issues.push(`срок доставки ${maxDays} дн. срывает график (> 5 дн.)`);
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: `Закупка отклонена: ${issues.join('; ')}.`,
            why: 'Экономия на ГОСТе приводит к браку, а переплата уводит смету в дефицит.',
            practice: 'Сравнивайте коммерческие предложения по всем трём критериям одновременно.',
          });
        }
      });
    } else {
      addActionButton(ctx.actionsEl, 'ДАЛЕЕ: ПРОВЕРКА НАКЛАДНЫХ →', 'btn-primary', () => {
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
      ctx.world.focusCamera('depot');
      ctx.setHeader(
        'ЗАДАНИЕ 1 ИЗ 5 • ЗАКУПКА МАТЕРИАЛОВ',
        'Закупи материалы при ограниченном бюджете',
        `Выберите поставщиков по 3 позициям в пределах лимита ${budgetLimit.toLocaleString('ru-RU')} ₽, сроком до 5 дней и строго по ГОСТ.`
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => 'Оптимальный баланс цены и ГОСТа: «ДонЩебень» (850 тыс.), АО «ДонАсфальт» (1 560 тыс.) и «РостовЖБИ» (1 350 тыс.) = 3 760 000 ₽.');
      syncHQ();
      ctx.setSiteStatus({
        stageTitle: 'Штаб стройки • Тендер на материалы',
        message: 'Перед вами заявки поставщиков на щебень, асфальт и бетон.',
        nextHint: 'Выберите оптимальные предложения по каждому лоту.',
        tone: 'info',
      });
      ctx.showMentor('Дешёвые материалы без ГОСТа обходятся дороже из-за переделок. Ищите золотую середину!');
      render();
    },
    forceComplete: () => {
      lots[0].selectedId = 'g_mid';
      lots[1].selectedId = 'a_mid';
      lots[2].selectedId = 'c_mid';
      syncHQ();
      ctx.applyDelta({ budget: 12, schedule: 8, quality: 6 }, 100);
      ctx.onTaskComplete();
    },
  };
}

// ============================================================================
// ЗАДАНИЕ 2: «Проверь накладные» (Интерактивный документ ТТН/КС-2 с ошибками)
// ============================================================================
function economyTask2(ctx: TaskContext): TaskController {
  interface InvoiceLine {
    id: string;
    doc: string;
    item: string;
    calc: string;
    total: string;
    isError: boolean;
    why: string;
    flagged: boolean;
  }

  const lines: InvoiceLine[] = [
    {
      id: 'inv1',
      doc: 'ТТН №104',
      item: 'Щебень фр. 20–40',
      calc: '200 т × 1 700 ₽',
      total: '340 000 ₽',
      isError: false,
      why: '200 × 1 700 = 340 000 ₽ — расчёт полностью верен.',
      flagged: false,
    },
    {
      id: 'inv2',
      doc: 'ТТН №105',
      item: 'Бетон М400 (B30)',
      calc: '100 м³ × 7 500 ₽',
      total: '950 000 ₽',
      isError: true,
      why: 'Арифметическая приписка: 100 × 7 500 = 750 000 ₽, а указано 950 000 ₽ (+200 000 ₽ лишних)!',
      flagged: false,
    },
    {
      id: 'inv3',
      doc: 'КС-2 №12',
      item: 'Работа автогрейдера',
      calc: '4 смены × 32 000 ₽',
      total: '128 000 ₽',
      isError: false,
      why: '4 × 32 000 = 128 000 ₽ — подтверждено табелем.',
      flagged: false,
    },
    {
      id: 'inv4',
      doc: 'КС-2 №12-Д',
      item: 'Работа автогрейдера (повтор)',
      calc: '4 смены × 32 000 ₽',
      total: '128 000 ₽',
      isError: true,
      why: 'Дубликат акта КС-2 №12 на ту же самую смену техники — попытка двойной оплаты 128 000 ₽!',
      flagged: false,
    },
    {
      id: 'inv5',
      doc: 'ТТН №108',
      item: 'Битумная эмульсия',
      calc: '10 т × 45 000 ₽',
      total: '450 000 ₽',
      isError: false,
      why: '10 × 45 000 = 450 000 ₽ — всё точно.',
      flagged: false,
    },
    {
      id: 'inv6',
      doc: 'ТТН №109',
      item: 'Доставка цемента (без ТТН)',
      calc: '5 рейсов × 18 000 ₽',
      total: '140 000 ₽',
      isError: true,
      why: 'И ошибка расчёта (5 × 18 000 = 90 000 ₽ вместо 140 000 ₽), и отсутствие подтверждённой накладной!',
      flagged: false,
    },
  ];

  const targetErrors = lines.filter((l) => l.isError).length;

  const syncAudit = () => {
    const fixed = lines.filter((l) => l.isError && l.flagged).length;
    ctx.world.setEconomyState({
      budgetPct: ctx.getMetrics().budget,
      status: fixed === targetErrors ? 'healthy' : fixed === 0 ? 'overrun' : 'warning',
      headline: fixed === targetErrors ? 'Накладные проверены ✓' : `Найдено ошибок: ${fixed}/${targetErrors}`,
      subline: fixed === targetErrors ? 'Сэкономлено 378 000 ₽' : 'Сверьте строки ТТН и КС-2',
      supplyLevel: 3,
      invoiceAlert: fixed < targetErrors,
    });
  };

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';
    const found = lines.filter((l) => l.isError && l.flagged).length;
    const done = found === targetErrors;

    const sheet = document.createElement('div');
    sheet.className = 'invoice-sheet';
    sheet.innerHTML = `
      <div class="invoice-header">
        <span>📄 РЕЕСТР НАКЛАДНЫХ (ТТН / КС-2)</span>
        <span class="tag-pill ${done ? 'green' : 'red'}">Выявлено: ${found} / ${targetErrors}</span>
      </div>
    `;

    for (const l of lines) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = `invoice-row ${l.flagged ? 'flagged' : ''}`;
      row.innerHTML = `
        <div class="invoice-row-main">
          <strong>${l.doc} • ${l.item}</strong>
          <span>${l.calc} = <b>${l.total}</b></span>
        </div>
        <span class="invoice-stamp ${l.flagged ? 'stamped' : ''}">${l.flagged ? '✓ НАРУШЕНИЕ' : 'ПРОВЕРИТЬ'}</span>
      `;
      row.addEventListener('click', () => {
        if (l.flagged) return;
        if (l.isError) {
          l.flagged = true;
          const nowFound = lines.filter((x) => x.isError && x.flagged).length;
          const isAll = nowFound === targetErrors;
          syncAudit();
          ctx.audio.play(isAll ? 'success' : 'place');
          const bonus = isAll && !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
          ctx.applyDelta({ budget: 5, quality: 3 }, 35 + bonus);
          ctx.setSiteStatus({
            stageTitle: isAll ? 'Аудит накладных завершён!' : `Аудит документов • ${nowFound}/${targetErrors}`,
            message: isAll
              ? 'Все 3 ошибки в накладных выявлены и отмечены штампом — переплата 378 000 ₽ предотвращена.'
              : `Отмечено нарушение в документе ${l.doc}.`,
            tone: isAll ? 'ok' : 'info',
          });
          setEduFeedback(ctx.feedbackEl, {
            type: 'ok',
            summary: isAll
              ? `Все ${targetErrors} нарушения в накладных выявлены (+${35 + bonus} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`
              : `Найдено нарушение в ${l.doc} (${nowFound}/${targetErrors}, +35 очков).`,
            why: l.why,
            practice: 'Бухгалтер-ревизор проверяет арифметику, сверяет номера актов КС-2 и наличие первичных накладных перед оплатой.',
          });
          render();
        } else {
          ctx.audio.play('warning');
          ctx.applyDelta({ schedule: scaledMetricPenalty(ctx, -2) }, -scaledPenalty(ctx, 5));
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: `Документ ${l.doc} оформлен без ошибок!`,
            why: l.why,
            practice: 'Ошибочная блокировка честных счетов тормозит поставки на стройку.',
          });
        }
      });
      sheet.appendChild(row);
    }
    ctx.container.appendChild(sheet);

    if (done) {
      addActionButton(ctx.actionsEl, 'ДАЛЕЕ: СПАСЕНИЕ БЮДЖЕТА →', 'btn-primary', () => {
        ctx.audio.play('click');
        ctx.onTaskComplete();
      });
    }
  };

  return {
    mount: () => {
      ctx.world.focusCamera('depot');
      syncAudit();
      ctx.setHeader(
        'ЗАДАНИЕ 2 ИЗ 5 • АУДИТ ДОКУМЕНТОВ',
        'Проверь строительные накладные',
        'Изучите реестр накладных ТТН и актов КС-2 и нажмите на строки, где допущены ошибки расчёта или дубликаты.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => 'Проверьте умножение (количество × цену) в ТТН №105, ТТН №109 и сравните КС-2 №12 с №12-Д.');
      ctx.setSiteStatus({
        stageTitle: 'Штаб стройки • Проверка накладных',
        message: 'В штаб поступил реестр актов и накладных. Красный индикатор сигнализирует о переплате.',
        nextHint: 'Найдите 3 ошибочные строки в документе.',
        tone: 'warn',
      });
      ctx.showMentor('Внимательно перемножьте количество на цену и проверьте, не выставлена ли одна работа дважды!');
      render();
    },
    forceComplete: () => {
      lines.forEach((l) => {
        if (l.isError) l.flagged = true;
      });
      syncAudit();
      ctx.applyDelta({ budget: 15, quality: 9 }, 105);
      ctx.onTaskComplete();
    },
  };
}

// ============================================================================
// ЗАДАНИЕ 3: «Спаси бюджет» (Рост цен / доп. работы -> перераспределение)
// ============================================================================
function economyTask3(ctx: TaskContext): TaskController {
  // Unexpected crisis: +10M needed for bitumen price hike & storm drainage
  const totalBudget = 100;
  const minMaterials = ctx.difficulty === 'expert' ? 48 : 45; // raised due to price hike!
  const minDrainage = ctx.difficulty === 'expert' ? 12 : 10; // extra storm work!
  const alloc = {
    materials: 40,
    machinery: 25,
    admin: 20,
    drainage: 5,
  };
  let tarpsProtected = false;
  let done = false;

  const syncCrisis = () => {
    const sum = alloc.materials + alloc.machinery + alloc.admin + alloc.drainage;
    const valid =
      sum === totalBudget &&
      alloc.materials >= minMaterials &&
      alloc.drainage >= minDrainage &&
      alloc.machinery >= 18 &&
      tarpsProtected;

    ctx.world.setEconomyState({
      budgetPct: Math.max(20, Math.min(100, ctx.getMetrics().budget + (done ? 10 : 0))),
      status: done || valid ? 'healthy' : sum > totalBudget ? 'overrun' : 'warning',
      headline: done ? 'Кризис преодолён ✓' : `Пересчёт: ${sum}/${totalBudget} млн ₽`,
      subline: tarpsProtected ? 'Склад укрыт • Настройте статьи' : 'Срочно укройте склад!',
      supplyLevel: tarpsProtected ? 3 : 1,
      tarpsDeployed: tarpsProtected,
    });
  };

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';
    const sum = alloc.materials + alloc.machinery + alloc.admin + alloc.drainage;

    appendModelNote(
      ctx.container,
      `из-за ливня и роста цен на битум статья «Материалы» выросла минимум до ${minMaterials} млн ₽, а на водоотвод нужно от ${minDrainage} млн ₽. Сократите накладные расходы и уложитесь ровно в 100 млн ₽.`
    );

    const status = document.createElement('div');
    status.className = 'choice-meta';
    status.innerHTML = `<span class="tag-pill ${sum === totalBudget ? 'green' : 'red'}">Итого перераспределено: ${sum} / ${totalBudget} млн ₽</span>`;
    ctx.container.appendChild(status);

    const tarpBtn = document.createElement('button');
    tarpBtn.type = 'button';
    tarpBtn.disabled = done || tarpsProtected;
    tarpBtn.className = `choice-card ${tarpsProtected ? 'done' : 'selected'}`;
    tarpBtn.innerHTML = `
      <div class="choice-head">
        <span>🛡️ Экстренное действие: укрыть склад тентом от дождя</span>
        <span class="tag-pill ${tarpsProtected ? 'green' : 'amber'}">${tarpsProtected ? '✓ ВЫПОЛНЕНО' : 'НАЖАТЬ'}</span>
      </div>
    `;
    tarpBtn.addEventListener('click', () => {
      tarpsProtected = true;
      ctx.audio.play('place');
      ctx.world.setRain(false);
      syncCrisis();
      render();
    });
    ctx.container.appendChild(tarpBtn);

    const sliders: { key: keyof typeof alloc; label: string; min: number; max: number; hint: string }[] = [
      { key: 'materials', label: 'Материалы (новая цена)', min: 30, max: 60, hint: `≥ ${minMaterials} млн` },
      { key: 'drainage', label: 'Доп. водоотвод (ливень)', min: 0, max: 25, hint: `≥ ${minDrainage} млн` },
      { key: 'machinery', label: 'Техника и ГСМ', min: 15, max: 35, hint: '≥ 18 млн' },
      { key: 'admin', label: 'Офис и прочие траты (можно урезать)', min: 5, max: 25, hint: '5–17 млн' },
    ];

    for (const s of sliders) {
      const val = alloc[s.key];
      const row = document.createElement('div');
      row.className = 'slider-row';
      row.innerHTML = `
        <div class="slider-top">
          <span>${s.label} (${s.hint})</span>
          <span class="slider-val-label">${val} млн ₽</span>
        </div>
      `;
      const input = document.createElement('input');
      input.type = 'range';
      input.min = String(s.min);
      input.max = String(s.max);
      input.step = '1';
      input.value = String(val);
      input.disabled = done;
      input.addEventListener('input', () => {
        alloc[s.key] = Number(input.value);
        syncCrisis();
        render();
      });
      row.appendChild(input);
      ctx.container.appendChild(row);
    }

    if (!done) {
      addActionButton(ctx.actionsEl, 'УТВЕРДИТЬ АНТИКРИЗИСНЫЙ БЮДЖЕТ', 'btn-primary', () => {
        const okSum = sum === totalBudget;
        const okMat = alloc.materials >= minMaterials;
        const okDrain = alloc.drainage >= minDrainage;
        const okMach = alloc.machinery >= 18;
        if (okSum && okMat && okDrain && okMach && tarpsProtected) {
          done = true;
          syncCrisis();
          const bonus = !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
          const pts = 110 + bonus;
          ctx.audio.play('success');
          ctx.applyDelta({ budget: 10, schedule: 10, quality: 6 }, pts);
          ctx.setSiteStatus({
            stageTitle: 'Штаб стройки • Бюджет спасён!',
            message: 'Средства перераспределены за счёт административной экономии — стройка не остановилась!',
            tone: 'ok',
          });
          setEduFeedback(ctx.feedbackEl, {
            type: 'ok',
            summary: `Антикризисный план утверждён (+${pts} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`,
            why: 'Укрытие склада спасло материалы, а сокращение второстепенных офисных расходов покрыло рост цен без срыва сроков.',
            practice: 'При удорожании ресурсов экономист перебрасывает средства с второстепенных статей и резерва на критически важные работы.',
          });
          render();
        } else {
          ctx.audio.play('warning');
          ctx.applyDelta({ budget: scaledMetricPenalty(ctx, -3) }, -scaledPenalty(ctx, 10));
          const errs: string[] = [];
          if (!tarpsProtected) errs.push('не укрыт склад от дождя');
          if (!okSum) errs.push(`сумма ${sum} млн ≠ 100 млн`);
          if (!okMat) errs.push(`на материалы нужно минимум ${minMaterials} млн`);
          if (!okDrain) errs.push(`на водоотвод нужно минимум ${minDrainage} млн`);
          if (!okMach) errs.push('на технику нужно минимум 18 млн');
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: `План не сбалансирован: ${errs.join(', ')}.`,
            why: 'Нельзя недофинансировать ключевые материалы и технику или превысить общий потолок в 100 млн ₽.',
            practice: 'Сократите административные траты, чтобы усилить производственные статьи.',
          });
        }
      });
    } else {
      addActionButton(ctx.actionsEl, 'ДАЛЕЕ: ТАБЛИЦА ФИНАНСОВ →', 'btn-primary', () => {
        ctx.audio.play('click');
        ctx.onTaskComplete();
      });
    }
  };

  return {
    mount: () => {
      ctx.world.focusCamera('overview');
      ctx.world.setRain(true);
      syncCrisis();
      ctx.setHeader(
        'ЗАДАНИЕ 3 ИЗ 5 • АНТИКРИЗИСНОЕ ПЛАНИРОВАНИЕ',
        'Спаси бюджет при росте цен и ливне',
        'Битум подорожал, а дождь требует срочного водоотвода. Укройте склад и перераспределите статьи в пределах 100 млн ₽.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => `Укройте склад, поставьте Материалы=${minMaterials}–50, Водоотвод=${minDrainage}, Техника=20–24, а Офис снизьте до 10–14, чтобы сумма стала ровно 100.`);
      ctx.setSiteStatus({
        stageTitle: 'Штаб стройки • Чрезвычайная ситуация!',
        message: 'Пошёл ливень и выросли цены на битум! Перебалансируйте бюджет.',
        nextHint: 'Укройте склад и распределите ровно 100 млн ₽.',
        tone: 'warn',
      });
      ctx.showMentor('Урежьте офисные траты, чтобы спасти закупку материалов и защитить стройплощадку от ливня!');
      render();
    },
    forceComplete: () => {
      tarpsProtected = true;
      ctx.world.setRain(false);
      ctx.applyDelta({ budget: 10, schedule: 10, quality: 6 }, 110);
      ctx.onTaskComplete();
    },
    cleanup: () => ctx.world.setRain(false),
  };
}

// ============================================================================
// ЗАДАНИЕ 4: «Управляй финансами» (Интерактивная таблица доходов и расходов)
// ============================================================================
function economyTask4(ctx: TaskContext): TaskController {
  const incomeContract = 120; // mln
  const incomeBonus = 10; // mln if quality & schedule stay high
  const rows: { id: string; name: string; cost: number; minCost: number; desc: string }[] = [
    { id: 'earth', name: 'Земляные работы и дренаж', cost: 22, minCost: 18, desc: 'Мин. норма: 18 млн ₽' },
    { id: 'pavement', name: 'Дорожная одежда и асфальт', cost: 42, minCost: 36, desc: 'Мин. норма: 36 млн ₽' },
    { id: 'bridge', name: 'Мостовые конструкции', cost: 44, minCost: 38, desc: 'Мин. норма: 38 млн ₽' },
    { id: 'logistics', name: 'Логистика и перерасходы', cost: 18, minCost: 8, desc: 'Можно оптимизировать до 8–12 млн' },
    { id: 'overhead', name: 'Непредвиденные издержки', cost: 12, minCost: 6, desc: 'Можно сократить до 6–8 млн' },
  ];

  let done = false;
  const targetMargin = ctx.difficulty === 'expert' ? 8 : 4;

  const calcTotals = () => {
    const totalExp = rows.reduce((s, r) => s + r.cost, 0);
    const totalInc = incomeContract + incomeBonus;
    const balance = totalInc - totalExp;
    const allAboveMin = rows.every((r) => r.cost >= r.minCost);
    return { totalExp, totalInc, balance, allAboveMin };
  };

  const syncTable3D = () => {
    const { balance, allAboveMin } = calcTotals();
    ctx.world.setEconomyState({
      budgetPct: Math.max(20, Math.min(100, 65 + balance * 2)),
      status: balance >= targetMargin && allAboveMin ? 'healthy' : balance < 0 ? 'overrun' : 'warning',
      headline: `Баланс: ${balance >= 0 ? '+' : ''}${balance} млн ₽`,
      subline: balance >= targetMargin ? 'Проект рентабелен ✓' : `Цель: +${targetMargin} млн ₽`,
      supplyLevel: 3,
    });
  };

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';
    const { totalExp, totalInc, balance, allAboveMin } = calcTotals();

    const table = document.createElement('div');
    table.className = 'ledger-table';
    table.innerHTML = `
      <div class="ledger-summary">
        <span>Доходы: <strong style="color:#34d399">${totalInc} млн ₽</strong></span>
        <span>Расходы: <strong style="color:#fbbf24">${totalExp} млн ₽</strong></span>
        <span>Сальдо: <strong style="color:${balance >= targetMargin ? '#34d399' : '#fb7185'}">${balance >= 0 ? '+' : ''}${balance} млн ₽</strong></span>
      </div>
    `;

    for (const r of rows) {
      const below = r.cost < r.minCost;
      const line = document.createElement('div');
      line.className = 'ledger-row';
      line.innerHTML = `
        <div class="ledger-info">
          <strong>${r.name}</strong>
          <small style="color:${below ? '#fb7185' : '#94a3b8'}">${r.desc}</small>
        </div>
        <div class="ledger-controls">
          <button type="button" class="btn-chip ledger-minus" ${done || r.cost <= 4 ? 'disabled' : ''}>−2</button>
          <span class="ledger-val" style="color:${below ? '#fb7185' : '#ffffff'}">${r.cost} млн</span>
          <button type="button" class="btn-chip ledger-plus" ${done || r.cost >= 52 ? 'disabled' : ''}>+2</button>
        </div>
      `;
      line.querySelector('.ledger-minus')?.addEventListener('click', () => {
        r.cost -= 2;
        ctx.audio.play('click');
        syncTable3D();
        render();
      });
      line.querySelector('.ledger-plus')?.addEventListener('click', () => {
        r.cost += 2;
        ctx.audio.play('click');
        syncTable3D();
        render();
      });
      table.appendChild(line);
    }
    ctx.container.appendChild(table);

    if (!done) {
      addActionButton(ctx.actionsEl, 'ЗАФИКСИРОВАТЬ ФИНАНСОВЫЙ БАЛАНС', 'btn-primary', () => {
        if (balance >= targetMargin && allAboveMin) {
          done = true;
          const bonus = !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
          const pts = 100 + bonus;
          ctx.audio.play('success');
          ctx.applyDelta({ budget: 12, quality: 6, reliability: 6 }, pts);
          syncTable3D();
          ctx.setSiteStatus({
            stageTitle: 'Финансы сбалансированы!',
            message: `Чистая экономия проекта составила +${balance} млн ₽ без ущерба для качества строительства.`,
            nextHint: 'Переходите к составлению итогового финансового отчёта.',
            tone: 'ok',
          });
          setEduFeedback(ctx.feedbackEl, {
            type: 'ok',
            summary: `Баланс доходов и расходов сведён (+${pts} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`,
            why: `Сократив непроизводственные издержки на логистику и прочие траты, вы получили положительное сальдо +${balance} млн ₽ при полном финансировании стройки.`,
            practice: 'Управленческий учёт (БДР) позволяет экономисту видеть финансовый результат объекта в реальном времени.',
          });
          render();
        } else {
          ctx.audio.play('warning');
          ctx.applyDelta({ budget: scaledMetricPenalty(ctx, -3) }, -scaledPenalty(ctx, 10));
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: `Баланс не принят: сальдо ${balance} млн ₽ (цель ≥ +${targetMargin} млн ₽, и ни одна статья не должна упасть ниже минимума).`,
            why: 'Экономить нужно за счёт оптимизации логистики и издержек, а не за счёт бетона или асфальта.',
            practice: 'Снижение затрат ниже технологического минимума вызывает брак и штрафы.',
          });
        }
      });
    } else {
      addActionButton(ctx.actionsEl, 'ДАЛЕЕ: ФИНАНСОВЫЙ ОТЧЁТ →', 'btn-primary', () => {
        ctx.audio.play('click');
        ctx.onTaskComplete();
      });
    }
  };

  return {
    mount: () => {
      ctx.world.focusCamera('depot');
      syncTable3D();
      ctx.setHeader(
        'ЗАДАНИЕ 4 ИЗ 5 • УПРАВЛЕНИЕ ФИНАНСАМИ',
        'Управляй таблицей доходов и расходов',
        `Оптимизируйте статьи расходов кнопками ±2 млн ₽ так, чтобы сальдо стало ≥ +${targetMargin} млн ₽, не опуская статьи ниже минимальной нормы.`
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => 'Снизьте «Логистика и перерасходы» до 10–12 млн и «Непредвиденные издержки» до 6–8 млн — этого хватит для положительного баланса!');
      ctx.setSiteStatus({
        stageTitle: 'Финансовый штаб • Дефицит бюджета',
        message: 'Текущие расходы превышают доходы! Скорректируйте таблицу расходов.',
        nextHint: `Добейтесь сальдо ≥ +${targetMargin} млн ₽.`,
        tone: 'warn',
      });
      ctx.showMentor('Управляйте расходами с умом: не режьте основные строительные работы ниже нормы!');
      render();
    },
    forceComplete: () => {
      rows[3].cost = 10;
      rows[4].cost = 6;
      syncTable3D();
      ctx.applyDelta({ budget: 12, quality: 6, reliability: 6 }, 100);
      ctx.onTaskComplete();
    },
  };
}

// ============================================================================
// ЗАДАНИЕ 5: «Финансовый отчёт» (Итоговый отчёт и оценка эффективности)
// ============================================================================
function economyTask5(ctx: TaskContext): TaskController {
  let selectedConclusion = '';
  let done = false;

  const conclusions = [
    {
      id: 'overspend',
      title: 'Проект убыточен, бюджет исчерпан',
      desc: 'Зафиксировать перерасход и запросить дотацию.',
      ok: false,
      why: 'На самом деле вы выявили переплату в накладных (378 тыс. ₽), спасли склад от ливня и вывели бюджет в профицит!',
    },
    {
      id: 'optimal',
      title: 'Высокая эффективность: экономия + профицит баланса',
      desc: 'Госконтракт выполнен в лимите сметы, накладные проверены, резерв сработал.',
      ok: true,
      why: 'Все финансовые показатели проекта положительны: закупка по ГОСТ в лимите, аудит без переплат и положительное сальдо.',
    },
    {
      id: 'freeze',
      title: 'Заморозить финальное финансирование объекта',
      desc: 'Остановить расчёты с подрядчиками до следующего года.',
      ok: false,
      why: 'Заморозка расчётов сорвёт открытие готовой магистрали.',
    },
  ];

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';
    const metrics = ctx.getMetrics();
    const effPct = Math.round((metrics.budget * 0.45 + metrics.quality * 0.25 + metrics.schedule * 0.3));

    const summaryCard = document.createElement('div');
    summaryCard.className = 'invoice-sheet';
    summaryCard.innerHTML = `
      <div class="invoice-header"><span>📊 СВОДНЫЙ ФИНАНСОВЫЙ ОТЧЁТ</span><span class="tag-pill green">Эффективность: ${effPct}%</span></div>
      <div class="choice-meta" style="padding:4px 2px;">
        <span>✓ Закупка: в пределах лимита</span>
        <span>✓ Аудит накладных: −378 тыс. ₽ приписок</span>
        <span>✓ Бюджет: ${metrics.budget}%</span>
        <span>✓ Сроки: ${metrics.schedule}%</span>
      </div>
    `;
    ctx.container.appendChild(summaryCard);

    const list = document.createElement('div');
    list.className = 'choice-list';
    for (const c of conclusions) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.disabled = done;
      btn.className = `choice-card ${selectedConclusion === c.id ? 'selected' : ''} ${done && c.ok ? 'done' : ''}`;
      btn.innerHTML = `
        <div class="choice-head"><span>${c.title}</span></div>
        <div class="choice-meta"><span>${c.desc}</span></div>
      `;
      btn.addEventListener('click', () => {
        if (done) return;
        ctx.audio.play('click');
        selectedConclusion = c.id;
        render();
      });
      list.appendChild(btn);
    }
    ctx.container.appendChild(list);

    if (!done) {
      addActionButton(ctx.actionsEl, 'ПОДПИСАТЬ ФИНАНСОВЫЙ ОТЧЁТ', 'btn-primary', () => {
        const picked = conclusions.find((x) => x.id === selectedConclusion);
        if (!picked) {
          ctx.audio.play('warning');
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: 'Выберите итоговый вывод для подписания отчёта.',
            why: 'Финансовый отчёт должен содержать обоснованную оценку эффективности проекта.',
            practice: 'Главный бухгалтер и экономист подписывают сводный баланс перед сдачей объекта.',
          });
          return;
        }
        if (picked.ok) {
          done = true;
          const bonus = !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
          const pts = 100 + bonus;
          ctx.audio.play('success');
          ctx.applyDelta({ budget: 10, quality: 6, schedule: 6 }, pts);
          ctx.world.setEconomyState({
            budgetPct: 95,
            status: 'healthy',
            headline: `ОТЧЁТ СДАН • ОЦЕНКА ${effPct >= 80 ? 'A+' : 'A'}`,
            subline: 'Финансирование закрыто без долгов',
            supplyLevel: 3,
          });
          ctx.setSiteStatus({
            stageTitle: 'Финансовый отчёт подписан!',
            message: `Эффективность управления средствами: ${effPct}%. Магистраль полностью профинансирована!`,
            tone: 'ok',
          });
          setEduFeedback(ctx.feedbackEl, {
            type: 'ok',
            summary: `Итоговый отчёт принят (+${pts} очков${bonus > 0 ? `, бонус +${bonus}` : ''})! Оценка эффективности: ${effPct >= 80 ? 'Отлично (A+)' : 'Хорошо (A)'}.`,
            why: picked.why,
            practice: 'Сводный финансовый отчёт завершает строительный цикл и подтверждает целевое использование каждого рубля.',
          });
          render();
        } else {
          ctx.audio.play('warning');
          ctx.applyDelta({ budget: scaledMetricPenalty(ctx, -3) }, -scaledPenalty(ctx, 10));
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: 'Вывод не соответствует фактическим результатам стройки!',
            why: picked.why,
            practice: 'Отчёт должен точно отражать реальные цифры аудита и баланса.',
          });
        }
      });
    } else {
      addActionButton(ctx.actionsEl, 'ЗАВЕРШИТЬ МИССИЮ ЭКОНОМИСТА →', 'btn-primary', () => {
        ctx.audio.play('click');
        ctx.onTaskComplete();
      });
    }
  };

  return {
    mount: () => {
      ctx.world.focusCamera('depot');
      ctx.setHeader(
        'ЗАДАНИЕ 5 ИЗ 5 • ИТОГОВЫЙ ОТЧЁТ',
        'Составь финансовый отчёт проекта',
        'Оцените итоговые результаты сметы, аудита и баланса и подпишите финансовый отчёт.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => 'Так как все сметы сведены с экономией, а нарушения в накладных устранены — выберите вывод «Высокая эффективность: экономия + профицит баланса».');
      ctx.setSiteStatus({
        stageTitle: 'Штаб стройки • Закрытие отчёта',
        message: 'Подведены итоги закупок, проверки накладных и антикризисного бюджета.',
        nextHint: 'Выберите верное заключение и подпишите отчёт.',
        tone: 'info',
      });
      ctx.showMentor('Итоговый отчёт подводит черту под работой экономиста-бухгалтера и даёт оценку проекту.');
      render();
    },
    forceComplete: () => {
      selectedConclusion = 'optimal';
      ctx.applyDelta({ budget: 10, quality: 6, schedule: 6 }, 100);
      ctx.onTaskComplete();
    },
  };
}

export const ECONOMY_TASKS = [economyTask1, economyTask2, economyTask3, economyTask4, economyTask5];
