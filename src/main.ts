import * as THREE from 'three';
import type {
  DifficultyId,
  GameStateSnapshot,
  ProfessionId,
  ProjectMetrics,
  SaveData,
  ScreenType,
  SiteLiveStatus,
} from './types';
import { PROFESSIONS, getProfessionById, getRankForScore } from './data/professions';
import { getDifficultyConfig } from './data/difficulty';
import { World3D } from './world3d';
import { AudioManager } from './audio';
import { createDefaultSave, loadSaveData, persistSaveData, registerAutoSave } from './platform';
import { TASKS_PER_PROFESSION, createTaskController, type TaskController } from './tasks/taskRunner';

const INITIAL_METRICS: ProjectMetrics = {
  budget: 75,
  quality: 75,
  schedule: 75,
  reliability: 75,
};

const DEFAULT_SITE_STATUS: SiteLiveStatus = {
  stageTitle: 'Готовая магистраль',
  message: 'Демонстрационный 3D-макет трассы и моста через реку.',
  tone: 'info',
};

class AvtodorGame {
  private world: World3D;
  private audio: AudioManager;
  private timer = new THREE.Timer();
  private paused = false;

  private screen: ScreenType = 'title';
  private activeProfession: ProfessionId | null = null;
  private difficulty: DifficultyId = 'specialist';
  private taskIndex = 0;
  private score = 0;
  private metrics: ProjectMetrics = { ...INITIAL_METRICS };
  private saveData: SaveData = createDefaultSave();
  private currentTask: TaskController | null = null;
  private siteStatus: SiteLiveStatus = { ...DEFAULT_SITE_STATUS };
  private hintUsedForTask = false;
  private currentHintProvider: (() => string) | null = null;

  // DOM Elements
  private screenTitle = document.getElementById('screen-title')!;
  private screenSelect = document.getElementById('screen-select')!;
  private screenFinale = document.getElementById('screen-finale')!;
  private modalAbout = document.getElementById('modal-about')!;
  private hudLayer = document.getElementById('hud-layer')!;

  private profGrid = document.getElementById('profession-grid')!;
  private hudRoleTitle = document.getElementById('hud-role-title')!;
  private hudStepLabel = document.getElementById('hud-step-label')!;
  private hudScore = document.getElementById('hud-score')!;

  private siteLiveBox = document.getElementById('site-live-box')!;
  private siteLiveStage = document.getElementById('site-live-stage')!;
  private siteLiveMsg = document.getElementById('site-live-msg')!;
  private siteLiveNext = document.getElementById('site-live-next')!;

  private mentorToast = document.getElementById('mentor-toast')!;
  private mentorText = document.getElementById('mentor-text')!;
  private btnMentorReopen = document.getElementById('btn-mentor-reopen')!;
  private mentorDismissed = false;

  private taskPanel = document.getElementById('task-panel')!;
  private taskKicker = document.getElementById('task-kicker')!;
  private taskTitle = document.getElementById('task-title')!;
  private taskDesc = document.getElementById('task-desc')!;
  private taskHintBox = document.getElementById('task-hint-box')!;
  private btnHintTask = document.getElementById('btn-hint-task') as HTMLButtonElement;
  private taskContent = document.getElementById('task-content')!;
  private taskFeedback = document.getElementById('task-feedback')!;
  private taskActions = document.getElementById('task-actions')!;

  private muteButtons: HTMLElement[] = [
    document.getElementById('btn-mute-title')!,
    document.getElementById('btn-mute-select')!,
    document.getElementById('btn-mute-hud')!,
  ];

  private stateSnapshot: GameStateSnapshot;

  constructor() {
    const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
    this.world = new World3D(canvas);
    this.audio = new AudioManager(false);

    this.stateSnapshot = this.buildStateSnapshot();
    this.bindUIEvents();
    this.renderDifficultySelectors();
    this.renderProfessionCards();
    this.registerWindowHandle();
    this.hydrateSave();

    // Unlock audio on first interaction anywhere
    const unlockOnce = () => {
      this.audio.unlockAndStart();
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce);
    window.addEventListener('keydown', unlockOnce);

    requestAnimationFrame((t) => this.loop(t));
  }

  private async hydrateSave(): Promise<void> {
    this.saveData = await loadSaveData();
    this.difficulty = this.saveData.difficulty ?? 'specialist';
    if (this.saveData.muted !== this.audio.isMuted()) {
      this.audio.toggleMute();
    }
    this.saveData.simplifiedMode = false;
    this.world.setSimplifiedMode(false);
    this.updateMuteIcons();
    this.renderDifficultySelectors();
    this.renderProfessionCards();
    this.syncStateSnapshot();
    registerAutoSave(() => this.saveData);
  }

  private setDifficulty(diff: DifficultyId): void {
    this.difficulty = diff;
    this.saveData.difficulty = diff;
    this.renderDifficultySelectors();
    this.syncStateSnapshot();
    persistSaveData(this.saveData);
  }

  private renderDifficultySelectors(): void {
    const cfg = getDifficultyConfig(this.difficulty);
    document.querySelectorAll<HTMLButtonElement>('.diff-pill[data-diff]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.diff === this.difficulty);
    });
    const titleDesc = document.getElementById('title-diff-desc');
    if (titleDesc) titleDesc.textContent = cfg.description;
    const selectDesc = document.getElementById('select-diff-desc');
    if (selectDesc) selectDesc.textContent = `Бонус без подсказки: +${cfg.noHintBonus} очков`;
  }

  private bindUIEvents(): void {
    // Difficulty selectors (on Title and Select screens)
    document.querySelectorAll<HTMLButtonElement>('.diff-pill[data-diff]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const d = btn.dataset.diff as DifficultyId | undefined;
        if (!d) return;
        this.audio.play('click');
        this.setDifficulty(d);
      });
    });

    // Title screen buttons
    document.getElementById('btn-start-game')!.addEventListener('click', () => {
      this.audio.play('click');
      this.showSelectScreen();
    });
    document.getElementById('btn-choose-prof')!.addEventListener('click', () => {
      this.audio.play('click');
      this.showSelectScreen();
    });
    document.getElementById('btn-about-college')!.addEventListener('click', () => {
      this.audio.play('click');
      this.modalAbout.classList.remove('hidden');
    });

    // About modal
    const closeAbout = () => {
      this.audio.play('click');
      this.modalAbout.classList.add('hidden');
    };
    document.getElementById('btn-about-close')!.addEventListener('click', closeAbout);
    document.getElementById('btn-about-back')!.addEventListener('click', closeAbout);
    document.getElementById('btn-about-to-select')!.addEventListener('click', () => {
      this.audio.play('click');
      this.modalAbout.classList.add('hidden');
      this.showSelectScreen();
    });

    // Select screen
    document.getElementById('btn-select-back')!.addEventListener('click', () => {
      this.audio.play('click');
      this.showTitleScreen();
    });

    // HUD controls
    document.getElementById('btn-hud-home')!.addEventListener('click', () => {
      this.audio.play('click');
      this.showSelectScreen();
    });
    document.getElementById('btn-mentor-close')!.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.play('click');
      this.dismissMentor();
    });
    this.btnMentorReopen.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.play('click');
      this.reopenMentor();
    });

    this.btnHintTask.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.play('click');
      this.triggerTaskHint();
    });

    const toggleLiveBox = () => {
      this.audio.play('click');
      this.siteLiveBox.classList.toggle('collapsed');
      const btn = document.getElementById('btn-toggle-live')!;
      btn.textContent = this.siteLiveBox.classList.contains('collapsed') ? '▴' : '▾';
    };
    document.getElementById('btn-toggle-live')!.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleLiveBox();
    });
    document.getElementById('btn-close-live')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.play('click');
      this.siteLiveBox.classList.add('hidden');
    });
    document.getElementById('site-live-header')?.addEventListener('click', toggleLiveBox);

    const toggleTaskPanel = () => {
      this.audio.play('click');
      this.taskPanel.classList.toggle('collapsed');
      const btn = document.getElementById('btn-toggle-panel')!;
      btn.textContent = this.taskPanel.classList.contains('collapsed') ? '▴' : '▾';
    };
    document.getElementById('btn-toggle-panel')!.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleTaskPanel();
    });
    this.taskPanel.querySelector('.task-header')?.addEventListener('click', toggleTaskPanel);

    // Finale buttons
    document.getElementById('btn-try-another')!.addEventListener('click', () => {
      this.audio.play('click');
      this.showSelectScreen();
    });
    document.getElementById('btn-replay-prof')!.addEventListener('click', () => {
      this.audio.play('click');
      if (this.activeProfession) {
        this.startProfession(this.activeProfession);
      } else {
        this.showSelectScreen();
      }
    });
    document.getElementById('btn-finale-home')!.addEventListener('click', () => {
      this.audio.play('click');
      this.showTitleScreen();
    });

    // Mute buttons across all screens
    for (const btn of this.muteButtons) {
      btn.addEventListener('click', () => {
        const muted = this.audio.toggleMute();
        this.saveData.muted = muted;
        this.updateMuteIcons();
        persistSaveData(this.saveData);
      });
    }

    // Fullscreen buttons across all screens
    const fsButtons = document.querySelectorAll<HTMLButtonElement>('.btn-fullscreen');
    const syncFsIcons = () => {
      const isFs = Boolean(document.fullscreenElement);
      fsButtons.forEach((b) => {
        b.textContent = isFs ? '🗗' : '⛶';
        b.title = isFs ? 'Выйти из полноэкранного режима' : 'Полноэкранный режим';
      });
    };
    fsButtons.forEach((btn) => {
      if (!document.fullscreenEnabled) {
        btn.classList.add('hidden');
        return;
      }
      btn.addEventListener('click', async () => {
        this.audio.play('click');
        try {
          if (!document.fullscreenElement) {
            await document.documentElement.requestFullscreen();
          } else {
            await document.exitFullscreen();
          }
        } catch {
          // Ignore blocked fullscreen in restricted iframes
        }
        syncFsIcons();
      });
    });
    document.addEventListener('fullscreenchange', syncFsIcons);

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!this.modalAbout.classList.contains('hidden')) {
          this.modalAbout.classList.add('hidden');
        } else if (!this.mentorToast.classList.contains('hidden')) {
          this.dismissMentor();
        }
      }
    });
  }

  private triggerTaskHint(): void {
    const text = this.currentHintProvider
      ? this.currentHintProvider()
      : 'Внимательно изучите 3D-макет и подсказки наставника внизу экрана.';
    if (!this.hintUsedForTask && this.difficulty !== 'beginner') {
      this.hintUsedForTask = true;
    } else if (this.difficulty === 'beginner') {
      // Beginner gets 1 free hint without losing no-hint bonus!
      this.hintUsedForTask = false;
    }
    this.taskHintBox.textContent = `💡 Подсказка: ${text}`;
    this.taskHintBox.classList.remove('hidden');
    this.btnHintTask.classList.add('used');
    const scrollBody = document.getElementById('task-scroll-body');
    if (scrollBody) scrollBody.scrollTop = 0;
  }

  private updateMuteIcons(): void {
    const icon = this.audio.isMuted() ? '🔇' : '🔊';
    for (const btn of this.muteButtons) {
      btn.textContent = icon;
    }
  }

  private buildFallbackSvgUrl(profId: ProfessionId, title: string): string {
    const icons: Record<ProfessionId, string> = {
      bridge: `<path d="M24 148 Q160 66 296 148" fill="none" stroke="#38bdf8" stroke-width="8"/><line x1="24" y1="148" x2="296" y2="148" stroke="#fbbf24" stroke-width="7"/><rect x="70" y="148" width="16" height="36" fill="#cbd5e1"/><rect x="234" y="148" width="16" height="36" fill="#cbd5e1"/><rect x="0" y="170" width="320" height="30" fill="#0284c7" opacity="0.65"/>`,
      road: `<polygon points="36,184 128,92 192,92 284,184" fill="#334155"/><line x1="160" y1="100" x2="160" y2="176" stroke="#fbbf24" stroke-width="5" stroke-dasharray="14 10"/><rect x="116" y="120" width="54" height="32" rx="6" fill="#f59e0b"/><circle cx="128" cy="154" r="10" fill="#0f172a"/><circle cx="158" cy="154" r="10" fill="#0f172a"/>`,
      urban: `<rect x="40" y="110" width="240" height="58" rx="6" fill="#334155"/><rect x="40" y="96" width="240" height="14" fill="#10b981"/><rect x="148" y="110" width="16" height="58" fill="#f8fafc" opacity="0.8"/><circle cx="96" cy="82" r="14" fill="#fbbf24"/><rect x="210" y="64" width="32" height="44" rx="4" fill="#0284c7"/>`,
      geodesy: `<line x1="90" y1="176" x2="118" y2="96" stroke="#fbbf24" stroke-width="5"/><line x1="146" y1="176" x2="118" y2="96" stroke="#fbbf24" stroke-width="5"/><rect x="104" y="72" width="28" height="24" rx="4" fill="#0284c7"/><line x1="132" y1="84" x2="246" y2="108" stroke="#38bdf8" stroke-width="3" stroke-dasharray="6 4"/><line x1="246" y1="74" x2="246" y2="176" stroke="#f43f5e" stroke-width="5"/>`,
      machinery: `<rect x="76" y="102" width="96" height="48" rx="8" fill="#f59e0b"/><rect x="120" y="76" width="44" height="30" rx="5" fill="#fbbf24"/><circle cx="98" cy="154" r="18" fill="#0f172a" stroke="#94a3b8" stroke-width="4"/><circle cx="154" cy="154" r="18" fill="#0f172a" stroke="#94a3b8" stroke-width="4"/><path d="M172 120 L226 86 L246 128" fill="none" stroke="#38bdf8" stroke-width="7" stroke-linecap="round"/>`,
      quality: `<circle cx="144" cy="96" r="44" fill="none" stroke="#10b981" stroke-width="7"/><path d="M124 96 l14 14 l28 -30" fill="none" stroke="#34d399" stroke-width="7" stroke-linecap="round"/><rect x="206" y="72" width="44" height="76" rx="8" fill="#fbbf24"/><circle cx="228" cy="100" r="10" fill="#0f172a"/>`,
      economy: `<rect x="48" y="42" width="150" height="114" rx="8" fill="#1e3a5f" stroke="#38bdf8" stroke-width="3"/><line x1="68" y1="70" x2="176" y2="70" stroke="#93c5fd" stroke-width="4"/><line x1="68" y1="94" x2="152" y2="94" stroke="#93c5fd" stroke-width="4"/><rect x="74" y="114" width="20" height="30" fill="#fbbf24"/><rect x="104" y="102" width="20" height="42" fill="#10b981"/><rect x="134" y="86" width="20" height="58" fill="#38bdf8"/><circle cx="240" cy="136" r="28" fill="#f59e0b"/><text x="240" y="146" text-anchor="middle" font-size="28" font-weight="bold" fill="#0f172a">₽</text>`,
      insurance: `<path d="M160 44 L224 68 L224 114 C224 148 194 170 160 182 C126 170 96 148 96 114 L96 68 Z" fill="#1e3a5f" stroke="#fbbf24" stroke-width="6"/><path d="M136 114 L154 132 L188 96" fill="none" stroke="#10b981" stroke-width="8" stroke-linecap="round"/>`,
    };
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0f233d"/><stop offset="100%" stop-color="#1d426c"/></linearGradient></defs><rect width="320" height="200" fill="url(#g)"/>${icons[profId]}<text x="160" y="28" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" fill="#fde68a">${title.slice(0, 28)}</text></svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  private renderProfessionCards(): void {
    const existingCards = this.profGrid.querySelectorAll<HTMLElement>('.prof-card[data-prof]');
    if (existingCards.length === PROFESSIONS.length) {
      for (const prof of PROFESSIONS) {
        const card = this.profGrid.querySelector<HTMLElement>(`.prof-card[data-prof="${prof.id}"]`);
        if (!card) continue;
        const completed = this.saveData.completedProfessions.includes(prof.id);
        const best = this.saveData.bestScores[prof.id];

        const badge = card.querySelector<HTMLElement>('.prof-done-badge');
        if (badge) {
          if (completed) {
            badge.textContent = `✓ ПРОЙДЕНО${best ? ` (${best})` : ''}`;
            badge.classList.remove('hidden');
          } else {
            badge.classList.add('hidden');
          }
        }

        const img = card.querySelector<HTMLImageElement>('.prof-img-wrap img');
        if (img && !img.dataset.fallbackBound) {
          img.dataset.fallbackBound = '1';
          const applyFallback = () => {
            if (img.dataset.fallbackApplied) return;
            img.dataset.fallbackApplied = '1';
            img.src = this.buildFallbackSvgUrl(prof.id, prof.shortTitle);
          };
          img.addEventListener('error', applyFallback);
          if (img.complete && img.naturalWidth === 0) {
            applyFallback();
          }
        }

        const btn = card.querySelector<HTMLButtonElement>('button[data-prof]');
        if (btn && !btn.dataset.bound) {
          btn.dataset.bound = '1';
          btn.addEventListener('click', () => {
            this.audio.play('click');
            this.startProfession(prof.id);
          });
        }
      }
      return;
    }

    this.profGrid.innerHTML = '';
    for (const prof of PROFESSIONS) {
      const completed = this.saveData.completedProfessions.includes(prof.id);
      const best = this.saveData.bestScores[prof.id];

      const card = document.createElement('div');
      card.className = 'prof-card';
      card.dataset.prof = prof.id;
      card.innerHTML = `
        <div class="prof-img-wrap">
          <img src="${prof.image}" alt="${prof.code} — ${prof.title}" loading="eager" />
          <div class="prof-code-badge">${prof.code}</div>
          <div class="prof-focus-tag">${prof.focusLabel}</div>
          <div class="prof-done-badge ${completed ? '' : 'hidden'}">${completed ? `✓ ПРОЙДЕНО${best ? ` (${best})` : ''}` : ''}</div>
        </div>
        <div class="prof-card-body">
          <h3 class="prof-card-title">${prof.code} — ${prof.title}</h3>
          <p class="prof-card-desc">${prof.description}</p>
          <button class="btn-primary" data-prof="${prof.id}">ВЫБРАТЬ</button>
        </div>
      `;
      const img = card.querySelector<HTMLImageElement>('img')!;
      img.addEventListener('error', () => {
        if (!img.dataset.fallbackApplied) {
          img.dataset.fallbackApplied = '1';
          img.src = this.buildFallbackSvgUrl(prof.id, prof.shortTitle);
        }
      });
      const btn = card.querySelector<HTMLButtonElement>('button[data-prof]')!;
      btn.dataset.bound = '1';
      btn.addEventListener('click', () => {
        this.audio.play('click');
        this.startProfession(prof.id);
      });
      this.profGrid.appendChild(card);
    }
  }

  private hideAllScreens(): void {
    this.screenTitle.classList.add('hidden');
    this.screenSelect.classList.add('hidden');
    this.screenFinale.classList.add('hidden');
    this.hudLayer.classList.add('hidden');
    this.modalAbout.classList.add('hidden');
  }

  public showTitleScreen(): void {
    this.cleanupCurrentTask();
    this.hideAllScreens();
    this.screen = 'title';
    this.screenTitle.classList.remove('hidden');
    this.renderDifficultySelectors();
    this.world.resetToCompleteDiorama();
    this.world.setAutoOrbit(true);
    this.world.focusCamera('overview');
    this.syncStateSnapshot();
  }

  public showSelectScreen(): void {
    this.cleanupCurrentTask();
    this.hideAllScreens();
    this.screen = 'select';
    this.renderDifficultySelectors();
    this.renderProfessionCards();
    this.screenSelect.classList.remove('hidden');
    this.screenSelect.scrollTop = 0;
    this.world.resetToCompleteDiorama();
    this.world.setAutoOrbit(true);
    this.syncStateSnapshot();
  }

  public startProfession(id: ProfessionId): void {
    this.cleanupCurrentTask();
    this.hideAllScreens();
    this.screen = 'playing';
    this.activeProfession = id;
    this.taskIndex = 0;
    this.score = 0;

    const startMetric = this.difficulty === 'beginner' ? 80 : this.difficulty === 'expert' ? 70 : 75;
    this.metrics = {
      budget: startMetric,
      quality: startMetric,
      schedule: startMetric,
      reliability: startMetric,
    };

    this.world.resetToCompleteDiorama();
    this.world.setAutoOrbit(false);

    const prof = getProfessionById(id);
    this.hudRoleTitle.textContent = `${prof.code} • ${prof.shortTitle}`;
    this.hudLayer.classList.remove('hidden');
    this.taskPanel.classList.remove('collapsed');
    document.getElementById('btn-toggle-panel')!.textContent = '▾';
    this.siteLiveBox.classList.remove('hidden', 'collapsed');
    document.getElementById('btn-toggle-live')!.textContent = '▾';

    this.updateHudMetrics();
    this.mountTask(0);
    this.syncStateSnapshot();
  }

  private mountTask(index: number): void {
    if (!this.activeProfession) return;
    this.cleanupCurrentTask();
    this.taskIndex = index;
    this.hintUsedForTask = false;
    this.currentHintProvider = null;
    this.taskHintBox.textContent = '';
    this.taskHintBox.classList.add('hidden');
    this.btnHintTask.classList.remove('used');

    const diffCfg = getDifficultyConfig(this.difficulty);
    this.hudStepLabel.textContent = `Задание ${index + 1} из ${TASKS_PER_PROFESSION} • ${diffCfg.label}`;
    const scrollBody = document.getElementById('task-scroll-body');
    if (scrollBody) scrollBody.scrollTop = 0;

    this.currentTask = createTaskController(this.activeProfession, index, {
      world: this.world,
      audio: this.audio,
      difficulty: this.difficulty,
      diffConfig: diffCfg,
      container: this.taskContent,
      actionsEl: this.taskActions,
      feedbackEl: this.taskFeedback,
      setHeader: (kicker, title, desc) => {
        this.taskKicker.textContent = kicker;
        this.taskTitle.textContent = title;
        this.taskDesc.textContent = desc;
      },
      setSiteStatus: (status) => this.updateSiteStatus(status),
      getMetrics: () => ({ ...this.metrics }),
      showMentor: (msg) => this.showMentor(msg),
      applyDelta: (delta, points) => this.applyDelta(delta, points),
      registerHint: (provider) => {
        this.currentHintProvider = provider;
      },
      isHintUsed: () => this.hintUsedForTask,
      awardCompletionBonus: () => (this.hintUsedForTask ? 0 : diffCfg.noHintBonus),
      onTaskComplete: () => {
        if (this.taskIndex < TASKS_PER_PROFESSION - 1) {
          this.mountTask(this.taskIndex + 1);
        } else {
          this.showFinaleScreen();
        }
      },
    });

    this.currentTask.mount();
    this.syncStateSnapshot();
  }

  private updateSiteStatus(status: SiteLiveStatus): void {
    this.siteStatus = { ...status };
    this.siteLiveStage.textContent = status.stageTitle;
    this.siteLiveMsg.textContent = status.message;
    if (status.nextHint) {
      this.siteLiveNext.textContent = status.nextHint;
      this.siteLiveNext.classList.remove('hidden');
    } else {
      this.siteLiveNext.textContent = '';
      this.siteLiveNext.classList.add('hidden');
    }
    this.siteLiveBox.classList.remove('tone-info', 'tone-ok', 'tone-warn');
    this.siteLiveBox.classList.add(`tone-${status.tone ?? 'info'}`);
    this.syncStateSnapshot();
  }

  private cleanupCurrentTask(): void {
    if (this.currentTask?.cleanup) {
      this.currentTask.cleanup();
    }
    this.currentTask = null;
  }

  private dismissMentor(): void {
    this.mentorDismissed = true;
    this.mentorToast.classList.add('hidden');
    this.btnMentorReopen.classList.remove('hidden', 'has-unread');
  }

  private reopenMentor(): void {
    this.mentorDismissed = false;
    this.btnMentorReopen.classList.add('hidden');
    this.btnMentorReopen.classList.remove('has-unread');
    this.mentorToast.classList.remove('hidden');
  }

  private showMentor(msg: string): void {
    this.mentorText.textContent = msg;
    if (this.mentorDismissed) {
      this.mentorToast.classList.add('hidden');
      this.btnMentorReopen.classList.remove('hidden');
      this.btnMentorReopen.classList.add('has-unread');
      return;
    }
    this.btnMentorReopen.classList.add('hidden');
    this.btnMentorReopen.classList.remove('has-unread');
    this.mentorToast.classList.remove('hidden');
  }

  private applyDelta(delta: Partial<ProjectMetrics>, points: number): void {
    const prevScore = this.score;
    this.score = Math.max(0, this.score + points);
    if (this.score !== prevScore) {
      const scorePill = document.querySelector('.score-pill');
      if (scorePill) {
        scorePill.classList.remove('flash-up', 'flash-down');
        void (scorePill as HTMLElement).offsetWidth;
        scorePill.classList.add(this.score > prevScore ? 'flash-up' : 'flash-down');
        setTimeout(() => scorePill.classList.remove('flash-up', 'flash-down'), 550);
      }
    }
    const keys: (keyof ProjectMetrics)[] = ['budget', 'quality', 'schedule', 'reliability'];
    for (const k of keys) {
      const d = delta[k];
      if (typeof d === 'number' && d !== 0) {
        this.metrics[k] = Math.max(10, Math.min(100, this.metrics[k] + d));
        const pill = document.querySelector(`.metric-pill[data-metric="${k}"]`);
        if (pill) {
          pill.classList.remove('flash-up', 'flash-down');
          void (pill as HTMLElement).offsetWidth;
          pill.classList.add(d > 0 ? 'flash-up' : 'flash-down');
          setTimeout(() => pill.classList.remove('flash-up', 'flash-down'), 550);
        }
      }
    }
    this.updateHudMetrics();
    this.syncStateSnapshot();
  }

  private updateHudMetrics(): void {
    this.hudScore.textContent = String(this.score);
    const keys: (keyof ProjectMetrics)[] = ['budget', 'quality', 'schedule', 'reliability'];
    for (const k of keys) {
      const valEl = document.getElementById(`val-${k}`);
      const barEl = document.getElementById(`bar-${k}`);
      if (valEl) valEl.textContent = String(this.metrics[k]);
      if (barEl) barEl.style.width = `${this.metrics[k]}%`;
    }
  }

  private showFinaleScreen(): void {
    this.cleanupCurrentTask();
    this.hideAllScreens();
    this.screen = 'gameover';

    const profId = this.activeProfession ?? 'bridge';
    const prof = getProfessionById(profId);

    const avg = Math.round(
      (this.metrics.budget + this.metrics.quality + this.metrics.schedule + this.metrics.reliability) / 4
    );
    const finalScore = this.score + avg;
    this.score = finalScore;

    if (!this.saveData.completedProfessions.includes(profId)) {
      this.saveData.completedProfessions.push(profId);
    }
    this.saveData.bestScores[profId] = Math.max(this.saveData.bestScores[profId] ?? 0, finalScore);
    this.saveData.totalScore = Object.values(this.saveData.bestScores).reduce((a, b) => a + (b ?? 0), 0);
    persistSaveData(this.saveData);

    document.getElementById('finale-rank')!.textContent = getRankForScore(profId, finalScore);
    document.getElementById('finale-prof-name')!.textContent = `${prof.code} — ${prof.title} • ${getDifficultyConfig(this.difficulty).label}`;
    document.getElementById('finale-score')!.textContent = String(finalScore);
    document.getElementById('finale-summary')!.textContent = prof.finaleSummary;

    const finaleMetrics = document.getElementById('finale-metrics')!;
    const labels: { key: keyof ProjectMetrics; name: string; cls: string }[] = [
      { key: 'budget', name: 'Бюджет', cls: 'fill-budget' },
      { key: 'quality', name: 'Качество', cls: 'fill-quality' },
      { key: 'schedule', name: 'Сроки', cls: 'fill-schedule' },
      { key: 'reliability', name: 'Надёжность', cls: 'fill-reliability' },
    ];
    finaleMetrics.innerHTML = labels
      .map(
        (m) => `
      <div class="metric-pill">
        <div class="metric-head">
          <span class="metric-name">${m.name}</span>
          <span class="metric-val">${this.metrics[m.key]}%</span>
        </div>
        <div class="metric-track"><div class="metric-fill ${m.cls}" style="width:${this.metrics[m.key]}%"></div></div>
      </div>`
      )
      .join('');

    this.world.setCelebration(true);
    this.world.setAutoOrbit(true);
    this.world.focusCamera('finale');
    this.audio.play('fanfare');

    this.screenFinale.classList.remove('hidden');
    this.syncStateSnapshot();
  }

  private buildStateSnapshot(): GameStateSnapshot {
    return {
      screen: this.screen,
      score: this.score,
      lives: 3,
      profession: this.activeProfession,
      difficulty: this.difficulty,
      taskIndex: this.taskIndex,
      totalTasks: TASKS_PER_PROFESSION,
      metrics: { ...this.metrics },
      completedProfessions: [...this.saveData.completedProfessions],
      simplifiedMode: this.saveData.simplifiedMode,
      siteStatus: { ...this.siteStatus },
      player: { x: 0, y: 0, z: 0 },
    };
  }

  private syncStateSnapshot(): void {
    const next = this.buildStateSnapshot();
    this.stateSnapshot.screen = next.screen;
    this.stateSnapshot.score = next.score;
    this.stateSnapshot.profession = next.profession;
    this.stateSnapshot.difficulty = next.difficulty;
    this.stateSnapshot.taskIndex = next.taskIndex;
    this.stateSnapshot.totalTasks = next.totalTasks;
    this.stateSnapshot.metrics = next.metrics;
    this.stateSnapshot.completedProfessions = next.completedProfessions;
    this.stateSnapshot.simplifiedMode = next.simplifiedMode;
    this.stateSnapshot.siteStatus = next.siteStatus;
  }

  private registerWindowHandle(): void {
    window.game = {
      state: this.stateSnapshot,
      sim: (seconds: number) => {
        const steps = Math.max(1, Math.round(seconds * 60));
        for (let i = 0; i < steps; i++) {
          this.world.step(1 / 60);
        }
        this.world.render();
      },
      pause: () => {
        this.paused = true;
      },
      resume: () => {
        this.paused = false;
      },
      selectProfession: (id: ProfessionId) => {
        this.startProfession(id);
      },
      setDifficulty: (d: DifficultyId) => {
        this.setDifficulty(d);
      },
      openSelect: () => {
        this.showSelectScreen();
      },
      completeCurrentTask: () => {
        this.currentTask?.forceComplete();
      },
    };
  }

  private loop(time: number): void {
    requestAnimationFrame((t) => this.loop(t));
    this.timer.update(time);
    const dt = this.timer.getDelta();
    if (!this.paused) {
      this.world.step(dt);
    }
    this.world.render();
  }
}

document.fonts.ready.then(() => {
  new AvtodorGame();
});
