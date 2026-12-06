export type ScreenType = 'title' | 'select' | 'playing' | 'gameover';

export type ProfessionId =
  | 'bridge'
  | 'road'
  | 'urban'
  | 'geodesy'
  | 'machinery'
  | 'quality'
  | 'economy'
  | 'insurance';

export type DifficultyId = 'beginner' | 'specialist' | 'expert';

export interface ProjectMetrics {
  budget: number;
  quality: number;
  schedule: number;
  reliability: number;
}

export interface ProfessionInfo {
  id: ProfessionId;
  code: string;
  title: string;
  shortTitle: string;
  description: string;
  focusLabel: string;
  focusMetric: keyof ProjectMetrics;
  image: string;
  ranks: { minScore: number; title: string }[];
  finaleSummary: string;
}

export interface SaveData {
  schemaVersion: number;
  completedProfessions: ProfessionId[];
  bestScores: Partial<Record<ProfessionId, number>>;
  totalScore: number;
  muted: boolean;
  simplifiedMode: boolean;
  difficulty: DifficultyId;
}

export interface SiteLiveStatus {
  stageTitle: string;
  message: string;
  nextHint?: string;
  tone?: 'info' | 'ok' | 'warn';
}

export interface GameStateSnapshot {
  screen: ScreenType;
  score: number;
  lives: number;
  profession: ProfessionId | null;
  difficulty: DifficultyId;
  taskIndex: number;
  totalTasks: number;
  metrics: ProjectMetrics;
  completedProfessions: ProfessionId[];
  simplifiedMode: boolean;
  siteStatus: SiteLiveStatus;
  player: { x: number; y: number; z: number };
}

export interface GameHandle {
  state: GameStateSnapshot;
  sim(seconds: number): void;
  pause(): void;
  resume(): void;
  selectProfession(id: ProfessionId): void;
  setDifficulty(difficulty: DifficultyId): void;
  openSelect(): void;
  completeCurrentTask(): void;
}

declare global {
  interface Window {
    game?: GameHandle;
    pillowfort?: {
      storage?: {
        get<T>(key: string, defaultValue?: T): Promise<T>;
        set(key: string, value: unknown): Promise<void>;
        delete(key: string): Promise<void>;
        onAutoSave?(cb: () => Record<string, unknown>, opts?: { intervalMs?: number }): () => void;
      };
      gamepad?: unknown;
      multiplayer?: unknown;
    };
  }
}
