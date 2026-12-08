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
  const isBeg = ctx.difficulty === 'beginner';
  const isExp = ctx.difficulty === 'expert';

  interface NetworkLink {
    id: string;
    name: string;
    load: string;
    currentClass: 'magistral' | 'local' | 'transit';
    expectedClass: 'magistral' | 'local' | 'transit';
    why: string;
  }

  const baseLinks: NetworkLink[] = [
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
      currentClass: isExp ? 'magistral' : 'local',
      expectedClass: 'local',
      why: 'Для жилых дворов достаточно спокойной улицы местного значения с ограничением скорости 20–30 км/ч.',
    },
  ];

  if (isExp) {
    baseLinks.push({
      id: 'l_tpu',
      name: 'Выезд с ТПУ и автовокзала на проспект',
      load: '48 автобусов/ч + пересадка пассажиров',
      currentClass: 'local',
      expectedClass: 'transit',
      why: 'Узел ТПУ обслуживает интенсивный поток общественного транспорта и требует выделенного режима ООТ.',
    });
  }

  const links: NetworkLink[] = isBeg ? baseLinks.slice(0, 2) : baseLinks;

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
      `изучите схему городской транспортной сети и назначьте правильную категорию каждому из ${links.length} участков.`
    );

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
        isBeg ? 'Классифицируй 2 главных участка сети' : isExp ? 'Полный аудит 4 узлов городской сети' : 'Проанализируй карту городской сети',
        `Определите функциональный класс ${links.length} городских улиц для снятия перегрузок и защиты пешеходной зоны.`
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() =>
        isBeg
          ? 'Проспект Автодорожников → Магистральная; Улица у Колледжа → Улица ООТ.'
          : isExp
            ? 'Проспект → Магистральная; Колледж и Выезд с ТПУ → Улица ООТ; Проезд «Тихий» → Местная.'
            : 'Проспект Автодорожников → Магистральная; Улица у Колледжа → Улица ООТ; Проезд «Тихий» → Местная.'
      );
      ctx.setSiteStatus({
        stageTitle: 'Городская сеть • Анализ нагрузки',
        message: `Классифицируйте ${links.length} участка городской дорожной сети.`,
        nextHint: `Выберите категории для ${links.length} участков и утвердите схему.`,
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
  const isBeg = ctx.difficulty === 'beginner';
  const isExp = ctx.difficulty === 'expert';

  interface UrbanRouteOpt {
    id: 'direct' | 'transit' | 'bypass';
    title: string;
    time: string;
    coverage: string;
    safety: string;
    optimal: boolean;
    why: string;
  }

  const routes: UrbanRouteOpt[] = isBeg
    ? [
        {
          id: 'direct',
          title: 'Вариант А: Узкий проезд через жилой двор',
          time: '10 мин',
          coverage: 'Без остановки у ТПУ',
          safety: 'Низкая (рядом детская площадка)',
          optimal: false,
          why: 'Транзитный поток через жилой двор небезопасен для пешеходов и не связывает вокзал.',
        },
        {
          id: 'transit',
          title: 'Вариант Б: Главный проспект с полосой автобусов (Жилой массив → Колледж → Мост)',
          time: '7 мин',
          coverage: '100% ключевых точек',
          safety: 'Высокая (выделенная полоса ОТ)',
          optimal: true,
          why: 'Выделенный коридор безопасно соединяет жилой район, колледж и выезд на мост без пробок.',
        },
      ]
    : isExp
      ? [
          {
            id: 'direct',
            title: 'Коридор А: Сквозной проезд через исторический квартал',
            time: '11 мин',
            coverage: '2 из 4 узлов (без ж/д станции)',
            safety: 'Низкая (узкие дворы)',
            optimal: false,
            why: 'Историческая застройка не позволяет расширить проезжую часть, а ж/д станция остаётся отрезанной.',
          },
          {
            id: 'bypass',
            title: 'Коридор Б: Внешний обход без заезда к колледжу',
            time: '15 мин',
            coverage: 'Нет остановки у Колледжа РАДК',
            safety: 'Средняя',
            optimal: false,
            why: 'Студентам придётся идти 1.4 км пешком — маршрут не решает задачу доступности колледжа.',
          },
          {
            id: 'transit',
            title: 'Коридор В: Скоростной BRT-коридор (Микрорайон → Колледж → ТПУ/ЖД → Мост)',
            time: '6.5 мин',
            coverage: '100% (4 из 4 узлов + пересадка на электричку)',
            safety: 'Высокая (обособленная полоса ОТ)',
            optimal: true,
            why: 'Обособленный BRT-коридор связывает новый микрорайон, колледж, ж/д станцию и мост без пробок и сноса скверов.',
          },
        ]
      : [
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
      isExp
        ? 'выберите скоростной коридор, объединяющий новый микрорайон, Колледж РАДК, ж/д станцию/ТПУ и выезд на мост.'
        : 'выберите городской маршрут, соединяющий Жилой массив, Колледж РАДК, ТПУ и выезд на магистраль (линия сразу обновляется в 3D).'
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
        isBeg
          ? 'Выбери безопасный маршрут к колледжу'
          : isExp
            ? 'Спроектируй BRT-коридор с ж/д узлом'
            : 'Соедини ключевые городские объекты',
        isBeg
          ? 'Сравните 2 маршрута и выберите безопасный коридор с полосой автобусов для связи жилого массива, колледжа и моста.'
          : isExp
            ? 'Выберите оптимальный транспортный коридор для нового микрорайона, колледжа, ж/д станции и моста.'
            : 'Выберите транспортный коридор, который объединяет жилой район, колледж, ТПУ и выход на мост.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() =>
        isBeg
          ? 'Вариант Б (главный проспект с полосой автобусов) безопаснее и связывает все ключевые точки за 7 минут.'
          : isExp
            ? 'Коридор В (скоростной BRT) охватывает все 4 узла (включая ж/д станцию) за 6.5 мин без сноса кварталов.'
            : 'Коридор Б охватывает 100% объектов за 7 минут и разделяет потоки без сноса сквера.'
      );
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
// ЗАДАНИЕ 3: «Проектирование участка городской дорожной инфраструктуры»
// ============================================================================
function urbanTask3(ctx: TaskContext): TaskController {
  const isBeg = ctx.difficulty === 'beginner';
  const isExp = ctx.difficulty === 'expert';

  let busLane = false;
  let bikeLane = isBeg; // Beginner focuses on 3 core items
  let wideSidewalks = false;
  let stormDrain = false;
  let carLanesWidth = 10;
  let done = false;

  const limit = isExp ? 20.5 : isBeg ? 24.0 : 22.0;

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
    const fits = total <= limit;
    const allEnabled = busLane && bikeLane && wideSidewalks && stormDrain;

    appendModelNote(
      ctx.container,
      isExp
        ? `исторический центр — узкий коридор ${limit} м! Сузьте автополосы до 6.5–7.5 м и вместите все 4 элемента городской среды.`
        : `уложите все городские элементы инфраструктуры в «красные линии» улицы шириной ${limit} м.`
    );

    const bar = document.createElement('div');
    bar.className = 'lab-readout';
    bar.innerHTML = `
      <div class="choice-meta">
        <span class="tag-pill ${fits ? 'green' : 'red'}">Ширина профиля: ${total.toFixed(1)} / ${limit} м</span>
        <span class="tag-pill ${allEnabled ? 'green' : 'amber'}">${allEnabled ? 'Полная инфраструктура ✓' : 'Включите все элементы'}</span>
      </div>
      <div class="gauge-bar"><div class="gauge-fill" style="width:${Math.min(100, (total / limit) * 100)}%;background:${fits ? '#10b981' : '#f43f5e'}"></div></div>
    `;
    ctx.container.appendChild(bar);

    const sliderBox = document.createElement('div');
    sliderBox.className = 'slider-row';
    sliderBox.innerHTML = `
      <div class="slider-top"><span>Ширина автополос (${isExp ? 'цель 6.5–7.5 м' : '2 полосы = 7–8 м'}):</span><span class="slider-val-label">${carLanesWidth.toFixed(1)} м</span></div>
      <input id="urb-car-w" type="range" min="6.5" max="11" step="0.5" value="${carLanesWidth}" ${done ? 'disabled' : ''} />
    `;
    sliderBox.querySelector<HTMLInputElement>('#urb-car-w')!.addEventListener('input', (e) => {
      carLanesWidth = Number((e.target as HTMLInputElement).value);
      render();
    });
    ctx.container.appendChild(sliderBox);

    const allToggles = [
      { id: 'bus', label: '🚌 Выделенная полоса ОТ (3.5 м)', active: busLane, toggle: () => (busLane = !busLane) },
      { id: 'bike', label: '🚲 Велодорожка вдоль улицы (2.5 м)', active: bikeLane, toggle: () => (bikeLane = !bikeLane) },
      { id: 'walk', label: '🚶 Широкие тротуары с тактильной плиткой (6.0 м)', active: wideSidewalks, toggle: () => (wideSidewalks = !wideSidewalks) },
      { id: 'drain', label: '🌧️ Ливневая канализация с дождеприёмниками (1.0 м)', active: stormDrain, toggle: () => (stormDrain = !stormDrain) },
    ];
    const toggles = isBeg ? allToggles.filter((t) => t.id !== 'bike') : allToggles;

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
            message: 'В 3D появились широкие тротуары, велодорожка и выделенная полоса ОТ.',
            tone: 'ok',
          });
          setEduFeedback(ctx.feedbackEl, {
            type: 'ok',
            summary: `Улица уложилась в ${total.toFixed(1)} м из ${limit} м (+${100 + bonus} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`,
            why: 'Оптимальная ширина автополос успокаивает скорость в городе и освобождает место под тротуары, велодорожку и автобусную полосу.',
            practice: 'Современное проектирование городских улиц ориентировано на баланс всех участников движения, а не только личных авто.',
          });
          render();
        } else {
          ctx.audio.play('warning');
          ctx.applyDelta({ quality: scaledMetricPenalty(ctx, -3) }, -scaledPenalty(ctx, 10));
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: !allEnabled ? 'Включите все элементы городской среды.' : `Превышена ширина коридора (${total.toFixed(1)} м > ${limit} м) — уменьшите ширину автополос!`,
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
        isBeg ? 'Спроектируй широкий проспект (24 м)' : isExp ? 'Стеснённый профиль центра (20.5 м)' : 'Спроектируй городскую инфраструктуру',
        `Впишите элементы городской среды в «красные линии» улицы шириной ${limit} м.`
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() =>
        isExp
          ? 'Уменьшите ширину автополос до 6.5–7.5 м и включите все 4 элемента (итого 19.5–20.5 м).'
          : 'Уменьшите ширину автополос до 7.0–8.0 м и включите все элементы инфраструктуры.'
      );
      ctx.showMentor('Посмотрите на 3D-улицу слева: каждый добавленный элемент сразу появляется на проспекте!');
      render();
    },
    forceComplete: () => {
      carLanesWidth = 7.0;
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
  const isBeg = ctx.difficulty === 'beginner';
  const isExp = ctx.difficulty === 'expert';

  const allItems: (DndItemDef & { key: 'lights' | 'crosswalk' | 'busstop' | 'signs'; why: string })[] = [
    {
      id: 'odd_lights',
      key: 'lights',
      label: isExp ? 'Контроллер Т.1/П.1 с обратным отсчётом' : 'Светофорный объект (Т.1 / П.1)',
      icon: '🚦',
      sub: isExp ? 'Адаптивное пофазное управление' : 'На 4 углах перекрёстка',
      color: '#10b981',
      why: 'Светофоры разделяют конфликтующие потоки автомобилей и пешеходов во времени.',
    },
    {
      id: 'odd_cross',
      key: 'crosswalk',
      label: isExp ? 'Приподнятый переход 1.14.1 с островком' : 'Пешеходный переход «Зебра»',
      icon: '🚸',
      sub: isExp ? 'Термопластик + тактильная плитка' : 'С островком и тактильной плиткой',
      color: '#f8fafc',
      why: 'Контрастная разметка 1.14.1 предупреждает водителей о выходе пешеходов.',
    },
    {
      id: 'odd_bus',
      key: 'busstop',
      label: isExp ? 'Остановочный карман BRT с навигацией' : 'Павильон остановки с заездным карманом',
      icon: '🚏',
      sub: isExp ? 'Выделенная полоса у ТПУ и РАДК' : 'У входа в Колледж РАДК',
      color: '#38bdf8',
      why: 'Заездной карман позволяет автобусу высаживать пассажиров, не блокируя полосу движения.',
    },
    {
      id: 'odd_signs',
      key: 'signs',
      label: isExp ? 'Комплекс знаков 5.19 / 3.24 (40 км/ч)' : 'Знаки приоритета и ограничение 40 км/ч',
      icon: '⛔',
      sub: isExp ? 'Флуоресцентный фон ГОСТ Р 52289' : 'Перед перекрёстком и переходом',
      color: '#f59e0b',
      why: 'Дорожные знаки дублируют режим движения и видны при снеге и дожде.',
    },
  ];

  const items = isBeg ? allItems.slice(0, 3) : allItems;
  const totalCount = items.length;

  const slots = isBeg
    ? [
        { slotId: 'os_1', acceptItemId: 'odd_lights', label: 'Точка 1: Центр перекрёстка (светофоры)' },
        { slotId: 'os_2', acceptItemId: 'odd_cross', label: 'Точка 2: Подходы к перекрёстку (пешеходы)' },
        { slotId: 'os_3', acceptItemId: 'odd_bus', label: 'Точка 3: Выделенная полоса у колледжа (остановка)' },
      ]
    : isExp
      ? [
          { slotId: 'os_1', acceptItemId: 'odd_lights', label: 'Конфликтная точка: Временное разделение потоков' },
          { slotId: 'os_2', acceptItemId: 'odd_cross', label: 'Створ перекрёстка: Защита пешеходного маршрута' },
          { slotId: 'os_3', acceptItemId: 'odd_bus', label: 'Зона посадки у ТПУ: Безопасный заезд автобусов' },
          { slotId: 'os_4', acceptItemId: 'odd_signs', label: 'Подход 50 м до узла: Заблаговременное информирование' },
        ]
      : [
          { slotId: 'os_1', acceptItemId: 'odd_lights', label: 'Точка 1: Центр перекрёстка (регулирование фаз)' },
          { slotId: 'os_2', acceptItemId: 'odd_cross', label: 'Точка 2: Подходы к перекрёстку (пешеходы)' },
          { slotId: 'os_3', acceptItemId: 'odd_bus', label: 'Точка 3: Выделенная полоса у колледжа' },
          { slotId: 'os_4', acceptItemId: 'odd_signs', label: 'Точка 4: Стойки до перекрёстка (информирование)' },
        ];

  const placedIds = new Set<string>();
  const scrambled = isBeg ? [items[2], items[0], items[1]] : [items[2], items[0], items[3], items[1]];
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
      showSigns: isBeg ? true : placedIds.has('odd_signs'),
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
    const allDone = placedIds.size === totalCount;
    sync3D();
    ctx.world.spawnBurst(-22, 1.5, 0, 0xfbbf24);
    ctx.audio.play(allDone ? 'success' : 'place');
    const bonus = allDone && !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
    const basePts = isBeg ? 33 : 25;
    ctx.applyDelta({ reliability: 4, quality: 3 }, basePts + bonus);
    setEduFeedback(ctx.feedbackEl, {
      type: 'ok',
      summary: allDone
        ? `Все элементы ОДД установлены на 3D-перекрёстке (+${basePts + bonus} очков)!`
        : `Установлено: «${it.label}» (+${basePts} очков).`,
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
      slotsLabel: isExp ? 'Схема ОДД узла по ГОСТ Р 52289 (подберите по назначению):' : 'Зоны установки элементов организации движения (ОДД):',
    });

    if (placedIds.size === totalCount) {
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
        isBeg
          ? 'Обустрой перекрёсток (3 элемента)'
          : isExp
            ? 'Комплексная схема ОДД у ТПУ (ГОСТ Р 52289)'
            : 'Размести элементы безопасности и ОДД',
        isBeg
          ? 'Установите 3 базовых элемента безопасности (светофоры, зебру и остановку) на перекрёстке у колледжа.'
          : isExp
            ? 'Без подсказок номеров точек разместите 4 элемента ОДД в соответствии с их инженерной функцией по ГОСТ Р 52289.'
            : 'Установите светофоры, зебру, остановочный павильон и дорожные знаки на городском перекрёстке.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() =>
        isBeg
          ? 'Точка 1 → Светофоры; Точка 2 → Зебра; Точка 3 → Павильон остановки.'
          : 'Конфликтная точка → Светофоры; Створ перекрёстка → Зебра; Зона посадки → Остановка; Подход 50 м → Знаки.'
      );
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
  const isBeg = ctx.difficulty === 'beginner';
  const isExp = ctx.difficulty === 'expert';

  const mainMin = isBeg ? 28 : isExp ? 38 : 32;
  const mainMax = isBeg ? 44 : isExp ? 44 : 42;
  const crossMin = isBeg ? 16 : isExp ? 14 : 18;
  const crossMax = isBeg ? 26 : isExp ? 18 : 24;
  const pedMin = isExp ? 18 : 14;
  const pedMax = isBeg ? 22 : isExp ? 22 : 20;
  const maxDelay = isBeg ? 24 : isExp ? 18 : 20;
  const maxCycle = isExp ? 82 : 95;

  let greenMain = 20;
  let greenCross = 30;
  let greenPed = 8;
  let simTested = false;
  let passed = false;

  const computeStats = () => {
    const cycle = greenMain + greenCross + greenPed;
    const mainOk = greenMain >= mainMin && greenMain <= mainMax;
    const crossOk = greenCross >= crossMin && greenCross <= crossMax;
    const pedOk = greenPed >= pedMin && greenPed <= pedMax;
    const cycleOk = cycle <= maxCycle;
    const optMain = Math.round((mainMin + mainMax) / 2);
    const optCross = Math.round((crossMin + crossMax) / 2);
    const delaySec = Math.round(13 + Math.abs(greenMain - optMain) * 0.9 + Math.abs(greenCross - optCross) * 0.8);
    const pedSafe = greenPed >= pedMin;
    return { cycle, mainOk, crossOk, pedOk, cycleOk, delaySec, pedSafe, allOk: mainOk && crossOk && pedOk && cycleOk && delaySec <= maxDelay };
  };

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';
    const st = computeStats();

    appendModelNote(
      ctx.container,
      isExp
        ? `утренний пик у школы и колледжа: настройте фазы так, чтобы уложиться в цикл ≤ ${maxCycle} с, задержку ≤ ${maxDelay} с и дать пешеходам ≥ ${pedMin} с.`
        : `настройте длительность трёх фаз светофорного цикла, чтобы устранить затор на проспекте и дать пешеходам безопасные ≥ ${pedMin} сек.`
    );

    const panel = document.createElement('div');
    panel.className = 'lab-bench';
    panel.innerHTML = `
      <div class="lab-readout">
        <div class="choice-meta">
          <span class="tag-pill ${st.delaySec <= maxDelay ? 'green' : 'red'}">Средняя задержка: ${st.delaySec} сек (норма ≤ ${maxDelay} сек)</span>
          <span class="tag-pill ${st.pedSafe ? 'green' : 'red'}">Пешеходная фаза: ${st.pedSafe ? 'Безопасно ✓' : `Нужно ≥ ${pedMin} с!`}</span>
          <span class="tag-pill ${st.cycleOk ? '' : 'red'}">Цикл: ${st.cycle} с${isExp ? ` (≤ ${maxCycle})` : ''}</span>
        </div>
      </div>
      <div class="slider-row">
        <div class="slider-top"><span>Фаза 1: Главный проспект + ОТ (норма ${mainMin}–${mainMax} с):</span><span class="slider-val-label">${greenMain} с</span></div>
        <input id="u-ph1" type="range" min="15" max="50" step="1" value="${greenMain}" ${passed ? 'disabled' : ''} />
      </div>
      <div class="slider-row">
        <div class="slider-top"><span>Фаза 2: Поперечная улица (норма ${crossMin}–${crossMax} с):</span><span class="slider-val-label">${greenCross} с</span></div>
        <input id="u-ph2" type="range" min="10" max="40" step="1" value="${greenCross}" ${passed ? 'disabled' : ''} />
      </div>
      <div class="slider-row">
        <div class="slider-top"><span>Фаза 3: Выделенная пешеходная (норма ${pedMin}–${pedMax} с):</span><span class="slider-val-label">${greenPed} с</span></div>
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
            why: `Цикл ${cur.cycle} с (главная ${greenMain} с / поперечная ${greenCross} с / пешеходы ${greenPed} с) держит задержку ${cur.delaySec} сек ≤ ${maxDelay} сек.`,
            practice: 'Перед открытием городской улицы инженеры тестируют светофорное регулирование и пофазный разъезд.',
          });
          ctx.showMentor('Поток пошёл свободно и безопасно! Городские пути сообщения готовы к работе.');
          render();
        } else {
          ctx.audio.play('warning');
          ctx.applyDelta({ schedule: scaledMetricPenalty(ctx, -3) }, -scaledPenalty(ctx, 10));
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: `Схема даёт сбой: задержка ${cur.delaySec} с, цикл ${cur.cycle} с или короткая пешеходная фаза.`,
            why: `Выведите главный проспект в ${mainMin}–${mainMax} с, поперечную улицу в ${crossMin}–${crossMax} с, пешеходов в ${pedMin}–${pedMax} с${isExp ? ` (цикл ≤ ${maxCycle} с)` : ''}.`,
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
        isBeg ? 'Настрой светофор (дневной режим)' : isExp ? 'Режим утреннего пика и школьного перехода' : 'Проверь работу транспортной схемы',
        'Настройте длительность фаз светофора на перекрёстке и запустите 3D-проверку пропускной способности.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => `Установите: Фаза 1 = ${Math.round((mainMin + mainMax) / 2)} с, Фаза 2 = ${Math.round((crossMin + crossMax) / 2)} с, Фаза 3 = ${Math.round((pedMin + pedMax) / 2)} с и нажмите «Запустить симуляцию».`);
      ctx.showMentor('Посмотрите, как ожили светофоры и транспорт в 3D — настройте цикл без пробок!');
      render();
    },
    forceComplete: () => {
      greenMain = Math.round((mainMin + mainMax) / 2);
      greenCross = Math.round((crossMin + crossMax) / 2);
      greenPed = Math.round((pedMin + pedMax) / 2);
      passed = true;
      ctx.applyDelta({ schedule: 12, reliability: 12 }, 110);
      ctx.onTaskComplete();
    },
  };
}

export const URBAN_TASKS = [urbanTask1, urbanTask2, urbanTask3, urbanTask4, urbanTask5];
