import type { DifficultyId, ProjectMetrics, SiteLiveStatus } from '../types';
import type { DifficultyConfig } from '../data/difficulty';
import type { World3D } from '../world3d';
import type { AudioManager } from '../audio';

export interface TaskContext {
  world: World3D;
  audio: AudioManager;
  difficulty: DifficultyId;
  diffConfig: DifficultyConfig;
  container: HTMLElement;
  actionsEl: HTMLElement;
  feedbackEl: HTMLElement;
  setHeader: (kicker: string, title: string, desc: string) => void;
  setSiteStatus: (status: SiteLiveStatus) => void;
  getMetrics: () => ProjectMetrics;
  showMentor: (msg: string) => void;
  applyDelta: (delta: Partial<ProjectMetrics>, points: number) => void;
  registerHint: (hintProvider: () => string) => void;
  isHintUsed: () => boolean;
  awardCompletionBonus: () => number;
  onTaskComplete: () => void;
}

export interface TaskController {
  mount: () => void;
  forceComplete: () => void;
  cleanup?: () => void;
}

export interface EduFeedback {
  type: 'ok' | 'warn';
  summary: string;
  why: string;
  practice: string;
}

export function clearFeedback(el: HTMLElement): void {
  el.className = 'task-feedback hidden';
  el.innerHTML = '';
}

export function setEduFeedback(el: HTMLElement, fb: EduFeedback): void {
  el.className = `task-feedback ${fb.type}`;
  el.innerHTML = '';

  const s = document.createElement('div');
  s.className = 'edu-fb-summary';
  s.textContent = fb.summary;

  const w = document.createElement('div');
  w.className = 'edu-fb-row';
  const wStrong = document.createElement('strong');
  wStrong.textContent = 'Почему так: ';
  w.append(wStrong, document.createTextNode(fb.why));

  const p = document.createElement('div');
  p.className = 'edu-fb-row';
  const pStrong = document.createElement('strong');
  pStrong.textContent = 'В реальной профессии: ';
  p.append(pStrong, document.createTextNode(fb.practice));

  el.append(s, w, p);
  requestAnimationFrame(() => {
    const scrollBody = document.getElementById('task-scroll-body');
    if (scrollBody) {
      scrollBody.scrollTop = scrollBody.scrollHeight;
    } else {
      el.scrollIntoView({ behavior: 'auto', block: 'end' });
    }
  });
}

export function appendModelNote(container: HTMLElement, text: string): void {
  const note = document.createElement('div');
  note.className = 'edu-model-badge';
  const strong = document.createElement('strong');
  strong.textContent = 'Учебная модель: ';
  note.append(strong, document.createTextNode(text));
  container.appendChild(note);
}

export function addActionButton(
  parent: HTMLElement,
  label: string,
  cls: string,
  onClick: () => void
): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.className = cls;
  btn.textContent = label;
  btn.addEventListener('click', onClick);
  parent.appendChild(btn);
  return btn;
}

export function scaledPenalty(ctx: TaskContext, basePoints: number): number {
  return Math.max(0, Math.round(basePoints * (ctx.diffConfig.mistakePointPenalty / 10)));
}

export function scaledMetricPenalty(ctx: TaskContext, baseDelta: number): number {
  const s = ctx.diffConfig.mistakeMetricScale;
  return baseDelta < 0 ? Math.min(-1, Math.round(baseDelta * s)) : Math.round(baseDelta);
}

export function preserveTaskScroll(renderFn: () => void): void {
  const scrollEl = document.getElementById('task-scroll-body');
  const prevTop = scrollEl ? scrollEl.scrollTop : 0;
  renderFn();
  if (scrollEl) {
    const maxTop = Math.max(0, scrollEl.scrollHeight - scrollEl.clientHeight);
    scrollEl.scrollTop = Math.min(prevTop, maxTop);
  }
}

export interface DndItemDef {
  id: string;
  label: string;
  icon: string;
  sub?: string;
  color?: string;
}

export interface DndSlotDef {
  slotId: string;
  acceptItemId: string;
  label: string;
  placedItem?: DndItemDef | null;
}

const lastSelectedByParent = new WeakMap<HTMLElement, string | null>();

/**
 * Unified PointerEvents drag-and-drop + tap-to-place builder.
 * Supports dragging with mouse or touch (via dedicated handle with smooth edge auto-scroll)
 * AND tapping item -> tapping slot on any screen size while keeping vertical list scrolling smooth.
 */
export function renderDragDropBoard(opts: {
  parent: HTMLElement;
  items: DndItemDef[];
  slots: DndSlotDef[];
  placedIds: Set<string>;
  selectedItemId: string | null;
  onSelectItem: (id: string | null) => void;
  onDropAttempt: (itemId: string, slotId: string) => void;
  verticalSlots?: boolean;
  trayLabel?: string;
  slotsLabel?: string;
}): () => void {
  const {
    parent,
    items,
    slots,
    placedIds,
    selectedItemId,
    onSelectItem,
    onDropAttempt,
    verticalSlots = false,
    trayLabel = 'Элементы (тяните за ⋮⋮ на ячейку или нажмите для выбора):',
    slotsLabel = 'Сборочная зона:',
  } = opts;

  const board = document.createElement('div');
  board.className = 'dnd-board';

  const selectedItem = selectedItemId ? items.find((i) => i.id === selectedItemId) ?? null : null;
  if (selectedItem) {
    const selBar = document.createElement('div');
    selBar.className = 'dnd-selection-bar';
    const textSpan = document.createElement('span');
    textSpan.innerHTML = `Выбрано: <strong>${selectedItem.icon} ${selectedItem.label}</strong> — нажмите на ячейку`;
    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'dnd-clear-sel';
    clearBtn.title = 'Отменить выбор';
    clearBtn.setAttribute('aria-label', 'Отменить выбор');
    clearBtn.textContent = '✕';
    clearBtn.addEventListener('click', () => onSelectItem(null));
    selBar.append(textSpan, clearBtn);
    board.appendChild(selBar);
  }

  const slotsHead = document.createElement('div');
  slotsHead.className = 'dnd-section-label';
  slotsHead.textContent = slotsLabel;
  board.appendChild(slotsHead);

  const slotsGrid = document.createElement('div');
  slotsGrid.className = `dnd-slots ${verticalSlots ? 'vertical' : ''}`;

  for (const s of slots) {
    const isFilled = Boolean(s.placedItem);
    const slotEl = document.createElement('button');
    slotEl.type = 'button';
    slotEl.className = `dnd-slot ${isFilled ? 'filled' : selectedItemId ? 'awaiting' : ''}`;
    slotEl.dataset.slotId = s.slotId;
    if (s.placedItem?.color && isFilled) {
      slotEl.style.borderColor = s.placedItem.color;
      slotEl.style.background = `${s.placedItem.color}33`;
    }
    slotEl.innerHTML = isFilled
      ? `<span class="dnd-slot-main">${s.placedItem!.icon} ${s.placedItem!.label}</span><span class="tag-pill green">✓ Установлено</span>`
      : `<span class="dnd-slot-main">${s.label}</span><span class="dnd-slot-hint">${selectedItemId ? 'Поместить сюда' : 'Перетащите'}</span>`;
    slotEl.addEventListener('click', () => {
      if (isFilled || !selectedItemId) return;
      onDropAttempt(selectedItemId, s.slotId);
    });
    slotsGrid.appendChild(slotEl);
  }
  board.appendChild(slotsGrid);

  const available = items.filter((it) => !placedIds.has(it.id));
  let ghostEl: HTMLElement | null = null;
  let scrollRaf: number | null = null;
  let suppressNextClick = false;
  let activeDrag: {
    itemId: string;
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    dragging: boolean;
    sourceEl: HTMLElement;
  } | null = null;

  const getScrollContainer = (): HTMLElement | null => {
    let cur: HTMLElement | null = board.parentElement;
    while (cur) {
      const st = window.getComputedStyle(cur);
      if (
        (st.overflowY === 'auto' || st.overflowY === 'scroll') &&
        cur.scrollHeight > cur.clientHeight + 2
      ) {
        return cur;
      }
      cur = cur.parentElement;
    }
    return null;
  };

  const updateHoverAt = (x: number, y: number) => {
    board.querySelectorAll('.dnd-slot.hover-target').forEach((el) => el.classList.remove('hover-target'));
    const els = document.elementsFromPoint(x, y);
    const slotEl = els.find(
      (el): el is HTMLElement =>
        el instanceof HTMLElement &&
        board.contains(el) &&
        Boolean(el.dataset.slotId) &&
        !el.classList.contains('filled')
    );
    if (slotEl) {
      slotEl.classList.add('hover-target');
    }
  };

  const stopAutoScroll = () => {
    if (scrollRaf !== null) {
      cancelAnimationFrame(scrollRaf);
      scrollRaf = null;
    }
  };

  const runAutoScroll = () => {
    if (!activeDrag || !activeDrag.dragging) {
      scrollRaf = null;
      return;
    }
    const scrollEl = getScrollContainer();
    if (scrollEl) {
      const rect = scrollEl.getBoundingClientRect();
      const zone = Math.min(62, Math.max(36, rect.height * 0.25));
      const xInRange = activeDrag.lastX >= rect.left - 80 && activeDrag.lastX <= rect.right + 80;
      let scrolled = false;
      if (xInRange && activeDrag.lastY < rect.top + zone && scrollEl.scrollTop > 0) {
        const ratio = Math.min(1.8, (rect.top + zone - activeDrag.lastY) / zone);
        const step = Math.max(3, Math.round(ratio * 10));
        scrollEl.scrollTop = Math.max(0, scrollEl.scrollTop - step);
        scrolled = true;
      } else if (
        xInRange &&
        activeDrag.lastY > rect.bottom - zone &&
        scrollEl.scrollTop < scrollEl.scrollHeight - scrollEl.clientHeight
      ) {
        const ratio = Math.min(1.8, (activeDrag.lastY - (rect.bottom - zone)) / zone);
        const step = Math.max(3, Math.round(ratio * 10));
        scrollEl.scrollTop = Math.min(scrollEl.scrollHeight - scrollEl.clientHeight, scrollEl.scrollTop + step);
        scrolled = true;
      }
      if (scrolled) {
        updateHoverAt(activeDrag.lastX, activeDrag.lastY);
      }
    }
    scrollRaf = requestAnimationFrame(runAutoScroll);
  };

  const startAutoScroll = () => {
    if (scrollRaf === null) {
      scrollRaf = requestAnimationFrame(runAutoScroll);
    }
  };

  const cleanupGhost = () => {
    stopAutoScroll();
    if (ghostEl) {
      ghostEl.remove();
      ghostEl = null;
    }
    board.querySelectorAll('.dnd-slot.hover-target').forEach((el) => el.classList.remove('hover-target'));
  };

  const onWindowMove = (ev: PointerEvent) => {
    if (!activeDrag || ev.pointerId !== activeDrag.pointerId) return;
    activeDrag.lastX = ev.clientX;
    activeDrag.lastY = ev.clientY;
    const dx = ev.clientX - activeDrag.startX;
    const dy = ev.clientY - activeDrag.startY;
    if (!activeDrag.dragging && Math.hypot(dx, dy) > 6) {
      activeDrag.dragging = true;
      ghostEl = document.createElement('div');
      ghostEl.className = 'dnd-ghost';
      ghostEl.textContent = activeDrag.sourceEl.dataset.dragLabel || 'Элемент';
      document.body.appendChild(ghostEl);
      activeDrag.sourceEl.classList.add('is-dragging');
      startAutoScroll();
    }
    if (activeDrag.dragging && ghostEl) {
      ghostEl.style.left = `${ev.clientX}px`;
      ghostEl.style.top = `${ev.clientY}px`;
      updateHoverAt(ev.clientX, ev.clientY);
    }
  };

  const onWindowUp = (ev: PointerEvent) => {
    if (!activeDrag || ev.pointerId !== activeDrag.pointerId) return;
    const drag = activeDrag;
    activeDrag = null;
    drag.sourceEl.classList.remove('is-dragging');
    const wasDragging = drag.dragging;
    cleanupGhost();
    suppressNextClick = true;
    window.setTimeout(() => {
      suppressNextClick = false;
    }, 0);

    if (wasDragging) {
      const els = document.elementsFromPoint(ev.clientX, ev.clientY);
      const slotEl = els.find(
        (el): el is HTMLElement =>
          el instanceof HTMLElement &&
          board.contains(el) &&
          Boolean(el.dataset.slotId) &&
          !el.classList.contains('filled')
      );
      if (slotEl?.dataset.slotId) {
        onDropAttempt(drag.itemId, slotEl.dataset.slotId);
      }
    } else {
      onSelectItem(selectedItemId === drag.itemId ? null : drag.itemId);
    }
  };

  window.addEventListener('pointermove', onWindowMove);
  window.addEventListener('pointerup', onWindowUp);
  window.addEventListener('pointercancel', onWindowUp);

  if (available.length > 0) {
    const trayHead = document.createElement('div');
    trayHead.className = 'dnd-section-label';
    trayHead.textContent = trayLabel;
    board.appendChild(trayHead);

    const tray = document.createElement('div');
    tray.className = 'dnd-tray';
    for (const it of available) {
      const chip = document.createElement('div');
      chip.className = `dnd-chip ${selectedItemId === it.id ? 'selected' : ''}`;
      chip.setAttribute('role', 'button');
      chip.setAttribute('tabindex', '0');
      chip.dataset.itemId = it.id;
      chip.dataset.dragLabel = `${it.icon} ${it.label}`;
      if (it.color) {
        chip.style.borderLeft = `4px solid ${it.color}`;
      }

      const main = document.createElement('div');
      main.className = 'dnd-chip-main';
      main.innerHTML = `<span class="dnd-chip-icon">${it.icon}</span><div class="dnd-chip-text"><strong>${it.label}</strong>${it.sub ? `<small>${it.sub}</small>` : ''}</div>`;

      const handle = document.createElement('div');
      handle.className = 'dnd-drag-handle';
      handle.setAttribute('aria-label', `Перетащить: ${it.label}`);
      handle.title = 'Потяните за ручку, чтобы перетащить на позицию';
      handle.textContent = '⋮⋮';

      chip.append(main, handle);

      chip.addEventListener('pointerdown', (ev) => {
        if (ev.pointerType === 'mouse') {
          if (ev.button !== 0) return;
          ev.preventDefault();
          activeDrag = {
            itemId: it.id,
            pointerId: ev.pointerId,
            startX: ev.clientX,
            startY: ev.clientY,
            lastX: ev.clientX,
            lastY: ev.clientY,
            dragging: false,
            sourceEl: chip,
          };
          return;
        }
        // On touch/pen: dedicated handle starts drag immediately without interfering with list scroll;
        // touching the card body allows native pan-y scrolling + tap-to-select via click.
        const onHandle = Boolean((ev.target as HTMLElement | null)?.closest('.dnd-drag-handle'));
        if (!onHandle) return;
        ev.preventDefault();
        activeDrag = {
          itemId: it.id,
          pointerId: ev.pointerId,
          startX: ev.clientX,
          startY: ev.clientY,
          lastX: ev.clientX,
          lastY: ev.clientY,
          dragging: false,
          sourceEl: chip,
        };
      });

      chip.addEventListener('click', () => {
        if (suppressNextClick) {
          suppressNextClick = false;
          return;
        }
        onSelectItem(selectedItemId === it.id ? null : it.id);
      });

      chip.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          onSelectItem(selectedItemId === it.id ? null : it.id);
        }
      });
      tray.appendChild(chip);
    }
    board.appendChild(tray);
  }

  parent.appendChild(board);

  // If a new item was just selected via tap, smoothly scroll unfilled slots into view when off-screen
  const prevSelected = lastSelectedByParent.get(parent) ?? null;
  lastSelectedByParent.set(parent, selectedItemId);
  if (selectedItemId && selectedItemId !== prevSelected) {
    requestAnimationFrame(() => {
      const scrollEl = getScrollContainer();
      const firstOpen = slotsGrid.querySelector('.dnd-slot:not(.filled)') as HTMLElement | null;
      if (!scrollEl || !firstOpen) return;
      const sRect = scrollEl.getBoundingClientRect();
      const oRect = firstOpen.getBoundingClientRect();
      if (oRect.top < sRect.top + 38 || oRect.bottom > sRect.bottom - 8) {
        const delta = oRect.top - sRect.top - 42;
        scrollEl.scrollTo({
          top: Math.max(0, scrollEl.scrollTop + delta),
          behavior: 'smooth',
        });
      }
    });
  }

  return () => {
    activeDrag = null;
    cleanupGhost();
    window.removeEventListener('pointermove', onWindowMove);
    window.removeEventListener('pointerup', onWindowUp);
    window.removeEventListener('pointercancel', onWindowUp);
  };
}
