import type { ProfessionId } from '../types';
import type { TaskContext, TaskController } from './common';
import { BRIDGE_TASKS } from './bridgeTasks';
import { ROAD_TASKS } from './roadTasks';
import { URBAN_TASKS } from './urbanTasks';
import { GEODESY_TASKS } from './geodesyTasks';
import { MACHINERY_TASKS } from './machineryTasks';
import { QUALITY_TASKS } from './qualityTasks';
import { ECONOMY_TASKS } from './economyTasks';
import { INSURANCE_TASKS } from './insuranceTasks';

export type { TaskContext, TaskController } from './common';

export const TASKS_PER_PROFESSION = 5;

export function createTaskController(
  profession: ProfessionId,
  taskIndex: number,
  ctx: TaskContext
): TaskController {
  const map: Record<ProfessionId, ((c: TaskContext) => TaskController)[]> = {
    bridge: BRIDGE_TASKS,
    road: ROAD_TASKS,
    urban: URBAN_TASKS,
    geodesy: GEODESY_TASKS,
    machinery: MACHINERY_TASKS,
    quality: QUALITY_TASKS,
    economy: ECONOMY_TASKS,
    insurance: INSURANCE_TASKS,
  };
  const list = map[profession];
  const factory = list[taskIndex] ?? list[0];
  return factory(ctx);
}
