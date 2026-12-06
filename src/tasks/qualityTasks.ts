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
// ЗАДАНИЕ 1: «Осмотри объект» (Инспекционная лупа по 3D-сцене и поиск дефектов)
// ============================================================================
function qualityTask1(ctx: TaskContext): TaskController {
  interface VisibleDefect {
    id: string;
    label: string;
    pos: [number, number, number];
    desc: string;
    why: string;
    found: boolean;
  }

  const defects: VisibleDefect[] = [
    {
      id: 'qdef_0',
      label: 'Трещина покрытия на подъезде',
      pos: [-11.5, 1.35, 1.0],
      desc: 'Раскрытая поперечная трещина в асфальте западного подъезда.',
      why: 'Через открытую трещину вода попадает в основание и при замерзании разрушает дорогу.',
      found: false,
    },
    {
      id: 'qdef_1',
      label: 'Перекос барьерного ограждения моста',
      pos: [0.5, 2.65, 2.55],
      desc: 'Недостаточно затянуты анкеры перильной секции моста.',
      why: 'Ослабленное ограждение опасно для транспорта и пешеходов на высоте.',
      found: false,
    },
    {
      id: 'qdef_2',
      label: 'Неуплотнённая обочина справа',
      pos: [14.0, 0.45, -2.5],
      desc: 'Кромка обочины рыхлая и осыпается под весом колёс.',
      why: 'Неуплотнённая обочина приводит к обламыванию края асфальтобетонного полотна.',
      found: false,
    },
  ];

  const loupeEl = document.getElementById('inspection-loupe');
  const loupeLabel = document.getElementById('loupe-status-text');
  let loupeNx = 0.5;
  let loupeNy = 0.5;
  let hoveredId: string | null = null;

  const updateLoupeMatch = () => {
    if (!loupeEl || !loupeLabel) return;
    let closest: { id: string; dist: number; label: string } | null = null;
    for (const d of defects) {
      if (d.found) continue;
      const proj = ctx.world.projectWorldToNormalized(d.pos);
      if (!proj.visible) continue;
      const dist = Math.hypot(proj.x - loupeNx, proj.y - loupeNy);
      if (dist < 0.14 && (!closest || dist < closest.dist)) {
        closest = { id: d.id, dist, label: d.label };
      }
    }
    hoveredId = closest?.id ?? null;
    loupeEl.classList.toggle('locked', Boolean(hoveredId));
    loupeLabel.textContent = hoveredId
      ? `🔍 ОБНАРУЖЕНО: ${closest!.label}`
      : 'Водите лупой по 3D-сцене, чтобы найти дефекты';
  };

  const onCanvasPointerMove = (e: PointerEvent) => {
    const canvas = document.getElementById('game-canvas');
    if (!canvas || !loupeEl) return;
    const rect = canvas.getBoundingClientRect();
    loupeNx = (e.clientX - rect.left) / Math.max(rect.width, 1);
    loupeNy = (e.clientY - rect.top) / Math.max(rect.height, 1);
    loupeEl.style.left = `${e.clientX}px`;
    loupeEl.style.top = `${e.clientY}px`;
    updateLoupeMatch();
  };

  const onCanvasPointerDown = (e: PointerEvent) => {
    onCanvasPointerMove(e);
    if (hoveredId) {
      flagDefect(hoveredId);
    }
  };

  const sync3D = () => {
    ctx.world.setQualityState({
      mode: 'defects',
      defectsFixed: defects.map((d) => d.found),
    });
    ctx.world.setHotspots(
      defects.map((d) => ({
        id: d.id,
        label: d.label,
        position: d.pos,
        color: 0xf43f5e,
        resolved: d.found,
      })),
      (id) => flagDefect(id)
    );
  };

  const flagDefect = (id: string) => {
    const d = defects.find((x) => x.id === id);
    if (!d || d.found) return;
    d.found = true;
    const count = defects.filter((x) => x.found).length;
    const allDone = count === defects.length;
    sync3D();
    updateLoupeMatch();
    if (allDone && loupeEl) {
      loupeEl.classList.add('hidden');
    }
    ctx.audio.play(allDone ? 'success' : 'place');
    const bonus = allDone && !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
    ctx.applyDelta({ quality: 5, reliability: 4 }, 35 + bonus);

    ctx.setSiteStatus({
      stageTitle: allDone ? 'Осмотр объекта завершён!' : `Осмотр лупой • Найдено ${count}/${defects.length}`,
      message: allDone
        ? 'Все видимые дефекты найдены, отмечены и переданы в ремонтную ведомость.'
        : `Зафиксирован дефект: «${d.label}».`,
      tone: allDone ? 'ok' : 'info',
    });

    setEduFeedback(ctx.feedbackEl, {
      type: 'ok',
      summary: allDone
        ? `Все ${defects.length} дефекта обнаружены (+${35 + bonus} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`
        : `Найден дефект «${d.label}» (${count}/${defects.length}, +35 очков).`,
      why: d.why,
      practice: 'Визуальный осмотр — первый этап технического надзора до начала лабораторных и инструментальных замеров.',
    });
    render();
  };

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';
    const count = defects.filter((x) => x.found).length;

    appendModelNote(
      ctx.container,
      'двигайте курсор/палец по 3D-площадке, наводя инспекционную лупу на красные зоны, и нажимайте на найденный дефект.'
    );

    const list = document.createElement('div');
    list.className = 'choice-list';
    for (const d of defects) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `choice-card ${d.found ? 'done' : ''}`;
      btn.innerHTML = `
        <div class="choice-head">
          <span>🔍 ${d.label}</span>
          <span class="tag-pill ${d.found ? 'green' : 'red'}">${d.found ? '✓ ЗАФИКСИРОВАН' : 'НАЙТИ НА СЦЕНЕ'}</span>
        </div>
        <div class="choice-meta"><span>${d.desc}</span></div>
      `;
      btn.addEventListener('click', () => flagDefect(d.id));
      list.appendChild(btn);
    }
    ctx.container.appendChild(list);

    if (count === defects.length) {
      addActionButton(ctx.actionsEl, 'ДАЛЕЕ: ЛАБОРАТОРНЫЕ ИСПЫТАНИЯ →', 'btn-primary', () => {
        ctx.audio.play('click');
        ctx.onTaskComplete();
      });
    }
  };

  return {
    mount: () => {
      ctx.world.setBridgeTaskMode('complete', { style: 'arch', stage: 4 });
      ctx.world.setRoadConstructionStage(6, { compacted: true });
      ctx.world.setRoadEquipment({ markings: true, signs: true, guardrails: true, lights: true });
      ctx.world.setTrafficEnabled(false);
      ctx.world.focusCamera('inspect');
      sync3D();
      if (loupeEl) {
        loupeEl.classList.remove('hidden');
        loupeEl.style.left = '45%';
        loupeEl.style.top = '45%';
      }
      window.addEventListener('pointermove', onCanvasPointerMove);
      document.getElementById('game-canvas')?.addEventListener('pointerdown', onCanvasPointerDown);
      ctx.setHeader(
        'ЗАДАНИЕ 1 ИЗ 5 • ВИЗУАЛЬНЫЙ ОСМОТР',
        'Осмотри строительный объект',
        'Перемещайте инспекционную лупу по 3D-сцене, находите 3 видимых дефекта и фиксируйте их нажатием.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => 'Ищите красные маяки на 3D-макете: 1) подъезд слева от моста, 2) перила на самом мосту, 3) правая обочина дороги.');
      ctx.setSiteStatus({
        stageTitle: 'Инспекция объекта • Поиск дефектов',
        message: 'На площадке обнаружены следы нарушений. Наведите лупу и нажмите на 3 красные зоны.',
        nextHint: 'Зафиксируйте все 3 дефекта.',
        tone: 'warn',
      });
      ctx.showMentor('Осмотрите 3D-дорогу и мост с помощью инспекционной лупы — ни одна трещина не должна остаться незамеченной!');
      render();
    },
    forceComplete: () => {
      defects.forEach((d) => (d.found = true));
      sync3D();
      ctx.applyDelta({ quality: 15, reliability: 12 }, 105);
      ctx.onTaskComplete();
    },
    cleanup: () => {
      window.removeEventListener('pointermove', onCanvasPointerMove);
      document.getElementById('game-canvas')?.removeEventListener('pointerdown', onCanvasPointerDown);
      if (loupeEl) loupeEl.classList.add('hidden');
      ctx.world.clearHotspots();
    },
  };
}

// ============================================================================
// ЗАДАНИЕ 2: «Лабораторное испытание» (Выбор образца + прогон теста + вердикт)
// ============================================================================
function qualityTask2(ctx: TaskContext): TaskController {
  interface LabSample {
    id: string;
    name: string;
    instrument: string;
    measuredText: string;
    normText: string;
    passesGost: boolean;
    tested: boolean;
    verdict: 'pass' | 'reject' | null;
    why: string;
    temp: number;
    mpa: number;
    compaction: number;
  }

  const samples: LabSample[] = [
    {
      id: 'smp_asphalt',
      name: 'Проба №1: Асфальтобетон ЩМА-16',
      instrument: '🌡 Термозонд и плотномер',
      measuredText: 't = 148 °C, водонасыщение 2.1%',
      normText: 'ГОСТ: 140–160 °C, ≤ 3.5%',
      passesGost: true,
      tested: false,
      verdict: null,
      why: 'Температура 148 °C и низкое водонасыщение полностью соответствуют ГОСТ — смесь пригодна к укладке.',
      temp: 148,
      mpa: 38,
      compaction: 99,
    },
    {
      id: 'smp_concrete',
      name: 'Проба №2: Мостовой бетон (партия Б-2)',
      instrument: '🗜 Гидравлический пресс',
      measuredText: 'Прочность при сжатии: 27 МПа',
      normText: 'ГОСТ: ≥ 35 МПа',
      passesGost: false,
      tested: false,
      verdict: null,
      why: 'Бетон показал лишь 27 МПа вместо требуемых 35 МПа — такую партию обязательно нужно забраковать!',
      temp: 148,
      mpa: 27,
      compaction: 95,
    },
    {
      id: 'smp_gravel',
      name: 'Проба №3: Щебень гранитный фр. 20–40',
      instrument: '⚖ Вибросито и плотномер',
      measuredText: 'Уплотнение 99%, лещадность 11%',
      normText: 'ГОСТ: ≥ 98%, ≤ 15%',
      passesGost: true,
      tested: false,
      verdict: null,
      why: 'Щебень кубовидный, уплотнение 99% — основание выдержит тяжёлые грузовики.',
      temp: 148,
      mpa: 39,
      compaction: 99,
    },
  ];

  let activeIdx = 0;
  let mistakes = 0;

  const syncLab3D = (s: LabSample, allDone = false) => {
    ctx.world.setQualityState({
      mode: 'lab',
      temp: s.tested ? s.temp : 120,
      mpa: s.tested ? s.mpa : 25,
      compaction: s.tested ? s.compaction : 92,
      labPassed: allDone,
    });
  };

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';
    const finishedCount = samples.filter((s) => s.verdict !== null).length;
    const allDone = finishedCount === samples.length;

    const tabs = document.createElement('div');
    tabs.className = 'mini-btn-row';
    samples.forEach((s, idx) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `btn-chip ${activeIdx === idx ? 'active' : ''} ${s.verdict !== null ? 'ok' : ''}`;
      b.textContent = `${s.verdict !== null ? '✓ ' : ''}Проба ${idx + 1}`;
      b.addEventListener('click', () => {
        ctx.audio.play('click');
        activeIdx = idx;
        syncLab3D(samples[activeIdx], allDone);
        render();
      });
      tabs.appendChild(b);
    });
    ctx.container.appendChild(tabs);

    const cur = samples[activeIdx];
    const bench = document.createElement('div');
    bench.className = 'lab-bench';
    bench.innerHTML = `
      <div class="slider-top">
        <span>${cur.name}</span>
        <span class="tag-pill ${cur.verdict !== null ? 'green' : cur.tested ? 'amber' : ''}">
          ${cur.verdict !== null ? (cur.verdict === 'pass' ? 'ДОПУЩЕНА' : 'ЗАБРАКОВАНА') : cur.tested ? 'ИСПЫТАНО' : 'ЖДЁТ ТЕСТА'}
        </span>
      </div>
      <div style="font-size:12px;color:#cbd5e1;margin:4px 0;">Прибор: ${cur.instrument}</div>
      <div class="lab-readout">
        ${cur.tested ? `<div>Результат прибора: <strong>${cur.measuredText}</strong></div><div>Норматив: <strong>${cur.normText}</strong></div>` : '<div>Нажмите «Запустить испытание», чтобы получить показания прибора.</div>'}
      </div>
    `;

    const actRow = document.createElement('div');
    actRow.className = 'mini-btn-row';

    if (!cur.tested) {
      const runBtn = document.createElement('button');
      runBtn.type = 'button';
      runBtn.className = 'btn-primary';
      runBtn.style.padding = '8px 14px';
      runBtn.style.fontSize = '12.5px';
      runBtn.textContent = '🔬 Запустить испытание в лаборатории';
      runBtn.addEventListener('click', () => {
        cur.tested = true;
        ctx.audio.play('place');
        syncLab3D(cur, allDone);
        render();
      });
      actRow.appendChild(runBtn);
    } else if (cur.verdict === null) {
      const passBtn = document.createElement('button');
      passBtn.type = 'button';
      passBtn.className = 'btn-chip ok';
      passBtn.textContent = '✓ Допустить партию';
      passBtn.addEventListener('click', () => submitVerdict(cur, 'pass'));

      const rejBtn = document.createElement('button');
      rejBtn.type = 'button';
      rejBtn.className = 'btn-chip bad';
      rejBtn.textContent = '⛔ Забраковать партию';
      rejBtn.addEventListener('click', () => submitVerdict(cur, 'reject'));

      actRow.append(passBtn, rejBtn);
    }

    bench.appendChild(actRow);
    ctx.container.appendChild(bench);

    if (allDone) {
      addActionButton(ctx.actionsEl, 'ДАЛЕЕ: ЗАМЕРЫ КОНСТРУКЦИИ →', 'btn-primary', () => {
        ctx.audio.play('click');
        ctx.onTaskComplete();
      });
    }
  };

  const submitVerdict = (s: LabSample, choice: 'pass' | 'reject') => {
    const correct = (choice === 'pass') === s.passesGost;
    if (correct) {
      s.verdict = choice;
      const doneCount = samples.filter((x) => x.verdict !== null).length;
      const isAll = doneCount === samples.length;
      syncLab3D(s, isAll);
      ctx.audio.play(isAll ? 'success' : 'place');
      const bonus = isAll && !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
      ctx.applyDelta({ quality: 5, reliability: 3 }, 35 + bonus);
      if (!isAll) {
        const nextIdx = samples.findIndex((x) => x.verdict === null);
        if (nextIdx >= 0) activeIdx = nextIdx;
      }
      ctx.setSiteStatus({
        stageTitle: isAll ? 'Лабораторный контроль завершён!' : `Лаборатория • ${doneCount}/${samples.length}`,
        message: isAll
          ? 'Все 3 пробы испытаны, бракованный бетон отсеян до укладки в мост.'
          : `Заключение по «${s.name}» принято.`,
        tone: isAll ? 'ok' : 'info',
      });
      setEduFeedback(ctx.feedbackEl, {
        type: 'ok',
        summary: isAll
          ? `Все 3 пробы проверены верно (+${35 + bonus} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`
          : `Верный вердикт по пробе «${s.name}» (+35 очков).`,
        why: s.why,
        practice: 'Дорожно-строительная лаборатория выносит строгое заключение по каждой партии на основании протоколов пресса и термозонда.',
      });
      render();
    } else {
      mistakes++;
      ctx.audio.play('warning');
      ctx.applyDelta({ quality: scaledMetricPenalty(ctx, -4) }, -scaledPenalty(ctx, 10));
      setEduFeedback(ctx.feedbackEl, {
        type: 'warn',
        summary: `Ошибочное решение по пробе «${s.name}»! Сверьте показания с ГОСТом.`,
        why: s.why,
        practice: 'Пропуск брака или необоснованный отказ от качественной партии ведёт к аварии или убыткам.',
      });
    }
  };

  return {
    mount: () => {
      ctx.world.setTrafficEnabled(false);
      ctx.world.focusCamera('lab');
      syncLab3D(samples[0], false);
      ctx.setHeader(
        'ЗАДАНИЕ 2 ИЗ 5 • ЛАБОРАТОРИЯ',
        'Лабораторное испытание материалов',
        'Выберите пробу материала, запустите лабораторный прибор и вынесите вердикт по стандартам ГОСТ.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => 'Пробы №1 и №3 укладываются в нормы ГОСТ (допустить), а Проба №2 (бетон 27 МПа < 35 МПа) — забраковать!');
      ctx.setSiteStatus({
        stageTitle: 'Мобильная лаборатория • Испытания',
        message: 'В 3D-лабораторию доставлены 3 образца: асфальт, бетон и щебень.',
        nextHint: 'Испытайте каждую пробу и вынесите решение.',
        tone: 'info',
      });
      ctx.showMentor('Лаборант проверяет каждую пробу на прессе и термозонде до того, как материал попадёт на дорогу.');
      render();
    },
    forceComplete: () => {
      samples.forEach((s) => {
        s.tested = true;
        s.verdict = s.passesGost ? 'pass' : 'reject';
      });
      syncLab3D(samples[0], true);
      ctx.applyDelta({ quality: 15, reliability: 9 }, 105);
      ctx.onTaskComplete();
    },
  };
}

// ============================================================================
// ЗАДАНИЕ 3: «Измерь конструкцию» (Интерактивный измерительный прибор + ГОСТ)
// ============================================================================
function qualityTask3(ctx: TaskContext): TaskController {
  interface MeasurePoint {
    id: string;
    posPct: number;
    label: string;
    tool: string;
    measured: string;
    norm: string;
    compliant: boolean;
    answer: 'ok' | 'fix' | null;
    why: string;
  }

  const points: MeasurePoint[] = [
    {
      id: 'm1',
      posPct: 16,
      label: 'Толщина асфальта (керн)',
      tool: 'Штангенциркуль',
      measured: '6.3 см',
      norm: '≥ 6.0 см',
      compliant: true,
      answer: null,
      why: '6.3 см ≥ 6.0 см — запас по толщине соблюдён.',
    },
    {
      id: 'm2',
      posPct: 40,
      label: 'Поперечный уклон покрытия',
      tool: 'Лазерный нивелир',
      measured: '0.5%',
      norm: '1.5–2.5%',
      compliant: false,
      answer: null,
      why: 'При уклоне 0.5% дождевая вода застаивается на проезжей части, вызывая аквапланирование.',
    },
    {
      id: 'm3',
      posPct: 65,
      label: 'Просвет под 3-м рейкой',
      tool: 'Дорожная рейка',
      measured: '9 мм',
      norm: '≤ 3 мм',
      compliant: false,
      answer: null,
      why: '9 мм > 3 мм — покрытие волнистое и требует фрезерования и выравнивания.',
    },
    {
      id: 'm4',
      posPct: 86,
      label: 'Высота барьерного ограждения',
      tool: 'Лазерный дальномер',
      measured: '0.75 м',
      norm: '0.75 ± 0.03 м',
      compliant: true,
      answer: null,
      why: '0.75 м точно соответствует нормативной высоте удержания автомобиля.',
    },
  ];

  let probePos = 16;
  let activePointIdx = 0;
  let done = false;

  const updateProbeFromSlider = (val: number) => {
    probePos = val;
    let bestIdx = 0;
    let bestDist = Infinity;
    points.forEach((p, idx) => {
      const d = Math.abs(p.posPct - val);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = idx;
      }
    });
    activePointIdx = bestIdx;
    render();
  };

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';
    const cur = points[activePointIdx];
    const allEvaluated = points.every((p) => p.answer !== null);

    const board = document.createElement('div');
    board.className = 'caliper-board';

    const ruler = document.createElement('div');
    ruler.className = 'caliper-ruler';
    points.forEach((p, idx) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = `caliper-pin ${activePointIdx === idx ? 'active' : ''} ${p.answer !== null ? 'evaluated' : ''}`;
      dot.style.left = `${p.posPct}%`;
      dot.textContent = String(idx + 1);
      dot.addEventListener('click', () => {
        ctx.audio.play('click');
        probePos = p.posPct;
        activePointIdx = idx;
        render();
      });
      ruler.appendChild(dot);
    });
    board.appendChild(ruler);

    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = '10';
    slider.max = '92';
    slider.value = String(probePos);
    slider.disabled = done;
    slider.addEventListener('input', () => updateProbeFromSlider(Number(slider.value)));
    board.appendChild(slider);

    const readout = document.createElement('div');
    readout.className = 'lab-readout';
    readout.innerHTML = `
      <div class="slider-top">
        <span>📏 Точка ${activePointIdx + 1}: ${cur.label}</span>
        <span class="tag-pill">${cur.tool}</span>
      </div>
      <div>Замер прибора: <strong style="color:#fbbf24">${cur.measured}</strong> &nbsp;|&nbsp; Требование: <strong>${cur.norm}</strong></div>
    `;
    const btnRow = document.createElement('div');
    btnRow.className = 'mini-btn-row';
    const bOk = document.createElement('button');
    bOk.type = 'button';
    bOk.disabled = done;
    bOk.className = `btn-chip ${cur.answer === 'ok' ? 'ok' : ''}`;
    bOk.textContent = '✓ Соответствует норме';
    bOk.addEventListener('click', () => {
      ctx.audio.play('click');
      cur.answer = 'ok';
      render();
    });

    const bFix = document.createElement('button');
    bFix.type = 'button';
    bFix.disabled = done;
    bFix.className = `btn-chip ${cur.answer === 'fix' ? 'bad' : ''}`;
    bFix.textContent = '⚠ Отклонение от ГОСТ';
    bFix.addEventListener('click', () => {
      ctx.audio.play('click');
      cur.answer = 'fix';
      render();
    });
    btnRow.append(bOk, bFix);
    readout.appendChild(btnRow);
    board.appendChild(readout);

    const summaryPills = document.createElement('div');
    summaryPills.className = 'choice-meta';
    summaryPills.style.marginTop = '6px';
    summaryPills.innerHTML = points
      .map(
        (p, i) =>
          `<span class="tag-pill ${p.answer === 'ok' ? 'green' : p.answer === 'fix' ? 'red' : ''}">Точка ${i + 1}: ${p.answer === 'ok' ? 'Норма' : p.answer === 'fix' ? 'Отклонение' : '—'}</span>`
      )
      .join('');
    board.appendChild(summaryPills);

    ctx.container.appendChild(board);

    if (!done) {
      addActionButton(ctx.actionsEl, 'ПРОВЕРИТЬ ВСЕ ЗАМЕРЫ', 'btn-primary', () => {
        if (!allEvaluated) {
          ctx.audio.play('warning');
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: 'Переместите измерительный прибор ко всем 4 точкам и оцените каждую!',
            why: 'Каждое измерение должно быть сопоставлено с требованием стандарта.',
            practice: 'Геодезический акт приёмки недействителен без оценки всех контрольных точек.',
          });
          return;
        }
        const wrong = points.filter((p) => (p.compliant ? p.answer !== 'ok' : p.answer !== 'fix'));
        if (wrong.length === 0) {
          done = true;
          ctx.world.setQualityState({ mode: 'geodesy', geodesyVerified: true });
          const bonus = !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
          const pts = 110 + bonus;
          ctx.audio.play('success');
          ctx.applyDelta({ quality: 12, reliability: 10 }, pts);
          ctx.setSiteStatus({
            stageTitle: 'Инструментальные замеры приняты!',
            message: 'Лазерный нивелир и 3-метровая рейка подтвердили точное выявление отклонений.',
            tone: 'ok',
          });
          setEduFeedback(ctx.feedbackEl, {
            type: 'ok',
            summary: `Все 4 замера оценены точно (+${pts} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`,
            why: 'Толщина 6.3 см и высота 0.75 м в норме, а уклон 0.5% и неровность 9 мм отправлены на исправление.',
            practice: 'Сопоставление приборных замеров с таблицей ГОСТ — главная задача инженера геодезического контроля.',
          });
          render();
        } else {
          ctx.audio.play('warning');
          ctx.applyDelta({ quality: scaledMetricPenalty(ctx, -4) }, -scaledPenalty(ctx, 10));
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: `Ошибка в оценке: ${wrong.map((w) => w.label).join(', ')}.`,
            why: wrong.map((w) => w.why).join(' '),
            practice: 'Внимательно сверяйте знаки «≥» (не меньше) и «≤» (не больше) в нормативной карте.',
          });
        }
      });
    } else {
      addActionButton(ctx.actionsEl, 'ДАЛЕЕ: ПОИСК НЕСООТВЕТСТВИЙ →', 'btn-primary', () => {
        ctx.audio.play('click');
        ctx.onTaskComplete();
      });
    }
  };

  return {
    mount: () => {
      ctx.world.setQualityState({ mode: 'geodesy', geodesyVerified: false });
      ctx.world.focusCamera('road');
      ctx.setHeader(
        'ЗАДАНИЕ 3 ИЗ 5 • ИЗМЕРЕНИЕ КОНСТРУКЦИЙ',
        'Измерь конструкцию прибором',
        'Перемещайте ползунок измерительного инструмента по 4 контрольным точкам модели и сравнивайте показания с ГОСТ.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => 'Точки 1 (6.3 см) и 4 (0.75 м) соответствуют норме; Точки 2 (0.5%) и 3 (9 мм) — отклонения от ГОСТ.');
      ctx.setSiteStatus({
        stageTitle: 'Полевые замеры • Нивелир и рейка',
        message: 'Инструменты развёрнуты на трассе. Проверьте 4 параметра и сравните их с ГОСТ.',
        nextHint: 'Передвиньте прибор по всем 4 точкам.',
        tone: 'warn',
      });
      ctx.showMentor('Используйте ползунок или нажимайте на номера точек 1–4, чтобы снять показания прибора.');
      render();
    },
    forceComplete: () => {
      points.forEach((p) => (p.answer = p.compliant ? 'ok' : 'fix'));
      ctx.world.setQualityState({ mode: 'geodesy', geodesyVerified: true });
      ctx.applyDelta({ quality: 12, reliability: 10 }, 110);
      ctx.onTaskComplete();
    },
  };
}

// ============================================================================
// ЗАДАНИЕ 4: «Найди несоответствие» (Аудит нескольких объектов площадки)
// ============================================================================
function qualityTask4(ctx: TaskContext): TaskController {
  interface AuditObject {
    id: string;
    name: string;
    reading: string;
    violation: boolean;
    flagged: boolean;
    why: string;
  }

  const objects: AuditObject[] = [
    {
      id: 'obj1',
      name: 'Температурный деформационный шов моста',
      reading: 'Зазор 32 мм, заполнено герметиком, болты затянуты по моменту',
      violation: false,
      flagged: false,
      why: 'Деформационный шов выполнен строго по проекту — компенсирует тепловое расширение моста.',
    },
    {
      id: 'obj2',
      name: 'Водоотводный лоток у мостового устоя',
      reading: 'Бетонный лоток треснул, уклон направлен в обратную сторону к насыпи',
      violation: true,
      flagged: false,
      why: 'Обратный уклон направляет воду под насыпь моста вместо сброса в реку — это грубое нарушение!',
    },
    {
      id: 'obj3',
      name: 'Дорожные знаки и световозвращающая разметка',
      reading: 'Высота стойки 2.1 м, яркость разметки 260 мкд/лк (норма ≥ 150)',
      violation: false,
      flagged: false,
      why: 'Знаки и разметка полностью соответствуют ГОСТ Р 52289.',
    },
    {
      id: 'obj4',
      name: 'Сварной стык металлической балки пролёта',
      reading: 'Ультразвуковой контроль выявил непровар длиной 45 мм',
      violation: true,
      flagged: false,
      why: 'Непровар сварного шва снижает несущую способность пролёта — требуется переварка и повторный УЗК!',
    },
    {
      id: 'obj5',
      name: 'Кромка асфальта и сопряжение с мостом',
      reading: 'Перепад высот 2 мм (норма ≤ 5 мм), стык ровный',
      violation: false,
      flagged: false,
      why: 'Плавный переход с берега на мост соответствует требованиям комфорта и безопасности.',
    },
  ];

  const totalViolations = objects.filter((o) => o.violation).length;

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';
    const found = objects.filter((o) => o.violation && o.flagged).length;
    const allFound = found === totalViolations;

    const status = document.createElement('div');
    status.className = 'choice-meta';
    status.innerHTML = `<span class="tag-pill ${allFound ? 'green' : 'red'}">Выявлено нарушений: ${found} / ${totalViolations}</span>`;
    ctx.container.appendChild(status);

    const list = document.createElement('div');
    list.className = 'choice-list';
    for (const o of objects) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `choice-card ${o.flagged ? 'done' : ''}`;
      card.innerHTML = `
        <div class="choice-head">
          <span>${o.flagged ? '✓' : '🔎'} ${o.name}</span>
          <span class="tag-pill ${o.flagged ? 'green' : 'amber'}">${o.flagged ? 'НАРУШЕНИЕ ОТМЕЧЕНО' : 'ПРОВЕРИТЬ'}</span>
        </div>
        <div class="choice-meta"><span>${o.reading}</span></div>
      `;
      card.addEventListener('click', () => {
        if (o.flagged) return;
        if (o.violation) {
          o.flagged = true;
          const nowFound = objects.filter((x) => x.violation && x.flagged).length;
          const doneNow = nowFound === totalViolations;
          ctx.audio.play(doneNow ? 'success' : 'place');
          const bonus = doneNow && !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
          ctx.applyDelta({ quality: 6, reliability: 5 }, 50 + bonus);
          ctx.setSiteStatus({
            stageTitle: doneNow ? 'Все несоответствия выявлены!' : `Проверка узлов • ${nowFound}/${totalViolations}`,
            message: doneNow
              ? 'Оба скрытых нарушения (обратный уклон лотка и непровар шва) зафиксированы в предписании.'
              : `Выявлено нарушение: ${o.name}.`,
            tone: doneNow ? 'ok' : 'info',
          });
          setEduFeedback(ctx.feedbackEl, {
            type: 'ok',
            summary: doneNow
              ? `Все нарушения обнаружены (+${50 + bonus} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`
              : `Выявлено нарушение «${o.name}» (+50 очков).`,
            why: o.why,
            practice: 'Ультразвуковой контроль сварных швов и проверка водоотвода обязательны перед итоговой приёмкой мостов.',
          });
          render();
        } else {
          ctx.audio.play('warning');
          ctx.applyDelta({ schedule: scaledMetricPenalty(ctx, -2) }, -scaledPenalty(ctx, 5));
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: `Объект «${o.name}» полностью соответствует нормам!`,
            why: o.why,
            practice: 'Инспектор должен отличать реальные дефекты от исправно выполненных узлов.',
          });
        }
      });
      list.appendChild(card);
    }
    ctx.container.appendChild(list);

    if (allFound) {
      addActionButton(ctx.actionsEl, 'ДАЛЕЕ: ИТОГОВОЕ ЗАКЛЮЧЕНИЕ →', 'btn-primary', () => {
        ctx.audio.play('click');
        ctx.onTaskComplete();
      });
    }
  };

  return {
    mount: () => {
      ctx.world.setQualityState({ mode: 'acceptance', sectorStatuses: ['ok', 'rework', 'ok'] });
      ctx.world.focusCamera('overview');
      ctx.setHeader(
        'ЗАДАНИЕ 4 ИЗ 5 • АУДИТ СООТВЕТСТВИЯ',
        'Найди несоответствия на объекте',
        'Изучите данные контроля 5 конструкций и отметьте только те объекты, где есть реальные нарушения норм.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => 'Нарушения допущены в «Водоотводном лотке» (обратный уклон) и в «Сварном стыке балки» (непровар 45 мм).');
      ctx.setSiteStatus({
        stageTitle: 'Технический аудит • 5 объектов',
        message: 'Изучите протоколы осмотра узлов моста и дороги и найдите 2 нарушения.',
        nextHint: 'Нажмите на 2 объекта с нарушениями.',
        tone: 'warn',
      });
      ctx.showMentor('Внимательно читайте результаты замеров — отметьте только реальные нарушения!');
      render();
    },
    forceComplete: () => {
      objects.forEach((o) => {
        if (o.violation) o.flagged = true;
      });
      ctx.applyDelta({ quality: 12, reliability: 10 }, 100);
      ctx.onTaskComplete();
    },
  };
}

// ============================================================================
// ЗАДАНИЕ 5: «Выдай заключение» (Устранение предписаний + финальный акт)
// ============================================================================
function qualityTask5(ctx: TaskContext): TaskController {
  const sectors = [
    { id: 's1', name: 'Подъездная магистраль (Запад)', status: 'ok' as 'ok' | 'rework', note: 'Покрытие и разметка в норме ГОСТ' },
    { id: 's2', name: 'Мостовой переход (швы и лоток)', status: 'rework' as 'ok' | 'rework', note: 'Требует устранения непровара и лотка' },
    { id: 's3', name: 'Восточный участок (уклон и ровность)', status: 'rework' as 'ok' | 'rework', note: 'Требует повторной прокатки и нивелировки' },
  ];

  let verdictIssued = false;

  const sync3D = () => {
    ctx.world.setQualityState({
      mode: 'acceptance',
      sectorStatuses: sectors.map((s) => s.status),
    });
  };

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';
    const allOk = sectors.every((s) => s.status === 'ok');

    const report = document.createElement('div');
    report.className = 'invoice-sheet';
    report.innerHTML = `
      <div class="invoice-header">
        <span>📋 СВОДКА ТЕХНАДЗОРА</span>
        <span class="tag-pill ${allOk ? 'green' : 'amber'}">${allOk ? 'ГОТОВ К ПРИЁМКЕ' : 'ЕСТЬ ПРЕДПИСАНИЯ'}</span>
      </div>
    `;
    ctx.container.appendChild(report);

    const list = document.createElement('div');
    list.className = 'choice-list';
    for (const s of sectors) {
      const card = document.createElement('div');
      card.className = `choice-card ${s.status === 'ok' ? 'done' : 'error'}`;
      card.innerHTML = `
        <div class="choice-head">
          <span>${s.name}</span>
          <span class="tag-pill ${s.status === 'ok' ? 'green' : 'red'}">${s.status === 'ok' ? '✓ ПРИНЯТО' : '⚠ ДОРАБОТКА'}</span>
        </div>
        <div class="choice-meta"><span>${s.note}</span></div>
      `;
      if (s.status === 'rework' && !verdictIssued) {
        const fixBtn = document.createElement('button');
        fixBtn.type = 'button';
        fixBtn.className = 'btn-chip active';
        fixBtn.style.alignSelf = 'flex-start';
        fixBtn.style.marginTop = '5px';
        fixBtn.textContent = '🔧 Исполнить предписание и перепроверить';
        fixBtn.addEventListener('click', () => {
          s.status = 'ok';
          s.note = 'Нарушения устранены подрядчиком, повторная проверка пройдена ✓';
          ctx.audio.play('place');
          ctx.applyDelta({ quality: 5, reliability: 5 }, 35);
          sync3D();
          render();
        });
        card.appendChild(fixBtn);
      }
      list.appendChild(card);
    }
    ctx.container.appendChild(list);

    if (!verdictIssued) {
      addActionButton(ctx.actionsEl, 'ВЫДАТЬ ЗАКЛЮЧЕНИЕ И ПРИНЯТЬ ОБЪЕКТ', 'btn-primary', () => {
        if (!allOk) {
          ctx.audio.play('warning');
          ctx.applyDelta({ reliability: scaledMetricPenalty(ctx, -4) }, -scaledPenalty(ctx, 10));
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: 'Нельзя подписывать положительное заключение, пока не исполнены предписания!',
            why: 'Сначала подрядчик обязан устранить все выявленные нарушения на мосту и восточном участке.',
            practice: 'Акт ввода в эксплуатацию подписывается только после 100% закрытия всех замечаний технадзора.',
          });
          return;
        }
        verdictIssued = true;
        ctx.world.setTrafficEnabled(true);
        ctx.world.spawnBurst(0, 2.5, 0, 0x10b981);
        ctx.audio.play('success');
        const bonus = !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
        const pts = 70 + bonus;
        ctx.applyDelta({ quality: 8, reliability: 10 }, pts);
        ctx.setSiteStatus({
          stageTitle: 'Заключение подписано • Магистраль открыта!',
          message: 'Качество работ подтверждено по всем стандартам ГОСТ, движение открыто!',
          tone: 'ok',
        });
        setEduFeedback(ctx.feedbackEl, {
          type: 'ok',
          summary: `Заключение о соответствии ГОСТ выдано (+${pts} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`,
          why: 'Все предписания выполнены, лабораторные пробы и геодезические замеры в норме — объект безопасен для эксплуатации.',
          practice: 'Итоговое заключение специалиста по контролю качества открывает новую дорогу для жителей региона.',
        });
        render();
      });
    } else {
      addActionButton(ctx.actionsEl, 'ЗАВЕРШИТЬ МИССИЮ КОНТРОЛЯ КАЧЕСТВА →', 'btn-primary', () => {
        ctx.audio.play('click');
        ctx.onTaskComplete();
      });
    }
  };

  return {
    mount: () => {
      ctx.world.setTrafficEnabled(false);
      ctx.world.focusCamera('overview');
      sync3D();
      ctx.setHeader(
        'ЗАДАНИЕ 5 ИЗ 5 • ЗАКЛЮЧЕНИЕ О КАЧЕСТВЕ',
        'Выдай итоговое заключение о качестве',
        'Проконтролируйте устранение замечаний по результатам прошлых проверок и подпишите итоговое заключение.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => 'Сначала нажмите «Исполнить предписание и перепроверить» на двух красных секторах, затем подпишите заключение.');
      ctx.setSiteStatus({
        stageTitle: 'Итоговая приёмка • Проверка предписаний',
        message: 'Два сектора трассы ожидают подтверждения доработки перед подписанием заключения.',
        nextHint: 'Устраните замечания и подпишите заключение.',
        tone: 'warn',
      });
      ctx.showMentor('Подпись контролёра качества — главная гарантия безопасности на всей магистрали!');
      render();
    },
    forceComplete: () => {
      sectors.forEach((s) => (s.status = 'ok'));
      sync3D();
      ctx.world.setTrafficEnabled(true);
      ctx.applyDelta({ quality: 18, reliability: 20 }, 140);
      ctx.onTaskComplete();
    },
  };
}

export const QUALITY_TASKS = [qualityTask1, qualityTask2, qualityTask3, qualityTask4, qualityTask5];
