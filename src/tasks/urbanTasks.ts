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
  type TaskContext,
  type TaskController,
} from './common';

// ============================================================================
// ЗАДАНИЕ 1: «Работа с картой транспортной сети» (Анализ перегрузок и классов улиц)
// ============================================================================
function urbanTask1(ctx: TaskContext): TaskController {
  interface NetworkLink {
    id: string;
    name: string;
    load: string;
    currentClass: 'magistral' | 'local' | 'transit';
    expectedClass: 'magistral' | 'local' | 'transit';
    why: string;
  }

  const links: NetworkLink[] = [
    {
      id: 'l_ave',
      name: 'Проспект Автодорожников (связь с мостом)',
      load: '2 400 авт/ч • Узел перегружен!',
      currentClass: 'local',
      expectedClass: 'magistral',
      why: 'Выход на мост и магистраль должен иметь категорию «Магистральная улица» с выделенной полосой.',
    },
    {
      id: 'l_col',
      name: 'Улица у Колледжа РАДК и жилых кварталов',
      load: 'Пешеходы + автобусы • Зона обучения',
      currentClass: 'magistral',
      expectedClass: 'transit',
      why: 'У учебного заведения нужен приоритет общественного транспорта и пешеходов (Улица ООТ и безопасности).',
    },
    {
      id: 'l_yard',
      name: 'Внутриквартальный проезд «Тихий»',
      load: '180 авт/ч • Жилая застройка',
      currentClass: 'local',
      expectedClass: 'local',
      why: 'Для жилых дворов достаточно спокойной улицы местного значения с ограничением скорости 20–30 км/ч.',
    },
  ];

  const classLabels: Record<'magistral' | 'local' | 'transit', string> = {
    magistral: 'Магистральная',
    transit: 'Улица ООТ',
    local: 'Местная',
  };

  let done = false;

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';

    appendModelNote(
      ctx.container,
      'изучите схему городской транспортной сети и назначьте правильную категорию каждому участку, чтобы снять затор у моста и защитить зону колледжа.'
    );

    // Interactive SVG Urban Network Overview
    const mapWrap = document.createElement('div');
    mapWrap.className = 'route-map-wrap';
    mapWrap.style.background = 'linear-gradient(135deg, #162a45 0%, #1e3a5f 100%)';
    mapWrap.innerHTML = `
      <svg viewBox="0 0 400 180" class="route-map-svg">
        <rect x="14" y="22" width="106" height="44" rx="8" fill="#1e293b" stroke="#38bdf8" stroke-width="2"/>
        <text x="67" y="48" text-anchor="middle" fill="#e2e8f0" font-size="11" font-weight="bold">Жилой массив</text>
        <rect x="150" y="18" width="98" height="44" rx="8" fill="#1e293b" stroke="#fbbf24" stroke-width="2"/>
        <text x="199" y="44" text-anchor="middle" fill="#fde68a" font-size="11" font-weight="bold">Колледж РАДК</text>
        <rect x="292" y="64" width="92" height="50" rx="8" fill="#1e293b" stroke="#10b981" stroke-width="2"/>
        <text x="338" y="93" text-anchor="middle" fill="#6ee7b7" font-size="11" font-weight="bold">Мост → Трасса</text>
        <rect x="144" y="118" width="112" height="42" rx="8" fill="#1e293b" stroke="#38bdf8" stroke-width="2"/>
        <text x="200" y="143" text-anchor="middle" fill="#bae6fd" font-size="11" font-weight="bold">ТПУ / Автовокзал</text>
        <line x1="120" y1="44" x2="150" y2="44" stroke="${links[1].currentClass === 'transit' ? '#10b981' : '#fbbf24'}" stroke-width="5"/>
        <line x1="68" y1="66" x2="144" y2="138" stroke="#94a3b8" stroke-width="4" stroke-dasharray="6 4"/>
        <line x1="256" y1="136" x2="292" y2="96" stroke="${links[0].currentClass === 'magistral' ? '#38bdf8' : '#f43f5e'}" stroke-width="6"/>
        <line x1="200" y1="62" x2="200" y2="118" stroke="#38bdf8" stroke-width="5"/>
      </svg>
    `;
    ctx.container.appendChild(mapWrap);

    const list = document.createElement('div');
    list.className = 'choice-list';
    for (const l of links) {
      const card = document.createElement('div');
      card.className = `choice-card ${done && l.currentClass === l.expectedClass ? 'done' : ''}`;
      card.innerHTML = `
        <div class="choice-head"><span>🏙️ ${l.name}</span></div>
        <div class="choice-meta"><span>${l.load}</span></div>
        <div class="mini-btn-row"></div>
      `;
      const row = card.querySelector('.mini-btn-row')!;
      (['magistral', 'transit', 'local'] as const).forEach((cls) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.disabled = done;
        b.className = `btn-chip ${l.currentClass === cls ? 'active' : ''}`;
        b.textContent = classLabels[cls];
        b.addEventListener('click', () => {
          if (done) return;
          ctx.audio.play('click');
          l.currentClass = cls;
          render();
        });
        row.appendChild(b);
      });
      list.appendChild(card);
    }
    ctx.container.appendChild(list);

    if (!done) {
      addActionButton(ctx.actionsEl, 'УТВЕРДИТЬ КЛАССИФИКАЦИЮ СЕТИ', 'btn-primary', () => {
        const bad = links.filter((l) => l.currentClass !== l.expectedClass);
        if (bad.length === 0) {
          done = true;
          ctx.world.spawnBurst(-22, 1.2, 0, 0x10b981);
          ctx.audio.play('success');
          const bonus = !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
          ctx.applyDelta({ reliability: 10, schedule: 8 }, 100 + bonus);
          ctx.setSiteStatus({
            stageTitle: 'Транспортная сеть сбалансирована!',
            message: 'Узлы городской сети классифицированы: транзит отделён от жилой и учебной зоны.',
            tone: 'ok',
          });
          setEduFeedback(ctx.feedbackEl, {
            type: 'ok',
            summary: `Карта транспортной сети настроена (+${100 + bonus} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`,
            why: 'Разделение магистрального потока и улиц с приоритетом общественного транспорта устраняет пробки.',
            practice: 'Генеральный план улично-дорожной сети классифицирует каждую улицу по пропускной способности.',
          });
          render();
        } else {
          ctx.audio.play('warning');
          ctx.applyDelta({ schedule: scaledMetricPenalty(ctx, -3) }, -scaledPenalty(ctx, 10));
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: `Проверьте участок «${bad[0].name}».`,
            why: bad[0].why,
            practice: 'Ошибочная категория улицы перегружает жилые кварталы транзитом.',
          });
        }
      });
    } else {
      addActionButton(ctx.actionsEl, 'ДАЛЕЕ: ВЫБОР ГОРОДСКОГО МАРШРУТА →', 'btn-primary', () => {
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
      ctx.world.setTrafficEnabled(false);
      ctx.world.setUrbanState({ visible: true, showSidewalks: true });
      ctx.world.focusCamera('urban_map');
      ctx.setHeader(
        'ЗАДАНИЕ 1 ИЗ 5 • ТРАНСПОРТНАЯ СЕТЬ',
        'Проанализируй карту городской сети',
        'Определите функциональный класс городских улиц для снятия перегрузок и защиты пешеходной зоны.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => 'Проспект Автодорожников → Магистральная; Улица у Колледжа → Улица ООТ; Проезд «Тихий» → Местная.');
      ctx.setSiteStatus({
        stageTitle: 'Городская сеть • Анализ нагрузки',
        message: 'Классифицируйте проспект у моста, улицу колледжа и местный проезд.',
        nextHint: 'Выберите категории для 3 участков и утвердите схему.',
        tone: 'info',
      });
      ctx.showMentor('Городская дорожная сеть — это живой организм: нельзя пускать грузовой поток мимо студенческих переходов!');
      render();
    },
    forceComplete: () => {
      links.forEach((l) => (l.currentClass = l.expectedClass));
      done = true;
      ctx.applyDelta({ reliability: 10, schedule: 8 }, 100);
      ctx.onTaskComplete();
    },
  };
}

// ============================================================================
// ЗАДАНИЕ 2: «Выбор маршрута соединения городских объектов»
// ============================================================================
function urbanTask2(ctx: TaskContext): TaskController {
  interface UrbanRouteOpt {
    id: 'direct' | 'transit' | 'bypass';
    title: string;
    time: string;
    coverage: string;
    safety: string;
    optimal: boolean;
    why: string;
  }

  const routes: UrbanRouteOpt[] = [
    {
      id: 'direct',
      title: 'Коридор А: Через плотный жилой двор напрямую',
      time: '9 мин',
      coverage: '1 из 3 остановок',
      safety: 'Низкая (снос сквера)',
      optimal: false,
      why: 'Прямая пробивка через дворы разрушает зелёную зону и не охватывает ТПУ.',
    },
    {
      id: 'transit',
      title: 'Коридор Б: Проспект с выделенной полосой ОТ (Жилой массив → Колледж → ТПУ → Мост)',
      time: '7 мин',
      coverage: '100% объектов города',
      safety: 'Высокая (раздельные потоки)',
      optimal: true,
      why: 'Коридор Б соединяет все ключевые городские объекты кратчайшим безопасным путём с приоритетом автобусов.',
    },
    {
      id: 'bypass',
      title: 'Коридор В: Дальний окружной объезд без заезда к ТПУ',
      time: '18 мин',
      coverage: 'Без пересадки на вокзал',
      safety: 'Средняя',
      optimal: false,
      why: 'Пассажиры не смогут удобно пересаживаться на междугородний транспорт и в колледж.',
    },
  ];

  let picked: 'direct' | 'transit' | 'bypass' = 'direct';
  let done = false;

  const sync3D = () => {
    ctx.world.setUrbanState({
      visible: true,
      routeMode: picked,
      showSidewalks: true,
      showBusLane: picked === 'transit',
    });
  };

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';

    appendModelNote(
      ctx.container,
      'выберите городской маршрут, соединяющий Жилой массив, Колледж РАДК, ТПУ и выезд на магистраль (линия сразу обновляется в 3D).'
    );

    const list = document.createElement('div');
    list.className = 'choice-list';
    for (const r of routes) {
      const b = document.createElement('button');
      b.type = 'button';
      b.disabled = done;
      b.className = `choice-card ${picked === r.id ? (done && r.optimal ? 'done' : 'selected') : ''}`;
      b.innerHTML = `
        <div class="choice-head"><span>🚌 ${r.title}</span></div>
        <div class="choice-meta">
          <span>⏱ ${r.time}</span>
          <span>📍 ${r.coverage}</span>
          <span>🛡 ${r.safety}</span>
        </div>
      `;
      b.addEventListener('click', () => {
        if (done) return;
        ctx.audio.play('click');
        picked = r.id;
        sync3D();
        render();
      });
      list.appendChild(b);
    }
    ctx.container.appendChild(list);

    if (!done) {
      addActionButton(ctx.actionsEl, 'УТВЕРДИТЬ ГОРОДСКОЙ МАРШРУТ', 'btn-primary', () => {
        const chosen = routes.find((x) => x.id === picked)!;
        if (chosen.optimal) {
          done = true;
          sync3D();
          ctx.world.spawnBurst(-20, 1.2, 1.5, 0x10b981);
          ctx.audio.play('success');
          const bonus = !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
          ctx.applyDelta({ schedule: 10, reliability: 8 }, 100 + bonus);
          ctx.setSiteStatus({
            stageTitle: 'Городской коридор выбран!',
            message: 'Маршрут связал жилой массив, колледж, ТПУ и мост в единую линию.',
            tone: 'ok',
          });
          setEduFeedback(ctx.feedbackEl, {
            type: 'ok',
            summary: `Оптимальная связка объектов утверждена (+${100 + bonus} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`,
            why: chosen.why,
            practice: 'При проектировании городских путей сообщения ключевые точки притяжения связывают по кратчайшей траектории без сноса застройки.',
          });
          render();
        } else {
          ctx.audio.play('warning');
          ctx.applyDelta({ schedule: scaledMetricPenalty(ctx, -3) }, -scaledPenalty(ctx, 10));
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: 'Маршрут неэффективен для городской сети.',
            why: chosen.why,
            practice: 'Проверьте охват всех городских центров притяжения и время в пути.',
          });
        }
      });
    } else {
      addActionButton(ctx.actionsEl, 'ДАЛЕЕ: ПРОФИЛЬ ГОРОДСКОЙ УЛИЦЫ →', 'btn-primary', () => {
        ctx.audio.play('click');
        ctx.onTaskComplete();
      });
    }
  };

  return {
    mount: () => {
      ctx.world.focusCamera('urban_map');
      sync3D();
      ctx.setHeader(
        'ЗАДАНИЕ 2 ИЗ 5 • МАРШРУТ ГОРОДА',
        'Соедини ключевые городские объекты',
        'Выберите транспортный коридор, который объединяет жилой район, колледж, ТПУ и выход на мост.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => 'Коридор Б охватывает 100% объектов за 7 минут и разделяет потоки без сноса сквера.');
      ctx.showMentor('Посмотрите на 3D-макет города — зелёная линия показывает удобную связку с остановками и ТПУ.');
      render();
    },
    forceComplete: () => {
      picked = 'transit';
      done = true;
      sync3D();
      ctx.applyDelta({ schedule: 10, reliability: 8 }, 100);
      ctx.onTaskComplete();
    },
  };
}

// ============================================================================
// ЗАДАНИЕ 3: «Проектирование участка городской дорожной инфраструктуры» (Профиль 22 м)
// ============================================================================
function urbanTask3(ctx: TaskContext): TaskController {
  // Total street right-of-way width = 22 м (must balance lanes, bus lane, sidewalks, bike lane, drainage)
  let busLane = false;
  let bikeLane = false;
  let wideSidewalks = false;
  let stormDrain = false;
  let carLanesWidth = 10; // target 7..8 m so all urban elements fit inside 22 m!
  let done = false;

  const getTotalWidth = () =>
    carLanesWidth + (busLane ? 3.5 : 0) + (bikeLane ? 2.5 : 0) + (wideSidewalks ? 6.0 : 3.0) + (stormDrain ? 1.0 : 0);

  const sync3D = () => {
    ctx.world.setUrbanState({
      visible: true,
      routeMode: 'none',
      showSidewalks: wideSidewalks,
      showBikeLane: bikeLane,
      showBusLane: busLane,
    });
  };

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';
    const total = getTotalWidth();
    const limit = ctx.difficulty === 'expert' ? 21.5 : 22.0;
    const fits = total <= limit;
    const allEnabled = busLane && bikeLane && wideSidewalks && stormDrain;

    appendModelNote(
      ctx.container,
      `уложите все городские элементы инфраструктуры в «красные линии» улицы шириной ${limit} м: сузьте автополосы с запасом и включите элементы города.`
    );

    const bar = document.createElement('div');
    bar.className = 'lab-readout';
    bar.innerHTML = `
      <div class="choice-meta">
        <span class="tag-pill ${fits ? 'green' : 'red'}">Ширина профиля: ${total.toFixed(1)} / ${limit} м</span>
        <span class="tag-pill ${allEnabled ? 'green' : 'amber'}">${allEnabled ? 'Полная инфраструктура ✓' : 'Включите все 4 элемента'}</span>
      </div>
      <div class="gauge-bar"><div class="gauge-fill" style="width:${Math.min(100, (total / limit) * 100)}%;background:${fits ? '#10b981' : '#f43f5e'}"></div></div>
    `;
    ctx.container.appendChild(bar);

    const sliderBox = document.createElement('div');
    sliderBox.className = 'slider-row';
    sliderBox.innerHTML = `
      <div class="slider-top"><span>Ширина автополос (2 полосы по 3.5 м = 7 м):</span><span class="slider-val-label">${carLanesWidth.toFixed(1)} м</span></div>
      <input id="urb-car-w" type="range" min="6.5" max="11" step="0.5" value="${carLanesWidth}" ${done ? 'disabled' : ''} />
    `;
    sliderBox.querySelector<HTMLInputElement>('#urb-car-w')!.addEventListener('input', (e) => {
      carLanesWidth = Number((e.target as HTMLInputElement).value);
      render();
    });
    ctx.container.appendChild(sliderBox);

    const toggles = [
      { id: 'bus', label: '🚌 Выделенная полоса ОТ (3.5 м)', active: busLane, toggle: () => (busLane = !busLane) },
      { id: 'bike', label: '🚲 Велодорожка вдоль улицы (2.5 м)', active: bikeLane, toggle: () => (bikeLane = !bikeLane) },
      { id: 'walk', label: '🚶 Широкие тротуары с тактильной плиткой (6.0 м)', active: wideSidewalks, toggle: () => (wideSidewalks = !wideSidewalks) },
      { id: 'drain', label: '🌧️ Ливневая канализация с дождеприёмниками (1.0 м)', active: stormDrain, toggle: () => (stormDrain = !stormDrain) },
    ];

    const grid = document.createElement('div');
    grid.className = 'choice-list';
    for (const t of toggles) {
      const b = document.createElement('button');
      b.type = 'button';
      b.disabled = done;
      b.className = `choice-card ${t.active ? 'done' : ''}`;
      b.innerHTML = `<div class="choice-head"><span>${t.label}</span><span class="tag-pill ${t.active ? 'green' : 'amber'}">${t.active ? '✓ В ПРОЕКТЕ' : 'ДОБАВИТЬ'}</span></div>`;
      b.addEventListener('click', () => {
        if (done) return;
        ctx.audio.play('place');
        t.toggle();
        sync3D();
        render();
      });
      grid.appendChild(b);
    }
    ctx.container.appendChild(grid);

    if (!done) {
      addActionButton(ctx.actionsEl, 'УТВЕРДИТЬ ПОПЕРЕЧНЫЙ ПРОФИЛЬ', 'btn-primary', () => {
        if (allEnabled && fits) {
          done = true;
          sync3D();
          ctx.world.spawnBurst(-22, 1.0, 0, 0x10b981);
          ctx.audio.play('success');
          const bonus = !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
          ctx.applyDelta({ quality: 10, reliability: 8 }, 100 + bonus);
          ctx.setSiteStatus({
            stageTitle: 'Городской профиль спроектирован!',
            message: 'В 3D появились широкие тротуары, зелёная велодорожка и выделенная полоса ОТ.',
            tone: 'ok',
          });
          setEduFeedback(ctx.feedbackEl, {
            type: 'ok',
            summary: `Улица уложилась в ${total.toFixed(1)} м из ${limit} м (+${100 + bonus} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`,
            why: 'Оптимальная ширина автополос (7.0–8.0 м) успокаивает скорость в городе и освобождает место под тротуары, велодорожку и автобусную полосу.',
            practice: 'Современное проектирование городских улиц ориентировано на баланс всех участников движения, а не только личных авто.',
          });
          render();
        } else {
          ctx.audio.play('warning');
          ctx.applyDelta({ quality: scaledMetricPenalty(ctx, -3) }, -scaledPenalty(ctx, 10));
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: !allEnabled ? 'Включите все 4 элемента городской среды.' : `Превышена ширина коридора (${total.toFixed(1)} м > ${limit} м) — уменьшите ширину автополос!`,
            why: 'В плотной городской застройке ширина между фасадами зданий строго ограничена.',
            practice: 'Сужение автополос до 3.25–3.5 м повышает безопасность пешеходов и вмещает велодорожку.',
          });
        }
      });
    } else {
      addActionButton(ctx.actionsEl, 'ДАЛЕЕ: ОРГАНИЗАЦИЯ ДВИЖЕНИЯ (ОДД) →', 'btn-primary', () => {
        ctx.audio.play('click');
        ctx.onTaskComplete();
      });
    }
  };

  return {
    mount: () => {
      ctx.world.focusCamera('urban_street');
      sync3D();
      ctx.setHeader(
        'ЗАДАНИЕ 3 ИЗ 5 • ПРОФИЛЬ ГОРОДСКОЙ УЛИЦЫ',
        'Спроектируй городскую инфраструктуру',
        'Впишите полосу общественного транспорта, тротуары, велодорожку и ливнёвку в габарит улицы.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => 'Уменьшите ширину автополос до 7.0–8.0 м и включите все 4 элемента (итого 20–21 м).');
      ctx.showMentor('Посмотрите на 3D-улицу слева: каждый добавленный элемент сразу появляется на проспекте!');
      render();
    },
    forceComplete: () => {
      carLanesWidth = 7.5;
      busLane = true;
      bikeLane = true;
      wideSidewalks = true;
      stormDrain = true;
      done = true;
      sync3D();
      ctx.applyDelta({ quality: 10, reliability: 8 }, 100);
      ctx.onTaskComplete();
    },
  };
}

// ============================================================================
// ЗАДАНИЕ 4: «Размещение элементов организации движения (ОДД)» (Drag-and-drop -> 3D)
// ============================================================================
function urbanTask4(ctx: TaskContext): TaskController {
  const items: (DndItemDef & { key: 'lights' | 'crosswalk' | 'busstop' | 'signs'; why: string })[] = [
    {
      id: 'odd_lights',
      key: 'lights',
      label: 'Светофорный объект (Т.1 / П.1)',
      icon: '🚦',
      sub: 'На 4 углах перекрёстка',
      color: '#10b981',
      why: 'Светофоры разделяют конфликтующие потоки автомобилей и пешеходов во времени.',
    },
    {
      id: 'odd_cross',
      key: 'crosswalk',
      label: 'Пешеходный переход «Зебра»',
      icon: '🚸',
      sub: 'С островком и тактильной плиткой',
      color: '#f8fafc',
      why: 'Контрастная разметка 1.14.1 предупреждает водителей о выходе пешеходов.',
    },
    {
      id: 'odd_bus',
      key: 'busstop',
      label: 'Павильон остановки с заездным карманом',
      icon: '🚏',
      sub: 'У входа в Колледж РАДК',
      color: '#38bdf8',
      why: 'Заездной карман позволяет автобусу высаживать пассажиров, не блокируя полосу движения.',
    },
    {
      id: 'odd_signs',
      key: 'signs',
      label: 'Знаки приоритета и ограничение 40 км/ч',
      icon: '⛔',
      sub: 'Перед перекрёстком и переходом',
      color: '#f59e0b',
      why: 'Дорожные знаки дублируют режим движения и видны при снеге и дожде.',
    },
  ];

  const slots = [
    { slotId: 'os_1', acceptItemId: 'odd_lights', label: 'Точка 1: Центр перекрёстка (регулирование фаз)' },
    { slotId: 'os_2', acceptItemId: 'odd_cross', label: 'Точка 2: Подходы к перекрёстку (пешеходы)' },
    { slotId: 'os_3', acceptItemId: 'odd_bus', label: 'Точка 3: Выделенная полоса у колледжа' },
    { slotId: 'os_4', acceptItemId: 'odd_signs', label: 'Точка 4: Стойки до перекрёстка (информирование)' },
  ];

  const placedIds = new Set<string>();
  const scrambled = [items[2], items[0], items[3], items[1]];
  let selectedItemId: string | null = null;
  let cleanupDnd: (() => void) | null = null;

  const sync3D = () => {
    ctx.world.setUrbanState({
      visible: true,
      showSidewalks: true,
      showBikeLane: true,
      showBusLane: true,
      showTrafficLights: placedIds.has('odd_lights'),
      showCrosswalk: placedIds.has('odd_cross'),
      showBusStop: placedIds.has('odd_bus'),
      showSigns: placedIds.has('odd_signs'),
    });
  };

  const handleDrop = (itemId: string, slotId: string) => {
    const slot = slots.find((s) => s.slotId === slotId);
    const it = items.find((i) => i.id === itemId);
    if (!slot || !it) return;

    if (slot.acceptItemId !== itemId) {
      ctx.audio.play('warning');
      ctx.applyDelta({ reliability: scaledMetricPenalty(ctx, -2) }, -scaledPenalty(ctx, 5));
      setEduFeedback(ctx.feedbackEl, {
        type: 'warn',
        summary: `Элемент «${it.label}» должен размещаться в другой точке узла.`,
        why: 'Каждый элемент ОДД ставится строго по ГОСТ Р 52289 на видимом расстоянии до конфликтной зоны.',
        practice: 'Неправильное место остановки или знака снижает обзорность и создаёт аварийные ситуации.',
      });
      selectedItemId = null;
      render();
      return;
    }

    placedIds.add(itemId);
    selectedItemId = null;
    const allDone = placedIds.size === 4;
    sync3D();
    ctx.world.spawnBurst(-22, 1.5, 0, 0xfbbf24);
    ctx.audio.play(allDone ? 'success' : 'place');
    const bonus = allDone && !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
    ctx.applyDelta({ reliability: 4, quality: 3 }, 25 + bonus);
    setEduFeedback(ctx.feedbackEl, {
      type: 'ok',
      summary: allDone
        ? `Все элементы ОДД установлены на 3D-перекрёстке (+${25 + bonus} очков)!`
        : `Установлено: «${it.label}» (+25 очков).`,
      why: it.why,
      practice: 'Комплексное обустройство ОДД снижает аварийность на перекрёстках в разы.',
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
        placedItem: placedIds.has(s.acceptItemId) ? items.find((i) => i.id === s.acceptItemId) ?? null : null,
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
      slotsLabel: 'Зоны установки элементов организации движения (ОДД):',
    });

    if (placedIds.size === 4) {
      addActionButton(ctx.actionsEl, 'ДАЛЕЕ: ПРОВЕРКА СХЕМЫ ДВИЖЕНИЯ →', 'btn-primary', () => {
        ctx.audio.play('click');
        ctx.onTaskComplete();
      });
    }
  });

  return {
    mount: () => {
      ctx.world.focusCamera('urban_street');
      sync3D();
      ctx.setHeader(
        'ЗАДАНИЕ 4 ИЗ 5 • ОРГАНИЗАЦИЯ ДВИЖЕНИЯ',
        'Размести элементы безопасности и ОДД',
        'Установите светофоры, зебру, остановочный павильон и дорожные знаки на городском перекрёстке.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => 'Точка 1 → Светофоры; Точка 2 → Зебра; Точка 3 → Павильон остановки; Точка 4 → Дорожные знаки.');
      ctx.showMentor('Обустройте перекрёсток по стандарту — каждый объект сразу появится в 3D!');
      render();
    },
    forceComplete: () => {
      items.forEach((i) => placedIds.add(i.id));
      sync3D();
      ctx.applyDelta({ reliability: 16, quality: 12 }, 100);
      ctx.onTaskComplete();
    },
    cleanup: () => {
      if (cleanupDnd) cleanupDnd();
    },
  };
}

// ============================================================================
// ЗАДАНИЕ 5: «Проверка работоспособности транспортной схемы» (Симулятор фаз светофора)
// ============================================================================
function urbanTask5(ctx: TaskContext): TaskController {
  let greenMain = 20; // optimal 32..42 s
  let greenCross = 30; // optimal 18..24 s
  let greenPed = 8; // optimal 14..20 s
  let simTested = false;
  let passed = false;

  const computeStats = () => {
    const cycle = greenMain + greenCross + greenPed;
    const mainOk = greenMain >= 32 && greenMain <= 42;
    const crossOk = greenCross >= 18 && greenCross <= 24;
    const pedOk = greenPed >= 14 && greenPed <= 20;
    const delaySec = Math.round(14 + Math.abs(greenMain - 36) * 0.9 + Math.abs(greenCross - 20) * 0.8);
    const pedSafe = greenPed >= 14;
    return { cycle, mainOk, crossOk, pedOk, delaySec, pedSafe, allOk: mainOk && crossOk && pedOk };
  };

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';
    const st = computeStats();

    appendModelNote(
      ctx.container,
      'настройте длительность трёх фаз светофорного цикла, чтобы устранить затор на проспекте и дать пешеходам безопасные ≥14 сек.'
    );

    const panel = document.createElement('div');
    panel.className = 'lab-bench';
    panel.innerHTML = `
      <div class="lab-readout">
        <div class="choice-meta">
          <span class="tag-pill ${st.delaySec <= 20 ? 'green' : 'red'}">Средняя задержка: ${st.delaySec} сек (норма ≤ 20 сек)</span>
          <span class="tag-pill ${st.pedSafe ? 'green' : 'red'}">Пешеходная фаза: ${st.pedSafe ? 'Безопасно ✓' : 'Опасно мало!'}</span>
          <span class="tag-pill">Цикл: ${st.cycle} с</span>
        </div>
      </div>
      <div class="slider-row">
        <div class="slider-top"><span>Фаза 1: Главный проспект + ОТ (норма 32–42 с):</span><span class="slider-val-label">${greenMain} с</span></div>
        <input id="u-ph1" type="range" min="15" max="50" step="1" value="${greenMain}" ${passed ? 'disabled' : ''} />
      </div>
      <div class="slider-row">
        <div class="slider-top"><span>Фаза 2: Поперечная улица (норма 18–24 с):</span><span class="slider-val-label">${greenCross} с</span></div>
        <input id="u-ph2" type="range" min="10" max="40" step="1" value="${greenCross}" ${passed ? 'disabled' : ''} />
      </div>
      <div class="slider-row">
        <div class="slider-top"><span>Фаза 3: Выделенная пешеходная (норма 14–20 с):</span><span class="slider-val-label">${greenPed} с</span></div>
        <input id="u-ph3" type="range" min="6" max="28" step="1" value="${greenPed}" ${passed ? 'disabled' : ''} />
      </div>
    `;
    ctx.container.appendChild(panel);

    panel.querySelector('#u-ph1')?.addEventListener('input', (e) => {
      greenMain = Number((e.target as HTMLInputElement).value);
      render();
    });
    panel.querySelector('#u-ph2')?.addEventListener('input', (e) => {
      greenCross = Number((e.target as HTMLInputElement).value);
      render();
    });
    panel.querySelector('#u-ph3')?.addEventListener('input', (e) => {
      greenPed = Number((e.target as HTMLInputElement).value);
      render();
    });

    if (!passed) {
      addActionButton(ctx.actionsEl, simTested ? 'ПРОВЕРИТЬ СХЕМУ ПОВТОРНО' : 'ЗАПУСТИТЬ 3D-СИМУЛЯЦИЮ ДВИЖЕНИЯ', 'btn-primary', () => {
        simTested = true;
        const cur = computeStats();
        ctx.world.setUrbanState({
          visible: true,
          showSidewalks: true,
          showBikeLane: true,
          showBusLane: true,
          showTrafficLights: true,
          showCrosswalk: true,
          showBusStop: true,
          showSigns: true,
          simRunning: true,
        });
        ctx.world.setTrafficEnabled(true);

        if (cur.allOk) {
          passed = true;
          ctx.world.spawnBurst(-22, 1.5, 0, 0x10b981);
          ctx.audio.play('success');
          const bonus = !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
          ctx.applyDelta({ schedule: 12, reliability: 12 }, 110 + bonus);
          ctx.setSiteStatus({
            stageTitle: 'Транспортная схема работает идеально!',
            message: 'Светофорный узел пропускает поток без заторов, пешеходная фаза защищена.',
            tone: 'ok',
          });
          setEduFeedback(ctx.feedbackEl, {
            type: 'ok',
            summary: `Схема прошла проверку на пропускную способность (+${110 + bonus} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`,
            why: `Цикл ${cur.cycle} с (главная ${greenMain} с / поперечная ${greenCross} с / пешеходы ${greenPed} с) держит задержку ${cur.delaySec} сек ≤ 20 сек.`,
            practice: 'Перед открытием городской улицы инженеры тестируют светофорное регулирование и пофазный разъезд.',
          });
          ctx.showMentor('Поток пошёл свободно и безопасно! Городские пути сообщения готовы к работе.');
          render();
        } else {
          ctx.audio.play('warning');
          ctx.applyDelta({ schedule: scaledMetricPenalty(ctx, -3) }, -scaledPenalty(ctx, 10));
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: `Схема даёт сбой: задержка ${cur.delaySec} с или короткая пешеходная фаза.`,
            why: 'Выведите главный проспект в диапазон 32–42 с, поперечную улицу в 18–24 с, а пешеходов в 14–20 с.',
            practice: 'Несбалансированный цикл создаёт хвосты пробок до соседних перекрёстков.',
          });
        }
      });
    } else {
      addActionButton(ctx.actionsEl, 'ЗАВЕРШИТЬ ГОРОДСКОЙ ПРОЕКТ →', 'btn-primary', () => {
        ctx.audio.play('click');
        ctx.onTaskComplete();
      });
    }
  };

  return {
    mount: () => {
      ctx.world.focusCamera('urban_street');
      ctx.world.setUrbanState({
        visible: true,
        showSidewalks: true,
        showBikeLane: true,
        showBusLane: true,
        showTrafficLights: true,
        showCrosswalk: true,
        showBusStop: true,
        showSigns: true,
        simRunning: true,
      });
      ctx.world.setTrafficEnabled(true);
      ctx.setHeader(
        'ЗАДАНИЕ 5 ИЗ 5 • ПРОВЕРКА СХЕМЫ',
        'Проверь работу транспортной схемы',
        'Настройте длительность фаз светофора на перекрёстке и запустите 3D-проверку пропускной способности.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => 'Установите: Фаза 1 = 36 с, Фаза 2 = 20 с, Фаза 3 = 16 с и нажмите «Запустить симуляцию».');
      ctx.showMentor('Посмотрите, как ожили светофоры и транспорт в 3D — настройте цикл без пробок!');
      render();
    },
    forceComplete: () => {
      greenMain = 36;
      greenCross = 20;
      greenPed = 16;
      passed = true;
      ctx.applyDelta({ schedule: 12, reliability: 12 }, 110);
      ctx.onTaskComplete();
    },
  };
}

export const URBAN_TASKS = [urbanTask1, urbanTask2, urbanTask3, urbanTask4, urbanTask5];
