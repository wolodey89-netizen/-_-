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
  const isBeg = ctx.difficulty === 'beginner';
  const isExp = ctx.difficulty === 'expert';

  interface MapNode {
    id: string;
    col: number;
    xPct: number;
    yPct: number;
    label: string;
    hazard?: 'hill' | 'swamp' | 'grove' | 'landslide' | 'pipeline';
    slope: number;
    worldPos: [number, number, number];
  }

  const nodes: MapNode[] = isBeg
    ? [
        { id: 'start', col: 0, xPct: 12, yPct: 50, label: 'А (Запад)', slope: 1.5, worldPos: [-24, 0.8, 0] },
        { id: 'bridge', col: 1, xPct: 35, yPct: 50, label: 'Мост', slope: 2.0, worldPos: [0, 2.5, 0] },
        { id: 'n1_hill', col: 2, xPct: 62, yPct: 20, label: 'Холм 12%', hazard: 'hill', slope: 12.0, worldPos: [15, 3.8, -11] },
        { id: 'n1_val', col: 2, xPct: 62, yPct: 50, label: 'Долина 2%', slope: 2.2, worldPos: [15, 0.9, 0] },
        { id: 'n1_swamp', col: 2, xPct: 62, yPct: 80, label: 'Болото', hazard: 'swamp', slope: 1.0, worldPos: [15, 0.7, 10] },
        { id: 'end', col: 4, xPct: 88, yPct: 50, label: 'Б (Восток)', slope: 1.5, worldPos: [28, 0.8, 0] },
      ]
    : isExp
      ? [
          { id: 'start', col: 0, xPct: 10, yPct: 50, label: 'А (Запад)', slope: 1.5, worldPos: [-24, 0.8, 0] },
          { id: 'bridge', col: 1, xPct: 28, yPct: 50, label: 'Мост', slope: 2.0, worldPos: [0, 2.5, 0] },
          { id: 'n1_north', col: 2, xPct: 48, yPct: 19, label: 'Терраса 3%', slope: 3.2, worldPos: [12, 1.5, -9.5] },
          { id: 'n1_slide', col: 2, xPct: 48, yPct: 50, label: 'Оползень!', hazard: 'landslide', slope: 6.5, worldPos: [12, 0.9, 0] },
          { id: 'n1_swamp', col: 2, xPct: 48, yPct: 81, label: 'Болото', hazard: 'swamp', slope: 1.0, worldPos: [13, 0.7, 10.5] },
          { id: 'n2_grove', col: 3, xPct: 71, yPct: 19, label: 'Заповедник', hazard: 'grove', slope: 4.0, worldPos: [21, 1.4, -9] },
          { id: 'n2_pipe', col: 3, xPct: 71, yPct: 50, label: 'Газопровод', hazard: 'pipeline', slope: 1.8, worldPos: [22, 0.8, 0] },
          { id: 'n2_south', col: 3, xPct: 71, yPct: 81, label: 'Юж. обход', slope: 2.4, worldPos: [22, 0.9, 8.5] },
          { id: 'end', col: 4, xPct: 90, yPct: 50, label: 'Б (Восток)', slope: 1.5, worldPos: [28, 0.8, 0] },
        ]
      : [
          { id: 'start', col: 0, xPct: 11, yPct: 50, label: 'А (Запад)', slope: 1.5, worldPos: [-24, 0.8, 0] },
          { id: 'bridge', col: 1, xPct: 31, yPct: 50, label: 'Мост', slope: 2.0, worldPos: [0, 2.5, 0] },
          { id: 'n1_hill', col: 2, xPct: 51, yPct: 19, label: 'Холм 12%', hazard: 'hill', slope: 12.0, worldPos: [12, 3.8, -11.5] },
          { id: 'n1_val', col: 2, xPct: 51, yPct: 50, label: 'Долина 2%', slope: 2.2, worldPos: [12, 0.9, 0] },
          { id: 'n1_swamp', col: 2, xPct: 51, yPct: 81, label: 'Болото', hazard: 'swamp', slope: 1.0, worldPos: [13, 0.7, 10.5] },
          { id: 'n2_grove', col: 3, xPct: 71, yPct: 23, label: 'Роща', hazard: 'grove', slope: 4.5, worldPos: [21, 1.4, -9] },
          { id: 'n2_plain', col: 3, xPct: 71, yPct: 50, label: 'Равнина', slope: 1.8, worldPos: [22, 0.8, 0] },
          { id: 'end', col: 4, xPct: 89, yPct: 50, label: 'Б (Восток)', slope: 1.5, worldPos: [28, 0.8, 0] },
        ];

  const maxAllowedSlope = isBeg ? 6 : isExp ? 4 : 5;
  let pickCol2 = isExp ? 'n1_slide' : 'n1_swamp';
  let pickCol3 = isExp ? 'n2_pipe' : 'n2_plain';
  let done = false;

  const getPathNodes = (): MapNode[] => {
    const n0 = nodes.find((n) => n.id === 'start')!;
    const n1 = nodes.find((n) => n.id === 'bridge')!;
    const n2 = nodes.find((n) => n.id === pickCol2)!;
    const n4 = nodes.find((n) => n.id === 'end')!;
    if (isBeg) return [n0, n1, n2, n4];
    const n3 = nodes.find((n) => n.id === pickCol3)!;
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

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 400 180');
    svg.classList.add('route-map-svg');

    const river = document.createElementNS(svgNS, 'path');
    river.setAttribute('d', 'M 116 0 Q 104 90 124 180 L 146 180 Q 126 90 138 0 Z');
    river.setAttribute('fill', '#0284c7');
    river.setAttribute('opacity', '0.7');
    svg.appendChild(river);

    if (!isExp) {
      const hill = document.createElementNS(svgNS, 'ellipse');
      hill.setAttribute('cx', isBeg ? '248' : '204');
      hill.setAttribute('cy', '34');
      hill.setAttribute('rx', '48');
      hill.setAttribute('ry', '23');
      hill.setAttribute('fill', '#92400e');
      hill.setAttribute('opacity', '0.55');
      svg.appendChild(hill);
    }

    const swamp = document.createElementNS(svgNS, 'ellipse');
    swamp.setAttribute('cx', isBeg ? '248' : '204');
    swamp.setAttribute('cy', '145');
    swamp.setAttribute('rx', '50');
    swamp.setAttribute('ry', '23');
    swamp.setAttribute('fill', '#3f6212');
    swamp.setAttribute('opacity', '0.65');
    svg.appendChild(swamp);

    if (!isBeg) {
      const grove = document.createElementNS(svgNS, 'ellipse');
      grove.setAttribute('cx', '284');
      grove.setAttribute('cy', '38');
      grove.setAttribute('rx', '34');
      grove.setAttribute('ry', '20');
      grove.setAttribute('fill', '#166534');
      grove.setAttribute('opacity', '0.7');
      svg.appendChild(grove);
    }

    if (isExp) {
      const slide = document.createElementNS(svgNS, 'ellipse');
      slide.setAttribute('cx', '204');
      slide.setAttribute('cy', '90');
      slide.setAttribute('rx', '42');
      slide.setAttribute('ry', '22');
      slide.setAttribute('fill', '#991b1b');
      slide.setAttribute('opacity', '0.55');
      svg.appendChild(slide);

      const pipe = document.createElementNS(svgNS, 'line');
      pipe.setAttribute('x1', '265');
      pipe.setAttribute('y1', '68');
      pipe.setAttribute('x2', '305');
      pipe.setAttribute('y2', '112');
      pipe.setAttribute('stroke', '#f59e0b');
      pipe.setAttribute('stroke-width', '5');
      pipe.setAttribute('stroke-dasharray', '6 4');
      svg.appendChild(pipe);
    }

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
      <span class="tag-pill ${maxSlope <= maxAllowedSlope ? 'green' : 'red'}">Макс. уклон: ${maxSlope}% (норма ≤ ${maxAllowedSlope}%)</span>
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
            message: isExp
              ? 'Трасса обошла оползень, газопровод и заповедник через северную террасу и южный обход.'
              : 'Трасса проложена по ровной долине в обход крутого холма и болота.',
            nextHint: 'Следующий этап — сборка слоёв дорожной одежды.',
            tone: 'ok',
          });
          setEduFeedback(ctx.feedbackEl, {
            type: 'ok',
            summary: `Оптимальный маршрут трассы утверждён (+${pts} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`,
            why: isExp
              ? 'Северная терраса (3.2%) и южный обход (2.4%) исключили пересечение магистрального газопровода и оползневого склона.'
              : 'Маршрут соединил запад и восток через мост по устойчивому рельефу с минимальным уклоном и без вырубки зелёных зон.',
            practice: 'Дорожный проектировщик прокладывает ось трассы по карте местности с учётом уклонов, грунтов, коммуникаций и природоохранных зон.',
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
                  : h.hazard === 'landslide'
                    ? 'Оползневый склон: неустойчивый массив сползёт вместе с насыпью.'
                    : h.hazard === 'pipeline'
                      ? 'Охранная зона газопровода высокого давления: прямой проход запрещён.'
                      : 'Охраняемая зелёная зона: вырубка запрещена.'
            )
            .join(' ');
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: 'Маршрут проходит через опасную или запрещённую зону — измените точки на карте.',
            why: reasons,
            practice: 'Перед началом стройки трассу корректируют на карте, чтобы обойти слабые грунты, коммуникации и препятствия.',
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
        isBeg ? 'Проложи простой маршрут по долине' : isExp ? 'Трассировка в сложной зоне коммуникаций' : 'Проложи маршрут магистрали',
        isBeg
          ? 'Выберите безопасный участок (Долина) между мостом и точкой Б, обходя холм и болото.'
          : isExp
            ? 'Проведите трассу I категории в обход оползня, болота, заповедника и магистрального газопровода (уклон ≤ 4%).'
            : 'Нажимайте на узлы на карте местности, чтобы соединить точки А и Б через мост, обходя болото, крутой холм и рощу.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() =>
        isBeg
          ? 'Выберите «Долина 2%» — она обходит крутой холм и болото.'
          : isExp
            ? 'Проведите линию: А → Мост → Сев. терраса 3% → Юж. обход 2.4% → Б.'
            : 'Проведите линию строго по устойчивому профилю: А → Мост → Долина 2% → Равнина 2% → Б.'
      );
      ctx.setSiteStatus({
        stageTitle: 'Проектирование трассы • Карта рельефа',
        message: 'Выбирайте контрольные точки маршрута — линия сразу обновляется на 3D-рельефе.',
        nextHint: isExp ? 'Обойдите оползень, газопровод, болото и заповедник.' : 'Избегайте болота, крутого холма и рощи.',
        tone: 'info',
      });
      ctx.showMentor('Трассировка — первый шаг дорожника: выбирайте пологий рельеф с прочным грунтом.');
      render();
    },
    forceComplete: () => {
      pickCol2 = isExp ? 'n1_north' : 'n1_val';
      pickCol3 = isExp ? 'n2_south' : 'n2_plain';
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
  const isBeg = ctx.difficulty === 'beginner';
  const isExp = ctx.difficulty === 'expert';

  const allLayers: (DndItemDef & { step: number; layerKey: RoadLayer; thickness: string; why: string })[] = [
    {
      id: 'soil',
      step: 1,
      layerKey: 'dirt',
      label: isExp ? 'Земполотно + геотекстиль' : 'Уплотнённый грунт',
      icon: '🟫',
      thickness: isExp ? 'Куп ≥ 0.98' : 'Земполотно',
      color: '#85583a',
      why: 'Уплотнённое земляное полотно выравнивает рельеф и служит основанием всей конструкции.',
    },
    {
      id: 'sand',
      step: 2,
      layerKey: 'sand',
      label: isExp ? 'Дренирующий песок Кф ≥ 3 м/сут' : 'Песчаный слой (дренаж)',
      icon: '🟨',
      thickness: isExp ? '35 см' : '25 см',
      color: '#d97706',
      why: 'Песок отводит влагу из-под дороги и предотвращает зимнее пучение грунта.',
    },
    {
      id: 'gravel',
      step: 3,
      layerKey: 'gravel',
      label: isExp ? 'ЩПС С4 гранитная (М1200)' : 'Щебёночное основание',
      icon: '🪨',
      thickness: isExp ? '30 см' : '25 см',
      color: '#64748b',
      why: 'Уплотнённый щебень образует жёсткий каменный каркас и распределяет давление от колёс.',
    },
    {
      id: 'binder',
      step: 4,
      layerKey: 'binder',
      label: isExp ? 'Крупнозернистый а/б А22Нт' : 'Нижний асфальтобетон',
      icon: '⬛',
      thickness: isExp ? '9 см' : '7 см',
      color: '#374151',
      why: 'Крупнозернистый нижний слой воспринимает сдвиговые нагрузки от тяжёлых грузовиков.',
    },
    {
      id: 'top_asphalt',
      step: isBeg ? 4 : 5,
      layerKey: 'asphalt',
      label: isExp ? 'Износостойкий слой ЩМА-20' : 'Верхний слой покрытия (ЩМА)',
      icon: '🛣️',
      thickness: isExp ? '6 см' : '5 см',
      color: '#111827',
      why: 'Верхний износостойкий слой обеспечивает ровность, сцепление шин и водонепроницаемость.',
    },
  ];

  const layers = isBeg ? [allLayers[0], allLayers[1], allLayers[2], allLayers[4]] : allLayers;
  const totalLayers = layers.length;

  const slotDefs = isBeg
    ? [
        { slotId: 'ls_4', acceptItemId: 'top_asphalt', label: 'Слой 4 (верх): Асфальтобетонное покрытие' },
        { slotId: 'ls_3', acceptItemId: 'gravel', label: 'Слой 3: Щебёночное основание' },
        { slotId: 'ls_2', acceptItemId: 'sand', label: 'Слой 2: Песчаный дренаж' },
        { slotId: 'ls_1', acceptItemId: 'soil', label: 'Слой 1 (низ): Уплотнённый грунт' },
      ]
    : isExp
      ? [
          { slotId: 'ls_5', acceptItemId: 'top_asphalt', label: 'Поверхность качения: Износ и сцепление шин' },
          { slotId: 'ls_4', acceptItemId: 'binder', label: 'Несущий асфальт: Защита от сдвига и колеи' },
          { slotId: 'ls_3', acceptItemId: 'gravel', label: 'Каменный каркас: Распределение осевой нагрузки' },
          { slotId: 'ls_2', acceptItemId: 'sand', label: 'Морозозащита: Отвод грунтовых и талых вод' },
          { slotId: 'ls_1', acceptItemId: 'soil', label: 'Подстилающий контур: Профилированное основание' },
        ]
      : [
          { slotId: 'ls_5', acceptItemId: 'top_asphalt', label: 'Слой 5 (верх): Износостойкое покрытие' },
          { slotId: 'ls_4', acceptItemId: 'binder', label: 'Слой 4: Нижний несущий асфальтобетон' },
          { slotId: 'ls_3', acceptItemId: 'gravel', label: 'Слой 3: Несущий каменный каркас' },
          { slotId: 'ls_2', acceptItemId: 'sand', label: 'Слой 2: Морозозащитный дренаж' },
          { slotId: 'ls_1', acceptItemId: 'soil', label: 'Слой 1 (низ): Основание земляного полотна' },
        ];

  const placedIds = new Set<string>();
  const scrambled = isBeg
    ? [layers[2], layers[0], layers[3], layers[1]]
    : [layers[2], layers[0], layers[4], layers[1], layers[3]];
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
        why: `Сначала уложите «${need.label}» (этап ${need.step}). Дорожная одежда строится снизу вверх.`,
        practice: 'Нарушение порядка слоёв приведёт к просадке покрытия и появлению колей.',
      });
      selectedItemId = null;
      render();
      return;
    }

    placedIds.add(itemId);
    selectedItemId = null;
    builtCount = layer.step;
    ctx.world.setRoadLayer(layer.layerKey, builtCount >= totalLayers - 1);
    const doneNow = builtCount === totalLayers;
    ctx.audio.play(doneNow ? 'success' : 'place');
    const bonus = doneNow && !ctx.isHintUsed() ? ctx.awardCompletionBonus() : 0;
    const basePts = isBeg ? 25 : 20;
    ctx.applyDelta({ quality: 4, reliability: 3 }, basePts + bonus);

    ctx.setSiteStatus({
      stageTitle: doneNow ? 'Дорожная одежда собрана!' : `Сборка дорожной одежды • ${builtCount}/${totalLayers}`,
      message: `На 3D-участке уложен слой: «${layer.label}» (${layer.thickness}).`,
      nextHint: doneNow ? 'Переходите к управлению дорожной техникой.' : `Уложите следующий слой (${builtCount + 1} из ${totalLayers}).`,
      tone: doneNow ? 'ok' : 'info',
    });

    setEduFeedback(ctx.feedbackEl, {
      type: 'ok',
      summary: doneNow
        ? `Все ${totalLayers} слоёв дорожной одежды собраны (+${basePts + bonus} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`
        : `Уложен Слой ${builtCount}/${totalLayers}: «${layer.label}» (+${basePts} очков).`,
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
      slotsLabel: isExp
        ? 'Конструкция магистрали I категории (собирайте снизу вверх по инженерной роли слоя):'
        : `Поперечный разрез дороги (собирайте снизу вверх от Слоя 1 к Слою ${totalLayers}):`,
      trayLabel: 'Материалы слоёв (тяните за ⋮⋮ на разрез или нажмите для выбора):',
    });

    if (builtCount === totalLayers) {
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
        isBeg ? 'Собери 4 слоя дороги IV категории' : isExp ? 'Собери усиленную одежду I категории' : 'Собери слои дорожной одежды',
        isBeg
          ? 'Перетащите 4 базовых слоя снизу вверх: грунт → песок → щебень → асфальтобетон.'
          : isExp
            ? 'Без нумерации слоёв соберите усиленную конструкцию скоростной магистрали (геотекстиль, дренирующий песок, ЩПС, А22Нт, ЩМА-20).'
            : 'Перетащите 5 слоёв в поперечное сечение снизу вверх (грунт → песок → щебень → нижний асфальт → верхний асфальт).'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() =>
        isBeg
          ? 'Порядок снизу вверх: 1) Уплотнённый грунт, 2) Песок, 3) Щебень, 4) Верхний слой покрытия.'
          : 'Правильный порядок снизу вверх: 1) Земполотно, 2) Дренирующий песок, 3) Щебень/ЩПС, 4) Нижний асфальт, 5) Верхний слой ЩМА.'
      );
      ctx.setSiteStatus({
        stageTitle: 'Поперечное сечение • Старт',
        message: 'Разрез дороги готов к укладке слоёв. Каждый правильный слой появится в 3D.',
        nextHint: `Начните снизу — с основания (${layers[0].label.toLowerCase()}).`,
        tone: 'info',
      });
      ctx.showMentor('Дорога — это многослойная конструкция! Соберите все слои от грунта до верхнего покрытия.');
      render();
    },
    forceComplete: () => {
      builtCount = totalLayers;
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
  const isBeg = ctx.difficulty === 'beginner';
  const isExp = ctx.difficulty === 'expert';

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

  const allMachines: MachineStep[] = [
    {
      order: 1,
      id: 'grader',
      name: isExp ? 'Автогрейдер с 3D-нивелированием' : 'Автогрейдер',
      icon: '🚜',
      desc: isExp
        ? 'Выводит проектный поперечный уклон 20‰ по спутниковой системе 3D'
        : 'Профилирует и выравнивает земляное основание с проектным уклоном',
      progress: 0,
      done: false,
      why: 'Грейдер задаёт точный поперечный уклон для стока дождевой воды.',
    },
    {
      order: 2,
      id: 'paver',
      name: isExp ? 'Асфальтоукладчик ЩМА-20' : 'Асфальтоукладчик',
      icon: '🛣️',
      desc: isExp
        ? 'Укладывает модифицированную смесь ЩМА-20 при строгой температуре 150 °C'
        : 'Укладывает горячую асфальтобетонную смесь (150 °C) ровной лентой',
      progress: 0,
      done: false,
      why: 'Асфальтоукладчик равномерно распределяет и предварительно трамбует горячую смесь.',
    },
    {
      order: isBeg ? 2 : 3,
      id: 'roller',
      name: isExp ? 'Тандемный виброкаток (К≥0.99)' : 'Дорожный каток',
      icon: '🛞',
      desc: isExp
        ? 'Уплотняет горячую ЩМА-20 до коэффициента 0.99 без переохлаждения слоя'
        : 'Уплотняет горячий асфальт до коэффициента 0.99 по ГОСТ',
      progress: 0,
      done: false,
      why: 'Каток удаляет воздушные поры из асфальтобетона, делая дорогу прочной и водонепроницаемой.',
    },
  ];

  const machines: MachineStep[] = isBeg ? [allMachines[0], allMachines[2]] : allMachines;
  const displayMachines = isBeg ? [machines[1], machines[0]] : [machines[1], machines[2], machines[0]];
  let currentStep = 1;
  let runningTimer: number | null = null;
  let mixTemp: '115' | '150' | '195' = '115';

  const runMachine = (m: MachineStep) => {
    if (m.done || runningTimer !== null) return;
    if (m.order !== currentStep) {
      ctx.audio.play('warning');
      ctx.applyDelta({ schedule: scaledMetricPenalty(ctx, -3) }, -scaledPenalty(ctx, 5));
      const expected = machines.find((x) => x.order === currentStep)!;
      setEduFeedback(ctx.feedbackEl, {
        type: 'warn',
        summary: `Машина «${m.name}» не может выехать сейчас — сначала нужен «${expected.name}»!`,
        why: isBeg
          ? 'Сначала автогрейдер выравнивает основание, а затем дорожный каток его уплотняет.'
          : 'Технологический отряд работает в строгом порядке: профилирование грейдером → укладка асфальта укладчиком → уплотнение катком.',
        practice: 'Запуск катка до укладки асфальта или укладчика на неровное основание вызывает брак покрытия.',
      });
      return;
    }

    if (isExp && m.id === 'paver' && mixTemp !== '150') {
      ctx.audio.play('warning');
      ctx.applyDelta({ quality: scaledMetricPenalty(ctx, -4) }, -scaledPenalty(ctx, 10));
      setEduFeedback(ctx.feedbackEl, {
        type: 'warn',
        summary: `Температура смеси ${mixTemp} °C не подходит для укладки ЩМА-20!`,
        why:
          mixTemp === '115'
            ? 'При 115 °C смесь ЩМА уже остыла — каток не сможет её уплотнить до нормы.'
            : 'При 195 °C битумное вяжущее перегорает и теряет эластичность!',
        practice: 'Мастер укладки проверяет термозондом температуру каждой партии: рабочее окно ЩМА-20 — 145–160 °C.',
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
        const basePts = isBeg ? 45 : 30;
        ctx.applyDelta({ schedule: 4, quality: 4 }, basePts + bonus);
        ctx.setSiteStatus({
          stageTitle: allDone ? 'Полотно уложено и уплотнено!' : `Работает ${m.name}`,
          message: allDone
            ? 'Дорожная техника успешно завершила технологический цикл на участке.'
            : `${m.name} завершил проход по участку трассы.`,
          tone: allDone ? 'ok' : 'info',
        });
        setEduFeedback(ctx.feedbackEl, {
          type: 'ok',
          summary: allDone
            ? `Весь цикл техники выполнен (+${basePts + bonus} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`
            : `Этап «${m.name}» завершён (+${basePts} очков).`,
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

    if (isExp && !allDone) {
      const tempBox = document.createElement('div');
      tempBox.className = 'slider-row';
      tempBox.innerHTML = `
        <div class="slider-top">
          <span>🌡 Температура смеси ЩМА-20 перед укладкой:</span>
          <span class="tag-pill ${mixTemp === '150' ? 'green' : 'amber'}">${mixTemp} °C</span>
        </div>
        <div class="mini-btn-row">
          <button type="button" class="btn-chip ${mixTemp === '115' ? 'active' : ''}" data-t="115">115 °C (холодная)</button>
          <button type="button" class="btn-chip ${mixTemp === '150' ? 'active' : ''}" data-t="150">150 °C (норма ЩМА)</button>
          <button type="button" class="btn-chip ${mixTemp === '195' ? 'active' : ''}" data-t="195">195 °C (перегрев)</button>
        </div>
      `;
      tempBox.querySelectorAll<HTMLButtonElement>('[data-t]').forEach((b) => {
        b.addEventListener('click', () => {
          ctx.audio.play('click');
          mixTemp = b.dataset.t as '115' | '150' | '195';
          render();
        });
      });
      ctx.container.appendChild(tempBox);
    }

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
        isBeg
          ? 'Запусти базовую технику (2 машины)'
          : isExp
            ? 'Колонна укладки ЩМА-20 с термоконтролем'
            : 'Управляй строительством дороги',
        isBeg
          ? 'Запустите автогрейдер для выравнивания, а затем дорожный каток для уплотнения полотна.'
          : isExp
            ? 'Запустите звено в строгом порядке (3D-грейдер → укладчик → виброкаток), выставив рабочую температуру смеси ЩМА-20 (150 °C).'
            : 'Запустите дорожную технику в правильной последовательности и наблюдайте за её работой на 3D-трассе.'
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() =>
        isBeg
          ? 'Последовательность: 1) Автогрейдер, 2) Дорожный каток.'
          : isExp
            ? 'Порядок: 1) Автогрейдер 3D, затем выставите 150 °C и запустите 2) Асфальтоукладчик ЩМА-20, 3) Тандемный виброкаток.'
            : 'Правильная последовательность: 1) Автогрейдер, 2) Асфальтоукладчик, 3) Дорожный каток.'
      );
      ctx.setSiteStatus({
        stageTitle: isExp ? 'Колонна ЩМА-20 • Контроль температуры' : 'Управление техникой • Отряд на старте',
        message: `Техника (${machines.length} ед.) готова выйти на участок. Выберите первую машину.`,
        nextHint: 'Начните с планировки основания автогрейдером.',
        tone: 'info',
      });
      ctx.showMentor(
        isExp
          ? 'Для ЩМА-20 критична температура 150 °C: остывшая смесь не уплотнится, а перегретая потеряет прочность!'
          : 'Сначала выравниваем основание грейдером, затем укладываем смесь и укатываем катком!'
      );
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
  const isBeg = ctx.difficulty === 'beginner';
  const isExp = ctx.difficulty === 'expert';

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

  const baseDefects: RoadDefect[] = [
    {
      id: 'rdef_0',
      idx: 0,
      label: isExp ? 'Недоуплотнённый продольный шов (К=0.93)' : 'Тонкий слой щебня на кромке (12 см)',
      pos: [13.2, 0.7, 2.65],
      detail: isExp
        ? 'На стыке полос укладки плотность 0.93 при норме ≥ 0.98 — шов раскрошится за первую зиму.'
        : 'На срезе обочины толщина щебня 12 см вместо проектных 25 см.',
      fixLabel: isExp ? 'Прогреть инфракрасным разогревателем и укатать шов' : 'Досыпать и уплотнить щебень до 25 см',
      why: isExp
        ? 'Холодный продольный шов пропускает воду и становится очагом продольной трещины.'
        : 'При тонком основании край проезжей части быстро проваливается под колёсами грузовиков.',
      fixed: false,
    },
    {
      id: 'rdef_1',
      idx: 1,
      label: isExp ? 'Колейность и просвет под рейкой 6 мм' : 'Волна и просадка асфальта (8 мм)',
      pos: [18.6, 0.8, 0.2],
      detail: isExp
        ? 'На скоростной полосе I категории просвет 6 мм при допуске ≤ 3 мм.'
        : 'Местный участок неровный — просвет под 3-метровой рейкой 8 мм.',
      fixLabel: 'Отфрезеровать и укатать полосу катком',
      why: 'Неровность вызывает динамические удары колёс и разрушает покрытие.',
      fixed: false,
    },
    {
      id: 'rdef_2',
      idx: 2,
      label: isExp ? 'Обратный уклон обочины к проезжей части' : 'Засыпанный водоотводный кювет',
      pos: [24.2, 0.7, -2.85],
      detail: isExp
        ? 'Вода с обочины стекает обратно на асфальт вместо сброса в лоток.'
        : 'Боковая канава перекрыта грунтом — дождевая вода пойдёт под дорогу.',
      fixLabel: isExp ? 'Спрофилировать обочину с уклоном 40‰ наружу' : 'Расчистить кювет водоотвода',
      why: 'Без отвода воды основание размокнет, а зимой дорогу вспучит мороз.',
      fixed: false,
    },
  ];

  const defects: RoadDefect[] = isBeg ? [baseDefects[0], baseDefects[2]] : baseDefects;

  const sync3D = () => {
    const fixedFlags = [0, 1, 2].map((i) => {
      const found = defects.find((d) => d.idx === i);
      return found ? found.fixed : true;
    });
    ctx.world.setRoadDefectsMode(true, fixedFlags);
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
    const basePts = isBeg ? 50 : 35;
    ctx.applyDelta({ quality: 5, reliability: 4 }, basePts + bonus);

    ctx.setSiteStatus({
      stageTitle: allDone ? 'Нарушения на участке устранены!' : `Проверка дороги • ${count}/${defects.length}`,
      message: allDone
        ? 'Все выявленные отклонения приведены в соответствие с проектом.'
        : `Исправлено: ${d.label}.`,
      tone: allDone ? 'ok' : 'info',
    });

    setEduFeedback(ctx.feedbackEl, {
      type: 'ok',
      summary: allDone
        ? `Все ${defects.length} нарушения устранены (+${basePts + bonus} очков${bonus > 0 ? `, бонус +${bonus}` : ''})!`
        : `Выявлен и исправлен дефект «${d.label}» (+${basePts} очков).`,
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
        isBeg ? 'Найди 2 ошибки на участке дороги' : isExp ? 'Приёмка участка I категории' : 'Найди ошибки на участке дороги',
        `Осмотрите участок дороги в 3D, нажимайте на красные маяки нарушений (или карточки ниже) и устраните ${defects.length} недостатка.`
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() => `Обратите внимание на ${defects.length} красные зоны вдоль восточного участка дороги и устраните их по очереди.`);
      ctx.setSiteStatus({
        stageTitle: `Инспекция полотна • ${defects.length} нарушения`,
        message: 'На новом участке обнаружены отклонения от норм ГОСТ.',
        nextHint: `Нажмите на ${defects.length} красных маяка на дороге.`,
        tone: 'warn',
      });
      ctx.showMentor(`Недочёты полотна быстро разрушат новый асфальт. Исправьте все ${defects.length} участка!`);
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
  const isBeg = ctx.difficulty === 'beginner';
  const isExp = ctx.difficulty === 'expert';

  const equip = { markings: false, signs: false, guardrails: false, lights: isBeg };
  let speedRegime: '60' | '110' | '130' = '60';
  let trafficLaunched = false;

  const allItems: { key: keyof typeof equip; label: string; icon: string; why: string }[] = [
    { key: 'markings', label: 'Дорожная разметка', icon: '➖', why: 'Световозвращающая разметка разделяет полосы и держит поток в темноте.' },
    { key: 'signs', label: 'Дорожные знаки', icon: '🚸', why: 'Знаки заранее предупреждают о скоростном режиме и примыканиях.' },
    { key: 'guardrails', label: 'Барьерные ограждения', icon: '🛡', why: 'Отбойник предотвращает съезд машин с насыпи.' },
    { key: 'lights', label: 'Освещение магистрали', icon: '💡', why: 'Мачты освещения повышают видимость в ночное время и туман.' },
  ];
  const items = isBeg ? allItems.slice(0, 3) : allItems;

  const render = () => {
    ctx.container.innerHTML = '';
    ctx.actionsEl.innerHTML = '';
    const doneCount = items.filter((it) => equip[it.key]).length;
    const ready = doneCount === items.length;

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
        const c = items.filter((x) => equip[x.key]).length;
        ctx.audio.play('place');
        ctx.applyDelta({ quality: 3, reliability: 3 }, isBeg ? 26 : 20);
        setEduFeedback(ctx.feedbackEl, {
          type: 'ok',
          summary: `Смонтирован элемент «${it.label}» (${c}/${items.length}, +${isBeg ? 26 : 20} очков).`,
          why: it.why,
          practice: 'Обустройство дороги выполняется строго перед снятием дорожных перекрытий.',
        });
        render();
      });
      list.appendChild(btn);
    }
    ctx.container.appendChild(list);

    if (isExp) {
      const spBox = document.createElement('div');
      spBox.className = 'slider-row';
      spBox.innerHTML = `
        <div class="slider-top">
          <span>Скоростной режим магистрали IА категории:</span>
          <span class="tag-pill ${speedRegime === '110' ? 'green' : 'amber'}">${speedRegime} км/ч</span>
        </div>
        <div class="mini-btn-row">
          <button type="button" class="btn-chip ${speedRegime === '60' ? 'active' : ''}" data-sp="60" ${trafficLaunched ? 'disabled' : ''}>60 км/ч (город)</button>
          <button type="button" class="btn-chip ${speedRegime === '110' ? 'active' : ''}" data-sp="110" ${trafficLaunched ? 'disabled' : ''}>110 км/ч (автомагистраль)</button>
          <button type="button" class="btn-chip ${speedRegime === '130' ? 'active' : ''}" data-sp="130" ${trafficLaunched ? 'disabled' : ''}>130 км/ч (без огранич. моста)</button>
        </div>
      `;
      spBox.querySelectorAll<HTMLButtonElement>('[data-sp]').forEach((b) => {
        b.addEventListener('click', () => {
          ctx.audio.play('click');
          speedRegime = b.dataset.sp as '60' | '110' | '130';
          render();
        });
      });
      ctx.container.appendChild(spBox);
    }

    if (!trafficLaunched) {
      addActionButton(ctx.actionsEl, ready ? '🚦 ОТКРЫТЬ ДВИЖЕНИЕ ТРАНСПОРТА!' : `СМОНТИРУЙТЕ ЭЛЕМЕНТЫ (${doneCount}/${items.length})`, ready ? 'btn-primary' : 'btn-ghost', () => {
        if (!ready) {
          ctx.audio.play('warning');
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: `Нельзя открывать движение до установки всех ${items.length} элементов безопасности!`,
            why: 'Без разметки, знаков и барьеров эксплуатация магистрали опасна для водителей.',
            practice: 'Комиссия ГИБДД и технадзор проверяют комплекс обустройства перед открытием трассы.',
          });
          return;
        }
        if (isExp && speedRegime !== '110') {
          ctx.audio.play('warning');
          ctx.applyDelta({ schedule: scaledMetricPenalty(ctx, -3) }, -scaledPenalty(ctx, 10));
          setEduFeedback(ctx.feedbackEl, {
            type: 'warn',
            summary: `Скоростной режим ${speedRegime} км/ч не соответствует параметрам магистрали IА с мостовым переходом!`,
            why: 'Стандартный расчётный режим для новой автомагистрали с мостом — 110 км/ч (знак 5.1 «Автомагистраль»).',
            practice: 'Выбор скоростного режима определяет пропускную способность и безопасность трассы.',
          });
          return;
        }
        trafficLaunched = true;
        ctx.world.setRoadConstructionStage(6, { compacted: true, hasBinder: true });
        ctx.world.setRoadEquipment({ markings: true, signs: true, guardrails: true, lights: true });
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
        isBeg ? 'Обустрой дорогу и открой движение' : isExp ? 'Ввод автомагистрали IА в эксплуатацию' : 'Открой движение по магистрали',
        isExp
          ? 'Установите все 4 элемента безопасности, задайте скоростной режим автомагистрали (110 км/ч) и откройте движение.'
          : `Установите ${items.length} элемента безопасности на готовом асфальте и торжественно откройте движение транспорта.`
      );
      clearFeedback(ctx.feedbackEl);
      ctx.registerHint(() =>
        isExp
          ? 'Установите все 4 элемента безопасности, выберите режим 110 км/ч (автомагистраль) и нажмите «Открыть движение транспорта!».'
          : `Нажмите по очереди на все ${items.length} карточки обустройства, затем нажмите кнопку «Открыть движение транспорта!».`
      );
      ctx.setSiteStatus({
        stageTitle: 'Готовность к открытию • Обустройство',
        message: 'Покрытие готово. Установите элементы безопасности перед запуском потока.',
        nextHint: `Смонтируйте все ${items.length} элемента безопасности.`,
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
