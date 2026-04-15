import rawData from '@/data/traders.json';
import taskZhMap from '@/data/task-zh.json';

function withTaskI18n(task) {
  const zh = taskZhMap?.[task.id] || {};
  const enTitle = task.title || '';
  const enRequirements = task.requirements || [];
  const enRewards = task.rewards || [];
  const enPrerequisitesText = task.prerequisitesText || [];

  return {
    ...task,
    titleI18n: {
      en: enTitle,
      zh: zh.title || enTitle,
    },
    requirementsI18n: {
      en: enRequirements,
      zh: Array.isArray(zh.requirements) ? zh.requirements : enRequirements,
    },
    rewardsI18n: {
      en: enRewards,
      zh: Array.isArray(zh.rewards) ? zh.rewards : enRewards,
    },
    prerequisitesTextI18n: {
      en: enPrerequisitesText,
      zh: Array.isArray(zh.prerequisitesText) ? zh.prerequisitesText : enPrerequisitesText,
    },
    statusI18n: {
      en: {
        eventNote: task.status?.eventNote || null,
      },
      zh: {
        eventNote: zh.eventNote || task.status?.eventNote || null,
      },
    },
  };
}

function withTraderI18n(trader) {
  return {
    ...trader,
    tasks: (trader.tasks || []).map(withTaskI18n),
  };
}

const enrichedData = {
  ...rawData,
  traders: (rawData.traders || []).map(withTraderI18n),
};

export function getQuestData() {
  return enrichedData;
}

export function getTraders() {
  return enrichedData.traders || [];
}

export function getTaskById(taskId) {
  for (const trader of getTraders()) {
    const task = (trader.tasks || []).find((item) => item.id === taskId);
    if (task) {
      return { trader, task };
    }
  }
  return null;
}

export function getAllTaskIds() {
  return getTraders().flatMap((trader) => (trader.tasks || []).map((task) => task.id));
}

export function getTraderTaskMap() {
  const map = new Map();
  for (const trader of getTraders()) {
    for (const task of trader.tasks || []) {
      map.set(task.id, { trader, task });
    }
  }
  return map;
}
