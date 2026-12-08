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
  const isBeg = ctx.difficulty === 'beginner';
  const isExp = ctx.difficulty === 'expert';
  const budgetLimit = isBeg ? 2_650_000 : isExp ? 4_350_000 : 4_100_000;
  const maxAllowedDays = isExp ? 3 : 5;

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

  const allLots: MaterialLot[] = [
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
    {
      id: 'safety',
      title: '4. Барьерные ограждения и знаки',
      volume: '1 комплект',
      selectedId: 's_slow',
      offers: [
        { id: 's_cheap', name: '«МеталлСтрой»', total: 420_000, days: 2, gost: false, note: 'Без оцинковки ГОСТ' },
        { id: 's_slow', name: '«ЮгБарьер»', total: 510_000, days: 5, gost: true, note: 'ГОСТ 100%, но 5 дней' },
        { id: 's_mid', name: '«АвтодорЗнак»', total: 560_000, days: 3, gost: true, note: 'ГОСТ 100%, 3 дня' },
      ],
    },
  ];

  const lots: MaterialLot[] = isBeg ? allLots.slice(0, 2) : isExp ? allLots : allLots.slice(0, 3);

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
    const status = done ? 'healthy' : over ? 'overrun' : !allGost || maxDays > maxAllowedDays ? 'warning' : 'healthy';
    ctx.world.setEconomyState({
      budgetPct: Math.max(20, Math.min(100, Math.round((budgetLimit / Math.max(totalSum, 1)) * 78))),
      status,
      headline: `${(totalSum / 1_000_000).toFixed(2)} / ${(budgetLimit / 1_000_000).toFixed(2)} млн ₽`,
      subline: !allGost ? 'Есть поставка ниже ГОСТ!' : maxDays > maxAllowedDays ? `Доставка ${maxDays} дн. (> ${maxAllowedDays})` : `Срок ${maxDays} дн. • ГОСТ`,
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
      `подберите поставщиков по ${lots.length} позициям так, чтобы уложиться в бюджет, срок до ${maxAllowedDays} дней и стандарт ГОСТ.`
    );

    const bar = document.createElement('div');
    bar.className = 'choice-meta';
    bar.innerHTML = `
      <span class="tag-pill ${inBudget ? 'green' : 'red'}">Сумма: ${totalSum.toLocaleString('ru-RU')} ₽ (лимит ${budgetLimit.toLocaleString('ru-RU')} ₽)</span>
      <span class="tag-pill ${maxDays <= maxAllowedDays && allGost ? 'green' : 'amber'}">Срок: ${maxDays} дн. (≤ ${maxAllowedDays}) • ${allGost ? 'ГОСТ ✓' : 'Есть риск ГОСТ ⚠'}</span>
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
        if (inBudget && maxDays <= maxAllowedDays && allGost) {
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
          if (maxDays > maxAllowedDays) issues.push(`срок доставки ${maxDays} дн. срывает график (> ${maxAllowedDays} дн.)`);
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
        isBeg
          ? 'Закупка базовых материалов (2 лота)'
          : isExp
            ? 'Тендер на 4 лота в сжатый срок (≤ 3 дн.)'
            : 'Закупи материалы при ограниченном бюджете',
        `Выберите поставщиков по ${lots.length} позициям в пределах лимита ${budgetLimit.toLocaleString('ru-RU')} ₽, сроком до ${maxAllowedDays} дней и строго по ГОСТ.`
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() =>
        isBeg
          ? 'Оптимальный выбор: «ДонЩебень» (850 тыс.) и АО «ДонАсфальт» (1 560 тыс.) = 2 410 000 ₽.'
          : isExp
            ? 'Выберите по ГОСТ и ≤3 дн.: «ДонЩебень» (850), «ДонАсфальт» (1 560), «РостовЖБИ» (1 350) и «АвтодорЗнак» (560) = 4 320 000 ₽.'
            : 'Оптимальный баланс цены и ГОСТа: «ДонЩебень» (850 тыс.), АО «ДонАсфальт» (1 560 тыс.) и «РостовЖБИ» (1 350 тыс.) = 3 760 000 ₽.'
      );
      syncHQ();
      ctx.setSiteStatus({
        stageTitle: 'Штаб стройки • Тендер на материалы',
        message: `Перед вами заявки поставщиков по ${lots.length} лотам.`,
        nextHint: 'Выберите оптимальные предложения по каждому лоту.',
        tone: 'info',
      });
      ctx.showMentor('Дешёвые материалы без ГОСТа обходятся дороже из-за переделок. Ищите золотую середину!');
      render();
    },
    forceComplete: () => {
      lots.forEach((l) => {
        const mid = l.offers.find((o) => o.id.endsWith('_mid')) ?? l.offers[1];
        l.selectedId = mid.id;
      });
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
  const isBeg = ctx.difficulty === 'beginner';
  const isExp = ctx.difficulty === 'expert';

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

  const specialistLines: InvoiceLine[] = [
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

  const expertLines: InvoiceLine[] = [
    {
      id: 'einv1',
      doc: 'ТТН №210',
      item: 'Арматура А500С для опор',
      calc: '15 т × 68 000 ₽',
      total: '1 020 000 ₽',
      isError: false,
      why: '15 × 68 000 = 1 020 000 ₽ — полностью соответствует спецификации.',
      flagged: false,
    },
    {
      id: 'einv2',
      doc: 'ТТН №211',
      item: 'Смесь ЩМА-20 (с НДС)',
      calc: '120 т × 5 400 ₽',
      total: '718 000 ₽',
      isError: true,
      why: 'Ошибка умножения: 120 × 5 400 = 648 000 ₽, а выставлено 718 000 ₽ (+70 000 ₽ приписка)!',
      flagged: false,
    },
    {
      id: 'einv3',
      doc: 'КС-2 №18',
      item: 'Монтаж балок краном (по акту 3 смены)',
      calc: '5 смен × 48 000 ₽',
      total: '240 000 ₽',
      isError: true,
      why: 'В табеле и акте подтверждено только 3 смены, а в расчёт включено 5 смен (+96 000 ₽ завышение)!',
      flagged: false,
    },
    {
      id: 'einv4',
      doc: 'ТТН №213',
      item: 'Геотекстиль дорнит 300',
      calc: '2 500 м² × 140 ₽',
      total: '350 000 ₽',
      isError: false,
      why: '2 500 × 140 = 350 000 ₽ — расчёт точен.',
      flagged: false,
    },
    {
      id: 'einv5',
      doc: 'ТТН №214',
      item: 'Битум БНД 60/90 (партия №4)',
      calc: '12 т × 42 000 ₽',
      total: '504 000 ₽',
      isError: false,
      why: '12 × 42 000 = 504 000 ₽ — партия подтверждена паспортом.',
      flagged: false,
    },
    {
      id: 'einv6',
      doc: 'ТТН №214-Д',
      item: 'Битум БНД 60/90 (партия №4, копия)',
      calc: '12 т × 42 000 ₽',
      total: '504 000 ₽',
      isError: true,
      why: 'Повторное предъявление ТТН №214 на ту же партию битума — риск двойной оплаты 504 000 ₽!',
      flagged: false,
    },
  ];

  const lines: InvoiceLine[] = isBeg ? specialistLines.slice(0, 4) : isExp ? expertLines : specialistLines;
  const targetErrors = lines.filter((l) => l.isError).length;
  const savedLabel = isBeg ? '328 000 ₽' : isExp ? '670 000 ₽' : '378 000 ₽';

  const syncAudit = () => {
    const fixed = lines.filter((l) => l.isError && l.flagged).length;
    ctx.world.setEconomyState({
      budgetPct: ctx.getMetrics().budget,
      status: fixed === targetErrors ? 'healthy' : fixed === 0 ? 'overrun' : 'warning',
      headline: fixed === targetErrors ? 'Накладные проверены ✓' : `Найдено ошибок: ${fixed}/${targetErrors}`,
      subline: fixed === targetErrors ? `Сэкономлено ${savedLabel}` : 'Сверьте строки ТТН и КС-2',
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
          const basePts = isBeg ? 50 : 35;
          ctx.applyDelta({ budget: 5, quality: 3 }, basePts + bonus);
          ctx.setSiteStatus({
            stageTitle: isAll ? 'Аудит накладных завершён!' : `Аудит документов • ${nowFound}/${targetErrors}`,
            message: isAll
              ? `Все ${targetErrors} ошибки в накладных выявлены — переплата ${savedLabel} предотвращена.`
              : `Отмечено нарушение в документе ${l.doc}.`,
            tone: isAll ? 'ok' : 'info',
          });
          setEduFeedback(ctx.feedbackEl, {
            type: 'ok',
            summary: isAll
              ? `Все ${targetErrors} нарушения в накладных выявлены (+${basePts + bonus} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`
              : `Найдено нарушение в ${l.doc} (${nowFound}/${targetErrors}, +${basePts} очков).`,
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
        isBeg ? 'Найди 2 ошибки в накладных' : isExp ? 'Ревизия реестра КС-2 и ТТН (усложнённый)' : 'Проверь строительные накладные',
        `Изучите реестр накладных ТТН и актов КС-2 и нажмите на ${targetErrors} строки с ошибками расчёта или дубликатами.`
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() =>
        isBeg
          ? 'Ошибки в ТТН №105 (100×7500 ≠ 950000) и в дубликате КС-2 №12-Д.'
          : isExp
            ? 'Проверьте ТТН №211 (120×5400=648 тыс.), КС-2 №18 (3 смены вместо 5) и дубликат ТТН №214-Д.'
            : 'Проверьте умножение (количество × цену) в ТТН №105, ТТН №109 и сравните КС-2 №12 с №12-Д.'
      );
      ctx.setSiteStatus({
        stageTitle: 'Штаб стройки • Проверка накладных',
        message: 'В штаб поступил реестр актов и накладных. Красный индикатор сигнализирует о переплате.',
        nextHint: `Найдите ${targetErrors} ошибочные строки в документе.`,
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
  const isBeg = ctx.difficulty === 'beginner';
  const isExp = ctx.difficulty === 'expert';

  const totalBudget = isBeg ? 110 : 100;
  const minMaterials = isExp ? 50 : isBeg ? 42 : 45;
  const minDrainage = isExp ? 12 : isBeg ? 8 : 10;
  const minMachinery = isExp ? 20 : 18;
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
      alloc.machinery >= minMachinery &&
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
      `из-за ливня и роста цен статья «Материалы» выросла минимум до ${minMaterials} млн ₽, водоотвод — от ${minDrainage} млн ₽, техника — от ${minMachinery} млн ₽. Уложитесь ровно в ${totalBudget} млн ₽.`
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
      { key: 'machinery', label: 'Техника и ГСМ', min: 15, max: 35, hint: `≥ ${minMachinery} млн` },
      { key: 'admin', label: 'Офис и прочие траты (можно урезать)', min: 5, max: 25, hint: 'остаток' },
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
        const okMach = alloc.machinery >= minMachinery;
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
          if (!okSum) errs.push(`сумма ${sum} млн ≠ ${totalBudget} млн`);
          if (!okMat) errs.push(`на материалы нужно минимум ${minMaterials} млн`);
          if (!okDrain) errs.push(`на водоотвод нужно минимум ${minDrainage} млн`);
          if (!okMach) errs.push(`на технику нужно минимум ${minMachinery} млн`);
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: `План не сбалансирован: ${errs.join(', ')}.`,
            why: `Нельзя недофинансировать ключевые материалы и технику или превысить общий потолок в ${totalBudget} млн ₽.`,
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
        isBeg
          ? 'Перераспредели бюджет после дождя (110 млн ₽)'
          : isExp
            ? 'Двойной шок цен и ливень (100 млн ₽)'
            : 'Спаси бюджет при росте цен и ливне',
        `Битум подорожал, а дождь требует срочного водоотвода. Укройте склад и перераспределите статьи в пределах ${totalBudget} млн ₽.`
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => `Укройте склад, поставьте Материалы=${minMaterials}, Водоотвод=${minDrainage}, Техника=${minMachinery}, а Офис=${totalBudget - minMaterials - minDrainage - minMachinery} млн ₽.`);
      ctx.setSiteStatus({
        stageTitle: 'Штаб стройки • Чрезвычайная ситуация!',
        message: 'Пошёл ливень и выросли цены на битум! Перебалансируйте бюджет.',
        nextHint: `Укройте склад и распределите ровно ${totalBudget} млн ₽.`,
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
  const isBeg = ctx.difficulty === 'beginner';
  const isExp = ctx.difficulty === 'expert';

  const incomeContract = isBeg ? 125 : isExp ? 120 : 120;
  const incomeBonus = isExp ? 6 : 10;
  const rows: { id: string; name: string; cost: number; minCost: number; desc: string }[] = [
    { id: 'earth', name: 'Земляные работы и дренаж', cost: 22, minCost: 18, desc: 'Мин. норма: 18 млн ₽' },
    { id: 'pavement', name: 'Дорожная одежда и асфальт', cost: 42, minCost: 36, desc: 'Мин. норма: 36 млн ₽' },
    { id: 'bridge', name: 'Мостовые конструкции', cost: 44, minCost: 38, desc: 'Мин. норма: 38 млн ₽' },
    { id: 'logistics', name: 'Логистика и перерасходы', cost: 18, minCost: 8, desc: 'Можно оптимизировать до 8–12 млн' },
    { id: 'overhead', name: 'Непредвиденные издержки', cost: 12, minCost: 6, desc: 'Можно сократить до 6–8 млн' },
  ];

  let done = false;
  const targetMargin = isExp ? 8 : isBeg ? 2 : 4;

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
            why: `Сократив непроизводственные издержки, вы получили положительное сальдо +${balance} млн ₽ при полном финансировании стройки.`,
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
        isBeg
          ? 'Сведи базовый бюджет проекта (+2 млн ₽)'
          : isExp
            ? 'Жёсткий баланс при сниженной выручке'
            : 'Управляй таблицей доходов и расходов',
        `Оптимизируйте статьи расходов кнопками ±2 млн ₽ так, чтобы сальдо стало ≥ +${targetMargin} млн ₽, не опуская статьи ниже минимальной нормы.`
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() =>
        isExp
          ? 'Снизьте логистику до 8 млн, непредвиденные до 6 млн, земляные до 18 млн и дорожную одежду до 40 млн — выйдете на сальдо ≥ +8 млн!'
          : 'Снизьте «Логистика и перерасходы» до 10–12 млн и «Непредвиденные издержки» до 6–8 млн — этого хватит для положительного баланса!'
      );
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
      rows[0].cost = 18;
      rows[1].cost = 40;
      rows[3].cost = 8;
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
  const isBeg = ctx.difficulty === 'beginner';
  const isExp = ctx.difficulty === 'expert';
  const savedAudit = isBeg ? '328 тыс. ₽' : isExp ? '670 тыс. ₽' : '378 тыс. ₽';

  let selectedConclusion = '';
  let done = false;

  const conclusions = isBeg
    ? [
        {
          id: 'overspend',
          title: 'Проект убыточен, бюджет исчерпан',
          desc: 'Зафиксировать перерасход и запросить дополнительное финансирование.',
          ok: false,
          why: `На самом деле вы выявили переплату в накладных (${savedAudit}), спасли склад от ливня и вывели бюджет в плюс!`,
        },
        {
          id: 'optimal',
          title: 'Высокая эффективность: экономия + положительный баланс',
          desc: 'Смета выполнена без перерасхода, накладные проверены, объект готов.',
          ok: true,
          why: 'Все финансовые показатели проекта положительны: закупка по ГОСТ в лимите, аудит без переплат и положительное сальдо.',
        },
      ]
    : isExp
      ? [
          {
            id: 'overspend',
            title: 'Зафиксировать дефицит и запросить дотацию из резерва',
            desc: 'Списать перерасход по смете на внешнюю инфляцию.',
            ok: false,
            why: `По итогам аудита (${savedAudit} экономии) и баланса БДР проект вышел в уверенный профицит — дотация не нужна!`,
          },
          {
            id: 'bonus_trap',
            title: 'Выплатить весь профицит в премии до закрытия гарантийных обязательств',
            desc: 'Распределить экономию немедленно, не формируя гарантийный фонд.',
            ok: false,
            why: 'По госконтракту I категории часть профицита обязана остаться в гарантийном резерве до завершения приёмки КС-3.',
          },
          {
            id: 'optimal',
            title: 'Подтвердить целевое исполнение сметы, зарезервировать гарантийный фонд и закрыть КС-3',
            desc: 'Закупка по ГОСТ в 3-дневный срок, аудит −670 тыс. ₽ и маржа ≥ +8 млн ₽.',
            ok: true,
            why: 'Грамотное закрытие госконтракта подтверждает целевое расходование средств и страхует гарантийный период.',
          },
          {
            id: 'freeze',
            title: 'Заморозить финальные расчёты с поставщиками до следующего квартала',
            desc: 'Приостановить оплату подтверждённых актов КС-2.',
            ok: false,
            why: 'Задержка оплаты по проверенным актам повлечёт неустойки и сорвёт ввод магистрали.',
          },
        ]
      : [
          {
            id: 'overspend',
            title: 'Проект убыточен, бюджет исчерпан',
            desc: 'Зафиксировать перерасход и запросить дотацию.',
            ok: false,
            why: `На самом деле вы выявили переплату в накладных (${savedAudit}), спасли склад от ливня и вывели бюджет в профицит!`,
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
        <span>✓ Аудит накладных: −${savedAudit} приписок</span>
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
        isBeg
          ? 'Подпиши итоговый отчёт по смете'
          : isExp
            ? 'Защити отчёт КС-3 перед заказчиком'
            : 'Составь финансовый отчёт проекта',
        'Оцените итоговые результаты сметы, аудита и баланса и подпишите финансовый отчёт.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() =>
        isExp
          ? 'Выберите «Подтвердить целевое исполнение сметы, зарезервировать гарантийный фонд и закрыть КС-3» — премии без гарантийного резерва рискованны.'
          : 'Так как все сметы сведены с экономией, а нарушения в накладных устранены — выберите вывод о высокой эффективности и положительном балансе.'
      );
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
