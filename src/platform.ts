import type { DifficultyId, ProfessionId, SaveData } from './types';

const SAVE_KEY = 'avtodor_career_save_v1';

const memoryFallback = new Map<string, string>();

function readLocalSafe(key: string): unknown | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    const mem = memoryFallback.get(key);
    return mem ? JSON.parse(mem) : null;
  }
}

function writeLocalSafe(key: string, value: unknown): void {
  const str = JSON.stringify(value);
  try {
    window.localStorage.setItem(key, str);
  } catch {
    memoryFallback.set(key, str);
  }
}

export function createDefaultSave(): SaveData {
  return {
    schemaVersion: 2,
    completedProfessions: [],
    bestScores: {},
    totalScore: 0,
    muted: false,
    simplifiedMode: false,
    difficulty: 'specialist',
  };
}

function sanitizeSave(raw: unknown): SaveData {
  if (!raw || typeof raw !== 'object') return createDefaultSave();
  const r = raw as Partial<SaveData>;
  const validProfs: ProfessionId[] = [
    'bridge',
    'road',
    'urban',
    'geodesy',
    'machinery',
    'quality',
    'economy',
    'insurance',
  ];
  const validDiffs: DifficultyId[] = ['beginner', 'specialist', 'expert'];
  const completed = Array.isArray(r.completedProfessions)
    ? r.completedProfessions.filter((p): p is ProfessionId => validProfs.includes(p))
    : [];
  const bestScores: Partial<Record<ProfessionId, number>> = {};
  if (r.bestScores && typeof r.bestScores === 'object') {
    for (const p of validProfs) {
      const v = (r.bestScores as Record<string, unknown>)[p];
      if (typeof v === 'number' && Number.isFinite(v)) {
        bestScores[p] = v;
      }
    }
  }
  const difficulty: DifficultyId =
    r.difficulty && validDiffs.includes(r.difficulty) ? r.difficulty : 'specialist';

  return {
    schemaVersion: 2,
    completedProfessions: Array.from(new Set(completed)),
    bestScores,
    totalScore: typeof r.totalScore === 'number' && Number.isFinite(r.totalScore) ? r.totalScore : 0,
    muted: Boolean(r.muted),
    simplifiedMode: Boolean(r.simplifiedMode),
    difficulty,
  };
}

export async function loadSaveData(): Promise<SaveData> {
  const storage = window.pillowfort?.storage;
  if (storage?.get) {
    try {
      const result = await Promise.race([
        storage.get<unknown>(SAVE_KEY, null),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 600)),
      ]);
      return sanitizeSave(result);
    } catch {
      return createDefaultSave();
    }
  }
  return sanitizeSave(readLocalSafe(SAVE_KEY));
}

export async function persistSaveData(data: SaveData): Promise<void> {
  const storage = window.pillowfort?.storage;
  if (storage?.set) {
    try {
      await storage.set(SAVE_KEY, data);
      return;
    } catch {
      // fallback below
    }
  }
  writeLocalSafe(SAVE_KEY, data);
}

export function registerAutoSave(getSnapshot: () => SaveData): () => void {
  const storage = window.pillowfort?.storage;
  if (storage?.onAutoSave) {
    return storage.onAutoSave(() => ({ [SAVE_KEY]: getSnapshot() }), { intervalMs: 12000 });
  }
  return () => {};
}
