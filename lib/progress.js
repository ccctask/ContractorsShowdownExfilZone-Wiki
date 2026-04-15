export const QUEST_PROGRESS_KEY = 'csez_quest_progress_v1';

export function loadProgress() {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(QUEST_PROGRESS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed;
  } catch {
    return {};
  }
}

export function saveProgress(progress) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(QUEST_PROGRESS_KEY, JSON.stringify(progress));
}

export function isTaskDone(progress, taskId) {
  return Boolean(progress?.[taskId]);
}

function orderedTasks(trader) {
  return [...(trader?.tasks || [])].sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
}

export function sanitizeLinearProgress(progress, traders) {
  const next = {};
  const current = progress || {};

  for (const trader of traders || []) {
    const tasks = orderedTasks(trader);
    let lastCompletedIndex = -1;

    for (let i = 0; i < tasks.length; i += 1) {
      if (current[tasks[i].id]) {
        lastCompletedIndex = i;
      }
    }

    for (let i = 0; i <= lastCompletedIndex; i += 1) {
      next[tasks[i].id] = true;
    }
  }

  return next;
}

export function toggleLinearTask(progress, trader, taskId) {
  const current = { ...(progress || {}) };
  const tasks = orderedTasks(trader);
  const index = tasks.findIndex((task) => task.id === taskId);
  if (index < 0) return current;

  if (current[taskId]) {
    for (let i = 0; i < index; i += 1) {
      current[tasks[i].id] = true;
    }
    for (let i = index; i < tasks.length; i += 1) {
      delete current[tasks[i].id];
    }
    return current;
  }

  for (let i = 0; i <= index; i += 1) {
    current[tasks[i].id] = true;
  }

  return current;
}
