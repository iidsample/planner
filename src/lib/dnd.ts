import type { DragEvent } from 'react';

const TYPE = 'application/x-planner-task';

export function setDragTask(e: DragEvent, id: string) {
  e.dataTransfer.setData(TYPE, id);
  e.dataTransfer.setData('text/plain', id);
  e.dataTransfer.effectAllowed = 'move';
}

export function hasDragTask(e: DragEvent): boolean {
  const types = Array.from(e.dataTransfer.types);
  return types.includes(TYPE) || types.includes('text/plain');
}

/** The dragged task id. Callers ignore ids that aren't tasks (updateTask does nothing for unknown ids). */
export function getDragTask(e: DragEvent): string | null {
  return e.dataTransfer.getData(TYPE) || e.dataTransfer.getData('text/plain') || null;
}
