import type { DifficultyId } from '../types';

export interface DifficultyConfig {
  id: DifficultyId;
  label: string;
  badge: string;
  description: string;
  noHintBonus: number;
  mistakePointPenalty: number;
  mistakeMetricScale: number;
  budgetMultiplier: number;
  tightTolerance: boolean;
}

export const DIFFICULTIES: DifficultyConfig[] = [
  {
    id: 'beginner',
    label: 'Начинающий',
    badge: 'Лёгкий старт',
    description: 'Базовые учебные сценарии, меньше этапов, расширенные допуски и бесплатная подсказка. Бонус: +15 очков.',
    noHintBonus: 15,
    mistakePointPenalty: 5,
    mistakeMetricScale: 0.6,
    budgetMultiplier: 1.08,
    tightTolerance: false,
  },
  {
    id: 'specialist',
    label: 'Специалист',
    badge: 'По умолчанию',
    description: 'Стандартные инженерные задачи с рабочими нормами ГОСТ и полным циклом работ. Бонус без подсказки: +25 очков.',
    noHintBonus: 25,
    mistakePointPenalty: 10,
    mistakeMetricScale: 1.0,
    budgetMultiplier: 1.0,
    tightTolerance: false,
  },
  {
    id: 'expert',
    label: 'Эксперт',
    badge: 'Профи',
    description: 'Усложнённые сценарии, новые объекты, скрытые дефекты, жёсткий бюджет и нормы I категории. Бонус: +40 очков.',
    noHintBonus: 40,
    mistakePointPenalty: 15,
    mistakeMetricScale: 1.3,
    budgetMultiplier: 0.93,
    tightTolerance: true,
  },
];

export function getDifficultyConfig(id: DifficultyId): DifficultyConfig {
  return DIFFICULTIES.find((d) => d.id === id) ?? DIFFICULTIES[1];
}
