import type { RoadLayer, RoadMachineId } from '../world3d';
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
// ЗАДАНИЕ 1: «Проложи маршрут» (Интерактивная карта рельефа + 3D трасса)
// ============================================================================
function roadTask1(ctx: TaskContext): TaskController {
  interface MapNode {
    id: string;
    col: number;
    xPct: number;
    yPct: number;
    label: string;
    hazard?: 'hill' | 'swamp' | 'grove';
    slope: number;
    worldPos: [number, number, number];
  }

  const nodes: MapNode[] = [
    { id: 'start', col: 0, xPct: 11, yPct: 50, label: 'А (Запад)', slope: 1.5, worldPos: [-24, 0.8, 0] },
    { id: 'bridge', col: 1, xPct: 31, yPct: 50, label: 'Мост', slope: 2.0, worldPos: [0, 2.5, 0] },
    { id: 'n1_hill', col: 2, xPct: 51, yPct: 19, label: 'Холм 12%', hazard: 'hill', slope: 12.0, worldPos: [12, 3.8, -11.5] },
    { id: 'n1_val', col: 2, xPct: 51, yPct: 50, label: 'Долина 2%', slope: 2.2, worldPos: [12, 0.9, 0] },
    { id: 'n1_swamp', col: 2, xPct: 51, yPct: 81, label: 'Болото', hazard: 'swamp', slope: 1.0, worldPos: [13, 0.7, 10.5] },
    { id: 'n2_grove', col: 3, xPct: 71, yPct: 23, label: 'Роща', hazard: 'grove', slope: 4.5, worldPos: [21, 1.4, -9] },
    { id: 'n2_plain', col: 3, xPct: 71, yPct: 50, label: 'Равнина', slope: 1.8, worldPos: [22, 0.8, 0] },
    { id: 'end', col: 4, xPct: 89, yPct: 50, label: 'Б (Восток)', slope: 1.5, worldPos: [28, 0.8, 0] },
  ];

  // Player picks col 2 node and col 3 node to connect A -> Bridge -> col2 -> col3 -> B
  let pickCol2 = 'n1_swamp';
  let pickCol3 = 'n2_plain';
  let done = false;

  const getPathNodes = (): MapNode[] => {
    const n0 = nodes.find((n) => n.id === 'start')!;
    const n1 = nodes.find((n) => n.id === 'bridge')!;
    const n2 = nodes.find((n) => n.id === pickCol2)!;
    const n3 = nodes.find((n) => n.id === pickCol3)!;
    const n4 = nodes.find((n) => n.id === 'end')!;
    return [n0, n1, n2, n3, n4];
  };

  const sync3DRoute = () => {
    const path = getPathNodes();
    const hasHazard = path.some((n) => Boolean(n.hazard));
    const color = done ? 0x10b981 : hasHazard ? 0xf43f5e : 0x38bdf8;
    ctx.world.setCustomRoutePoints(
      path.map((p) => p.worldPos),
      color
    );
  };

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';
    const path = getPathNodes();
    const hazards = path.filter((n) => n.hazard);
    const maxSlope = Math.max(...path.map((n) => n.slope));

    const mapWrap = document.createElement('div');
    mapWrap.className = 'route-map-wrap';

    // SVG terrain map
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 400 180');
    svg.classList.add('route-map-svg');

    // Terrain features
    const river = document.createElementNS(svgNS, 'path');
    river.setAttribute('d', 'M 116 0 Q 104 90 124 180 L 146 180 Q 126 90 138 0 Z');
    river.setAttribute('fill', '#0284c7');
    river.setAttribute('opacity', '0.7');
    svg.appendChild(river);

    const hill = document.createElementNS(svgNS, 'ellipse');
    hill.setAttribute('cx', '204');
    hill.setAttribute('cy', '34');
    hill.setAttribute('rx', '48');
    hill.setAttribute('ry', '23');
    hill.setAttribute('fill', '#92400e');
    hill.setAttribute('opacity', '0.55');
    svg.appendChild(hill);

    const swamp = document.createElementNS(svgNS, 'ellipse');
    swamp.setAttribute('cx', '204');
    swamp.setAttribute('cy', '145');
    swamp.setAttribute('rx', '50');
    swamp.setAttribute('ry', '23');
    swamp.setAttribute('fill', '#3f6212');
    swamp.setAttribute('opacity', '0.65');
    svg.appendChild(swamp);

    const grove = document.createElementNS(svgNS, 'ellipse');
    grove.setAttribute('cx', '284');
    grove.setAttribute('cy', '41');
    grove.setAttribute('rx', '34');
    grove.setAttribute('ry', '20');
    grove.setAttribute('fill', '#166534');
    grove.setAttribute('opacity', '0.7');
    svg.appendChild(grove);

    // Drawn route polyline
    const poly = document.createElementNS(svgNS, 'polyline');
    poly.setAttribute(
      'points',
      path.map((p) => `${(p.xPct / 100) * 400},${(p.yPct / 100) * 180}`).join(' ')
    );
    poly.setAttribute('fill', 'none');
    poly.setAttribute('stroke', hazards.length === 0 ? '#34d399' : '#fbbf24');
    poly.setAttribute('stroke-width', '5');
    poly.setAttribute('stroke-linecap', 'round');
    poly.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(poly);

    mapWrap.appendChild(svg);

    // Interactive waypoint buttons overlaid on map
    for (const n of nodes) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isSelected = path.some((p) => p.id === n.id);
      const isFixed = n.col === 0 || n.col === 1 || n.col === 4;
      btn.className = `map-node-btn ${isSelected ? 'selected' : ''} ${n.hazard ? 'hazard' : ''} ${isFixed ? 'fixed' : ''}`;
      btn.style.left = `${n.xPct}%`;
      btn.style.top = `${n.yPct}%`;
      btn.textContent = n.label;
      btn.disabled = done || isFixed;
      btn.addEventListener('click', () => {
        if (done || isFixed) return;
        ctx.audio.play('click');
        if (n.col === 2) pickCol2 = n.id;
        if (n.col === 3) pickCol3 = n.id;
        sync3DRoute();
        render();
      });
      mapWrap.appendChild(btn);
    }

    ctx.container.appendChild(mapWrap);

    const stats = document.createElement('div');
    stats.className = 'choice-meta';
    stats.innerHTML = `
      <span class="tag-pill ${maxSlope <= 4 ? 'green' : 'red'}">Макс. уклон: ${maxSlope}% (норма ≤ 5%)</span>
      <span class="tag-pill ${hazards.length === 0 ? 'green' : 'red'}">${hazards.length === 0 ? 'Препятствий нет ✓' : `Опасных зон: ${hazards.length}`}</span>
    `;
    ctx.container.appendChild(stats);

    if (!done) {
      addActionButton(ctx.actionsEl, 'УТВЕРДИТЬ ТРАССУ НА МЕСТНОСТИ', 'btn-primary', () => {
        if (hazards.length === 0) {
          done = true;
          sync3DRoute();
          const bonus = !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
          const pts = 100 + bonus;
          ctx.audio.play('success');
          ctx.applyDelta({ schedule: 10, budget: 8, reliability: 8 }, pts);
          ctx.setSiteStatus({
            stageTitle: 'Трассировка • Маршрут утверждён',
            message: 'Трасса проложена по ровной долине и равнине в обход холма, болота и рощи.',
            nextHint: 'Следующий этап — сборка слоёв дорожной одежды.',
            tone: 'ok',
          });
          setEduFeedback(ctx.feedbackEl, {
            type: 'ok',
            summary: `Оптимальный маршрут трассы утверждён (+${pts} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`,
            why: 'Маршрут соединил запад и восток через мост по устойчивому рельефу с уклоном ≤ 2.2%, без вырубки рощи и без осушения болота.',
            practice: 'Дорожный проектировщик прокладывает ось трассы по карте местности с учётом уклонов, грунтов и природоохранных зон.',
          });
          ctx.showMentor('Отличная трасса! Ровный профиль снижает объём земляных работ и экономит миллионы рублей.');
          render();
        } else {
          ctx.audio.play('warning');
          ctx.applyDelta({ reliability: scaledMetricPenalty(ctx, -4) }, -scaledPenalty(ctx, 10));
          const reasons = hazards
            .map((h) =>
              h.hazard === 'swamp'
                ? 'Болото: слабый торф проседает под дорогой.'
                : h.hazard === 'hill'
                  ? 'Холм 12%: крутой подъём и огромная выемка грунта.'
                  : 'Роща: охраняемая зелёная зона, вырубка запрещена.'
            )
            .join(' ');
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: 'Маршрут проходит через опасную или запрещённую зону — измените точки на карте.',
            why: reasons,
            practice: 'Перед началом стройки трассу корректируют на карте, чтобы обойти слабые грунты и препятствия.',
          });
        }
      });
    } else {
      addActionButton(ctx.actionsEl, 'ДАЛЕЕ: ДОРОЖНАЯ ОДЕЖДА →', 'btn-primary', () => {
        ctx.audio.play('click');
        ctx.world.setCustomRoutePoints(null);
        ctx.onTaskComplete();
      });
    }
  };

  return {
    mount: () => {
      ctx.world.setQualityState({ mode: 'hidden' });
      ctx.world.setRoadDefectsMode(false);
      ctx.world.setBridgeTaskMode('complete', { style: 'arch', stage: 4 });
      ctx.world.setRoadConstructionStage(0);
      ctx.world.setRoadEquipment({ markings: false, signs: false, guardrails: false, lights: false });
      ctx.world.setTrafficEnabled(false);
      ctx.world.focusCamera('road_map');
      sync3DRoute();
      ctx.setHeader(
        'ЗАДАНИЕ 1 ИЗ 5 • ТРАССИРОВКА НА КАРТЕ',
        'Проложи маршрут магистрали',
        'Нажимайте на узлы на карте местности, чтобы соединить точки А и Б через мост, обходя болото, крутой холм и рощу.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => 'Проведите линию строго по устойчивому профилю: А → Мост → Долина 2% → Равнина 2% → Б.');
      ctx.setSiteStatus({
        stageTitle: 'Проектирование трассы • Карта рельефа',
        message: 'Выбирайте контрольные точки маршрута — линия сразу обновляется на 3D-рельефе.',
        nextHint: 'Избегайте болота, крутого холма и охраняемой рощи.',
        tone: 'info',
      });
      ctx.showMentor('Трассировка — первый шаг дорожника: выбирайте пологий рельеф с прочным грунтом.');
      render();
    },
    forceComplete: () => {
      pickCol2 = 'n1_val';
      pickCol3 = 'n2_plain';
      ctx.world.setCustomRoutePoints(null);
      ctx.applyDelta({ schedule: 10, budget: 8, reliability: 8 }, 100);
      ctx.onTaskComplete();
    },
    cleanup: () => {
      ctx.world.setCustomRoutePoints(null);
    },
  };
}

// ============================================================================
// ЗАДАНИЕ 2: «Собери дорожную одежду» (Drag-and-drop 5 слоёв -> 3D)
// ============================================================================
function roadTask2(ctx: TaskContext): TaskController {
  const layers: (DndItemDef & { step: number; layerKey: RoadLayer; thickness: string; why: string })[] = [
    {
      id: 'soil',
      step: 1,
      layerKey: 'dirt',
      label: 'Уплотнённый грунт',
      icon: '🟫',
      thickness: 'Земполотно',
      color: '#85583a',
      why: 'Уплотнённое земляное полотно выравнивает рельеф и служит основанием всей конструкции.',
    },
    {
      id: 'sand',
      step: 2,
      layerKey: 'sand',
      label: 'Песчаный слой (дренаж)',
      icon: '🟨',
      thickness: '25 см',
      color: '#d97706',
      why: 'Песок отводит влагу из-под дороги и предотвращает зимнее пучение грунта.',
    },
    {
      id: 'gravel',
      step: 3,
      layerKey: 'gravel',
      label: 'Щебёночное основание',
      icon: '🪨',
      thickness: '25 см',
      color: '#64748b',
      why: 'Уплотнённый щебень образует жёсткий каменный каркас и распределяет давление от колёс.',
    },
    {
      id: 'binder',
      step: 4,
      layerKey: 'binder',
      label: 'Нижний асфальтобетон',
      icon: '⬛',
      thickness: '7 см',
      color: '#374151',
      why: 'Крупнозернистый нижний слой воспринимает сдвиговые нагрузки от тяжёлых грузовиков.',
    },
    {
      id: 'top_asphalt',
      step: 5,
      layerKey: 'asphalt',
      label: 'Верхний слой покрытия (ЩМА)',
      icon: '🛣️',
      thickness: '5 см',
      color: '#111827',
      why: 'Верхний износостойкий слой обеспечивает ровность, сцепление шин и водонепроницаемость.',
    },
  ];

  const slotDefs = [
    { slotId: 'ls_5', acceptItemId: 'top_asphalt', label: 'Слой 5 (верх): Износостойкое покрытие' },
    { slotId: 'ls_4', acceptItemId: 'binder', label: 'Слой 4: Нижний несущий асфальтобетон' },
    { slotId: 'ls_3', acceptItemId: 'gravel', label: 'Слой 3: Несущий каменный каркас' },
    { slotId: 'ls_2', acceptItemId: 'sand', label: 'Слой 2: Морозозащитный дренаж' },
    { slotId: 'ls_1', acceptItemId: 'soil', label: 'Слой 1 (низ): Основание земляного полотна' },
  ];

  const placedIds = new Set<string>();
  const scrambled = [layers[2], layers[0], layers[4], layers[1], layers[3]];
  let selectedItemId: string | null = null;
  let builtCount = 0;
  let cleanupDnd: (() => void) | null = null;

  const handleDropAttempt = (itemId: string, slotId: string) => {
    const slot = slotDefs.find((s) => s.slotId === slotId);
    const layer = layers.find((l) => l.id === itemId);
    if (!slot || !layer) return;

    if (slot.acceptItemId !== itemId) {
      ctx.audio.play('warning');
      ctx.applyDelta({ quality: scaledMetricPenalty(ctx, -2) }, -scaledPenalty(ctx, 5));
      setEduFeedback(ctx.feedbackEl, {
        type: 'warn',
        summary: `Слой «${layer.label}» должен находиться на другом уровне поперечного сечения.`,
        why: 'Каждый материал выполняет свою функцию на строго определённой глубине конструкции.',
        practice: 'Толщина и порядок слоёв дорожной одежды задаются проектом под расчётную нагрузку.',
      });
      selectedItemId = null;
      render();
      return;
    }

    if (layer.step !== builtCount + 1) {
      ctx.audio.play('warning');
      ctx.applyDelta({ quality: scaledMetricPenalty(ctx, -3) }, -scaledPenalty(ctx, 5));
      const need = layers.find((l) => l.step === builtCount + 1)!;
      setEduFeedback(ctx.feedbackEl, {
        type: 'warn',
        summary: `Нельзя укладывать «${layer.label}» до устройства предыдущего слоя!`,
        why: `Сначала уложите «${need.label}» (Слой ${need.step}). Дорожная одежда строится снизу вверх.`,
        practice: 'Нарушение порядка слоёв приведёт к просадке покрытия и появлению колей.',
      });
      selectedItemId = null;
      render();
      return;
    }

    placedIds.add(itemId);
    selectedItemId = null;
    builtCount = layer.step;
    ctx.world.setRoadLayer(layer.layerKey, builtCount >= 4);
    const doneNow = builtCount === 5;
    ctx.audio.play(doneNow ? 'success' : 'place');
    const bonus = doneNow && !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
    ctx.applyDelta({ quality: 4, reliability: 3 }, 20 + bonus);

    ctx.setSiteStatus({
      stageTitle: doneNow ? 'Дорожная одежда собрана!' : `Сборка дорожной одежды • ${builtCount}/5`,
      message: `На 3D-участке уложен слой: «${layer.label}» (${layer.thickness}).`,
      nextHint: doneNow ? 'Переходите к управлению дорожной техникой.' : `Уложите следующий слой (${builtCount + 1} из 5).`,
      tone: doneNow ? 'ok' : 'info',
    });

    setEduFeedback(ctx.feedbackEl, {
      type: 'ok',
      summary: doneNow
        ? `Все 5 слоёв дорожной одежды собраны (+${20 + bonus} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`
        : `Уложен Слой ${builtCount}/5: «${layer.label}» (+20 очков).`,
      why: layer.why,
      practice: 'Многослойный «пирог» дороги распределяет нагрузку от шин так, чтобы грунт под дорогой не продавливался.',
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

    const slots: DndSlotDef[] = slotDefs.map((s) => ({
      slotId: s.slotId,
      acceptItemId: s.acceptItemId,
      label: s.label,
      placedItem: placedIds.has(s.acceptItemId) ? layers.find((l) => l.id === s.acceptItemId) ?? null : null,
    }));

    cleanupDnd = renderDragDropBoard({
      parent: ctx.container,
      items: scrambled.map((l) => ({ ...l, sub: l.thickness })),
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
      slotsLabel: 'Поперечный разрез дороги (собирайте снизу вверх от Слоя 1 к Слою 5):',
      trayLabel: 'Материалы слоёв (тяните за ⋮⋮ на разрез или нажмите для выбора):',
    });

    if (builtCount === 5) {
      addActionButton(ctx.actionsEl, 'ДАЛЕЕ: УПРАВЛЕНИЕ ТЕХНИКОЙ →', 'btn-primary', () => {
        ctx.audio.play('click');
        ctx.onTaskComplete();
      });
    }
  });

  return {
    mount: () => {
      ctx.world.setRoadConstructionStage(0, { hasBinder: false });
      ctx.world.setRoadEquipment({ markings: false, signs: false, guardrails: false, lights: false });
      ctx.world.setTrafficEnabled(false);
      ctx.world.focusCamera('road_close');
      ctx.setHeader(
        'ЗАДАНИЕ 2 ИЗ 5 • ДОРОЖНАЯ ОДЕЖДА',
        'Собери слои дорожной одежды',
        'Перетащите 5 слоёв в поперечное сечение снизу вверх (грунт → песок → щебень → нижний асфальт → верхний асфальт).'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => 'Правильный порядок снизу вверх: 1) Уплотнённый грунт, 2) Песок, 3) Щебень, 4) Нижний асфальтобетон, 5) Верхний слой (ЩМА).');
      ctx.setSiteStatus({
        stageTitle: 'Поперечное сечение • Старт',
        message: 'Разрез дороги готов к укладке слоёв. Каждый правильный слой появится в 3D.',
        nextHint: 'Начните со Слоя 1 — уплотнённого грунта.',
        tone: 'info',
      });
      ctx.showMentor('Дорога — это многослойная конструкция! Соберите все 5 слоёв от грунта до верхнего покрытия.');
      render();
    },
    forceComplete: () => {
      builtCount = 5;
      layers.forEach((l) => placedIds.add(l.id));
      ctx.world.setRoadConstructionStage(5, { compacted: true, hasBinder: true });
      ctx.applyDelta({ quality: 20, reliability: 15 }, 100);
      ctx.onTaskComplete();
    },
    cleanup: () => {
      if (cleanupDnd) cleanupDnd();
    },
  };
}

// ============================================================================
// ЗАДАНИЕ 3: «Управляй строительством» (Последовательный запуск техники в 3D)
// ============================================================================
function roadTask3(ctx: TaskContext): TaskController {
  interface MachineStep {
    order: number;
    id: Exclude<RoadMachineId, 'none'>;
    name: string;
    icon: string;
    desc: string;
    progress: number;
    done: boolean;
    why: string;
  }

  const machines: MachineStep[] = [
    {
      order: 1,
      id: 'grader',
      name: 'Автогрейдер',
      icon: '🚜',
      desc: 'Профилирует и выравнивает земляное основание с проектным уклоном',
      progress: 0,
      done: false,
      why: 'Грейдер задаёт точный поперечный уклон для стока дождевой воды.',
    },
    {
      order: 2,
      id: 'paver',
      name: 'Асфальтоукладчик',
      icon: '🛣️',
      desc: 'Укладывает горячую асфальтобетонную смесь (150 °C) ровной лентой',
      progress: 0,
      done: false,
      why: 'Асфальтоукладчик равномерно распределяет и предварительно трамбует горячую смесь.',
    },
    {
      order: 3,
      id: 'roller',
      name: 'Дорожный каток',
      icon: '🛞',
      desc: 'Уплотняет горячий асфальт до коэффициента 0.99 по ГОСТ',
      progress: 0,
      done: false,
      why: 'Каток удаляет воздушные поры из асфальтобетона, делая дорогу прочной и водонепроницаемой.',
    },
  ];

  // Display scrambled so player selects technological sequence
  const displayMachines = [machines[1], machines[2], machines[0]];
  let currentStep = 1;
  let runningTimer: number | null = null;

  const runMachine = (m: MachineStep) => {
    if (m.done || runningTimer !== null) return;
    if (m.order !== currentStep) {
      ctx.audio.play('warning');
      ctx.applyDelta({ schedule: scaledMetricPenalty(ctx, -3) }, -scaledPenalty(ctx, 5));
      const expected = machines.find((x) => x.order === currentStep)!;
      setEduFeedback(ctx.feedbackEl, {
        type: 'warn',
        summary: `Машина «${m.name}» не может выехать сейчас — сначала нужен «${expected.name}»!`,
        why: 'Технологический отряд работает в строгом порядке: профилирование грейдером → укладка асфальта укладчиком → уплотнение катком.',
        practice: 'Запуск катка до укладки асфальта или укладчика на неровное основание вызывает брак покрытия.',
      });
      return;
    }

    ctx.audio.play('place');
    if (m.id === 'grader') ctx.world.setRoadConstructionStage(3, { hasBinder: true });
    if (m.id === 'paver') ctx.world.setRoadConstructionStage(4, { paverProgress: 0.1, compacted: false, hasBinder: true });
    if (m.id === 'roller') ctx.world.setRoadConstructionStage(5, { compacted: false, hasBinder: true });

    let prog = 0;
    const tick = () => {
      prog = Math.min(1, prog + 0.12);
      m.progress = Math.round(prog * 100);
      ctx.world.setRoadMachineActive(m.id, prog);
      if (m.id === 'paver') {
        ctx.world.setRoadConstructionStage(4, { paverProgress: prog, compacted: false, hasBinder: true });
      }
      render();
      if (prog < 1) {
        runningTimer = window.setTimeout(tick, 90);
      } else {
        runningTimer = null;
        m.done = true;
        currentStep++;
        if (m.id === 'roller') {
          ctx.world.setRoadConstructionStage(5, { compacted: true, hasBinder: true });
        }
        ctx.world.setRoadMachineActive('none', 0);
        const allDone = machines.every((x) => x.done);
        ctx.audio.play(allDone ? 'success' : 'place');
        const bonus = allDone && !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
        ctx.applyDelta({ schedule: 4, quality: 4 }, 30 + bonus);
        ctx.setSiteStatus({
          stageTitle: allDone ? 'Полотно уложено и уплотнено!' : `Работает ${m.name}`,
          message: allDone
            ? 'Грейдер, асфальтоукладчик и каток завершили цикл строительства полотна.'
            : `${m.name} завершил проход по участку трассы.`,
          tone: allDone ? 'ok' : 'info',
        });
        setEduFeedback(ctx.feedbackEl, {
          type: 'ok',
          summary: allDone
            ? `Весь цикл техники выполнен (+${30 + bonus} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`
            : `Этап «${m.name}» завершён (+30 очков).`,
          why: m.why,
          practice: 'На скоростных трассах дорожные машины идут колонной с точным интервалом по температуре смеси.',
        });
        render();
      }
    };
    tick();
  };

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';
    const allDone = machines.every((m) => m.done);

    const deck = document.createElement('div');
    deck.className = 'machinery-deck';
    for (const m of displayMachines) {
      const card = document.createElement('div');
      card.className = `choice-card ${m.done ? 'done' : m.progress > 0 ? 'selected' : ''}`;
      card.innerHTML = `
        <div class="choice-head">
          <span>${m.icon} ${m.name}</span>
          <span class="tag-pill ${m.done ? 'green' : m.progress > 0 ? 'amber' : ''}">${m.done ? '✓ ГОТОВО' : m.progress > 0 ? `${m.progress}%` : 'ОЖИДАНИЕ'}</span>
        </div>
        <div class="choice-meta"><span>${m.desc}</span></div>
        <div class="gauge-bar"><div class="gauge-fill" style="width:${m.progress}%;background:${m.done ? '#10b981' : '#f59e0b'}"></div></div>
      `;
      if (!m.done) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn-chip active';
        btn.style.alignSelf = 'flex-start';
        btn.style.marginTop = '6px';
        btn.textContent = m.progress > 0 ? 'В работе...' : `▶ Запустить ${m.name.toLowerCase()}`;
        btn.disabled = runningTimer !== null;
        btn.addEventListener('click', () => runMachine(m));
        card.appendChild(btn);
      }
      deck.appendChild(card);
    }
    ctx.container.appendChild(deck);

    if (allDone) {
      addActionButton(ctx.actionsEl, 'ДАЛЕЕ: ПРОВЕРКА УЧАСТКА →', 'btn-primary', () => {
        ctx.audio.play('click');
        ctx.onTaskComplete();
      });
    }
  };

  return {
    mount: () => {
      ctx.world.setRoadConstructionStage(3, { compacted: false, hasBinder: true });
      ctx.world.setRoadMachineActive('none', 0);
      ctx.world.focusCamera('road');
      ctx.setHeader(
        'ЗАДАНИЕ 3 ИЗ 5 • УПРАВЛЕНИЕ ТЕХНИКОЙ',
        'Управляй строительством дороги',
        'Запустите дорожную технику в правильной последовательности и наблюдайте за её работой на 3D-трассе.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => 'Правильная последовательность: 1) Автогрейдер, 2) Асфальтоукладчик, 3) Дорожный каток.');
      ctx.setSiteStatus({
        stageTitle: 'Управление техникой • Отряд на старте',
        message: 'Три единицы дорожной техники готовы выйти на участок. Выберите первую машину.',
        nextHint: 'Начните с планировки основания автогрейдером.',
        tone: 'info',
      });
      ctx.showMentor('Сначала выравниваем основание грейдером, затем укладываем смесь и укатываем катком!');
      render();
    },
    forceComplete: () => {
      if (runningTimer) window.clearTimeout(runningTimer);
      ctx.world.setRoadMachineActive('none', 0);
      ctx.world.setRoadConstructionStage(5, { compacted: true, hasBinder: true });
      ctx.applyDelta({ schedule: 12, quality: 12 }, 90);
      ctx.onTaskComplete();
    },
    cleanup: () => {
      if (runningTimer) window.clearTimeout(runningTimer);
      ctx.world.setRoadMachineActive('none', 0);
    },
  };
}

// ============================================================================
// ЗАДАНИЕ 4: «Найди ошибку» (Дефекты на строящемся участке дороги)
// ============================================================================
function roadTask4(ctx: TaskContext): TaskController {
  interface RoadDefect {
    id: string;
    idx: number;
    label: string;
    pos: [number, number, number];
    detail: string;
    fixLabel: string;
    why: string;
    fixed: boolean;
  }

  const defects: RoadDefect[] = [
    {
      id: 'rdef_0',
      idx: 0,
      label: 'Тонкий слой щебня на кромке (12 см)',
      pos: [13.2, 0.7, 2.65],
      detail: 'На срезе обочины толщина щебня 12 см вместо проектных 25 см.',
      fixLabel: 'Досыпать и уплотнить щебень до 25 см',
      why: 'При тонком основании край проезжей части быстро проваливается под колёсами грузовиков.',
      fixed: false,
    },
    {
      id: 'rdef_1',
      idx: 1,
      label: 'Волна и просадка асфальта (8 мм)',
      pos: [18.6, 0.8, 0.2],
      detail: 'Местный участок неровный — просвет под 3-метровой рейкой 8 мм.',
      fixLabel: 'Отфрезеровать и укатать полосу катком',
      why: 'Неровность вызывает динамические удары колёс и разрушает покрытие.',
      fixed: false,
    },
    {
      id: 'rdef_2',
      idx: 2,
      label: 'Засыпанный водоотводный кювет',
      pos: [24.2, 0.7, -2.85],
      detail: 'Боковая канава перекрыта грунтом — дождевая вода пойдёт под дорогу.',
      fixLabel: 'Расчистить кювет водоотвода',
      why: 'Без отвода воды основание размокнет, а зимой дорогу вспучит мороз.',
      fixed: false,
    },
  ];

  const sync3D = () => {
    ctx.world.setRoadDefectsMode(
      true,
      defects.map((d) => d.fixed)
    );
    ctx.world.setHotspots(
      defects.map((d) => ({
        id: d.id,
        label: d.label,
        position: d.pos,
        color: 0xf43f5e,
        resolved: d.fixed,
      })),
      (id) => fixDefect(id)
    );
  };

  const fixDefect = (id: string) => {
    const d = defects.find((x) => x.id === id);
    if (!d || d.fixed) return;
    d.fixed = true;
    const count = defects.filter((x) => x.fixed).length;
    const allDone = count === defects.length;
    sync3D();
    ctx.audio.play(allDone ? 'success' : 'place');
    const bonus = allDone && !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
    ctx.applyDelta({ quality: 5, reliability: 4 }, 35 + bonus);

    ctx.setSiteStatus({
      stageTitle: allDone ? 'Нарушения на участке устранены!' : `Проверка дороги • ${count}/${defects.length}`,
      message: allDone
        ? 'Толщина щебня, ровность асфальта и водоотвод приведены в соответствие с проектом.'
        : `Исправлено: ${d.label}.`,
      tone: allDone ? 'ok' : 'info',
    });

    setEduFeedback(ctx.feedbackEl, {
      type: 'ok',
      summary: allDone
        ? `Все ${defects.length} нарушения устранены (+${35 + bonus} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`
        : `Выявлен и исправлен дефект «${d.label}» (+35 очков).`,
      why: d.why,
      practice: 'Дорожный мастер ежедневно проверяет толщину слоёв, ровность и водоотвод ещё до нанесения разметки.',
    });
    render();
  };

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';
    const count = defects.filter((x) => x.fixed).length;

    const list = document.createElement('div');
    list.className = 'choice-list';
    for (const d of defects) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `choice-card ${d.fixed ? 'done' : ''}`;
      card.innerHTML = `
        <div class="choice-head">
          <span>${d.fixed ? '✓' : '⚠'} ${d.label}</span>
          <span class="tag-pill ${d.fixed ? 'green' : 'red'}">${d.fixed ? 'ИСПРАВЛЕНО' : 'УСТРАНИТЬ'}</span>
        </div>
        <div class="choice-meta"><span>${d.fixed ? d.fixLabel : d.detail}</span></div>
      `;
      card.addEventListener('click', () => fixDefect(d.id));
      list.appendChild(card);
    }
    ctx.container.appendChild(list);

    if (count === defects.length) {
      addActionButton(ctx.actionsEl, 'ДАЛЕЕ: ОТКРЫТЬ ДВИЖЕНИЕ →', 'btn-primary', () => {
        ctx.audio.play('click');
        ctx.world.clearHotspots();
        ctx.world.setRoadDefectsMode(false);
        ctx.onTaskComplete();
      });
    }
  };

  return {
    mount: () => {
      ctx.world.setRoadConstructionStage(5, { compacted: true, hasBinder: true });
      ctx.world.setRoadEquipment({ markings: false, signs: false, guardrails: false, lights: false });
      ctx.world.focusCamera('road_close');
      sync3D();
      ctx.setHeader(
        'ЗАДАНИЕ 4 ИЗ 5 • ПРОВЕРКА УЧАСТКА',
        'Найди ошибки на участке дороги',
        'Осмотрите участок дороги в 3D, нажимайте на красные маяки нарушений (или карточки ниже) и устраняйте недостатки.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => 'Обратите внимание на 3 красные зоны вдоль восточного участка дороги: кромка щебня, центр полосы и боковой кювет.');
      ctx.setSiteStatus({
        stageTitle: 'Инспекция полотна • 3 нарушения',
        message: 'На новом участке обнаружены отклонения по толщине слоя, ровности и водоотводу.',
        nextHint: 'Нажмите на 3 красных маяка на дороге.',
        tone: 'warn',
      });
      ctx.showMentor('Тонкий слой щебня или забитый кювет быстро разрушат новый асфальт. Исправьте все 3 участка!');
      render();
    },
    forceComplete: () => {
      defects.forEach((d) => (d.fixed = true));
      ctx.world.clearHotspots();
      ctx.world.setRoadDefectsMode(false);
      ctx.applyDelta({ quality: 15, reliability: 12 }, 105);
      ctx.onTaskComplete();
    },
    cleanup: () => {
      ctx.world.clearHotspots();
      ctx.world.setRoadDefectsMode(false);
    },
  };
}

// ============================================================================
// ЗАДАНИЕ 5: «Открой движение» (Обустройство безопасности + запуск потока)
// ============================================================================
function roadTask5(ctx: TaskContext): TaskController {
  const equip = { markings: false, signs: false, guardrails: false, lights: false };
  let trafficLaunched = false;

  const items: { key: keyof typeof equip; label: string; icon: string; why: string }[] = [
    { key: 'markings', label: 'Дорожная разметка', icon: '➖', why: 'Световозвращающая разметка разделяет полосы и держит поток в темноте.' },
    { key: 'signs', label: 'Дорожные знаки', icon: '🚸', why: 'Знаки заранее предупреждают о скоростном режиме и примыканиях.' },
    { key: 'guardrails', label: 'Барьерные ограждения', icon: '🛡', why: 'Отбойник предотвращает съезд машин с насыпи.' },
    { key: 'lights', label: 'Освещение магистрали', icon: '💡', why: 'Мачты освещения повышают видимость в ночное время и туман.' },
  ];

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';
    const doneCount = Object.values(equip).filter(Boolean).length;
    const ready = doneCount === 4;

    const list = document.createElement('div');
    list.className = 'choice-list';
    for (const it of items) {
      const active = equip[it.key];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `choice-card ${active ? 'done' : ''}`;
      btn.innerHTML = `
        <div class="choice-head">
          <span>${it.icon} ${it.label}</span>
          <span class="tag-pill ${active ? 'green' : 'amber'}">${active ? '✓ УСТАНОВЛЕНО' : 'СМОНТИРОВАТЬ'}</span>
        </div>
      `;
      btn.addEventListener('click', () => {
        if (equip[it.key]) return;
        equip[it.key] = true;
        ctx.world.setRoadEquipment({ ...equip });
        const c = Object.values(equip).filter(Boolean).length;
        ctx.audio.play('place');
        ctx.applyDelta({ quality: 3, reliability: 3 }, 20);
        setEduFeedback(ctx.feedbackEl, {
          type: 'ok',
          summary: `Смонтирован элемент «${it.label}» (${c}/4, +20 очков).`,
          why: it.why,
          practice: 'Обустройство дороги выполняется строго перед снятием дорожных перекрытий.',
        });
        render();
      });
      list.appendChild(btn);
    }
    ctx.container.appendChild(list);

    if (!trafficLaunched) {
      addActionButton(ctx.actionsEl, ready ? '🚦 ОТКРЫТЬ ДВИЖЕНИЕ ТРАНСПОРТА!' : `СМОНТИРУЙТЕ ЭЛЕМЕНТЫ (${doneCount}/4)`, ready ? 'btn-primary' : 'btn-ghost', () => {
        if (!ready) {
          ctx.audio.play('warning');
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: 'Нельзя открывать движение до установки всех 4 элементов безопасности!',
            why: 'Без разметки, знаков, барьеров и фонарей эксплуатация магистрали опасна для водителей.',
            practice: 'Комиссия ГИБДД и технадзор проверяют комплекс обустройства перед открытием трассы.',
          });
          return;
        }
        trafficLaunched = true;
        ctx.world.setRoadConstructionStage(6, { compacted: true, hasBinder: true });
        ctx.world.setTrafficEnabled(true);
        ctx.world.spawnBurst(16, 1.2, 0, 0x10b981);
        ctx.audio.play('success');
        const bonus = !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
        ctx.applyDelta({ schedule: 10, reliability: 10 }, 40 + bonus);
        ctx.setSiteStatus({
          stageTitle: 'Магистраль открыта!',
          message: 'Дорожное движение запущено: автомобили плавно едут по новой скоростной трассе и мосту.',
          tone: 'ok',
        });
        setEduFeedback(ctx.feedbackEl, {
          type: 'ok',
          summary: `Движение по магистрали открыто (+${40 + bonus} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`,
          why: 'Все слои уложены, дефекты исправлены, а элементы безопасности полностью смонтированы.',
          practice: 'Завершение строительства дороги — торжественный запуск движения, связывающий города и районы.',
        });
        ctx.showMentor('Поздравляю! Новая дорога полностью готова и открыта для автомобилей.');
        render();
      });
    } else {
      addActionButton(ctx.actionsEl, 'ЗАВЕРШИТЬ МИССИЮ ДОРОЖНИКА →', 'btn-primary', () => {
        ctx.audio.play('click');
        ctx.onTaskComplete();
      });
    }
  };

  return {
    mount: () => {
      ctx.world.setRoadConstructionStage(5, { compacted: true, hasBinder: true });
      ctx.world.setRoadEquipment({ ...equip });
      ctx.world.setTrafficEnabled(false);
      ctx.world.focusCamera('road');
      ctx.setHeader(
        'ЗАДАНИЕ 5 ИЗ 5 • ЗАПУСК ДВИЖЕНИЯ',
        'Открой движение по магистрали',
        'Установите 4 элемента безопасности на готовом асфальте и торжественно откройте движение транспорта.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => 'Нажмите по очереди на все 4 карточки обустройства, затем нажмите кнопку «Открыть движение транспорта!».');
      ctx.setSiteStatus({
        stageTitle: 'Готовность к открытию • Обустройство',
        message: 'Покрытие готово. Установите разметку, знаки, барьеры и освещение.',
        nextHint: 'Смонтируйте все 4 элемента безопасности.',
        tone: 'info',
      });
      ctx.showMentor('Остался финальный шаг — обустроить трассу для безопасного движения и открыть поток машин!');
      render();
    },
    forceComplete: () => {
      ctx.world.setRoadConstructionStage(6, { compacted: true, hasBinder: true });
      ctx.world.setRoadEquipment({ markings: true, signs: true, guardrails: true, lights: true });
      ctx.world.setTrafficEnabled(true);
      ctx.applyDelta({ quality: 12, reliability: 12, schedule: 10 }, 120);
      ctx.onTaskComplete();
    },
  };
}

export const ROAD_TASKS = [roadTask1, roadTask2, roadTask3, roadTask4, roadTask5];
