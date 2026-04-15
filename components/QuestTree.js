import Link from 'next/link';
import Image from 'next/image';
import styles from '@/styles/QuestTree.module.css';

const ROOT_CARD_WIDTH = 280;
const ROOT_CARD_HEIGHT = 190;
const TASK_CARD_WIDTH = 260;
const TASK_CARD_HEIGHT = 194;
const H_GAP = 120;
const V_GAP = 28;
const PAD = 28;

function uniq(ids) {
  return [...new Set(ids)];
}

function buildLayout(trader) {
  const tasks = trader.tasks || [];
  const taskMap = new Map(tasks.map((task) => [task.id, task]));

  const depthCache = new Map();
  const visiting = new Set();

  function getDepth(task) {
    if (depthCache.has(task.id)) return depthCache.get(task.id);
    if (visiting.has(task.id)) return 1;

    visiting.add(task.id);

    const deps = (task.dependencies || []).filter((depId) => taskMap.has(depId));
    const depth = deps.length ? 1 + Math.max(...deps.map((depId) => getDepth(taskMap.get(depId)))) : 1;

    visiting.delete(task.id);
    depthCache.set(task.id, depth);

    return depth;
  }

  tasks.forEach(getDepth);

  const tasksByDepth = new Map();
  for (const task of tasks) {
    const depth = depthCache.get(task.id) || 1;
    if (!tasksByDepth.has(depth)) tasksByDepth.set(depth, []);
    tasksByDepth.get(depth).push(task);
  }

  for (const arr of tasksByDepth.values()) {
    arr.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
  }

  const maxDepth = Math.max(1, ...tasksByDepth.keys());
  const positions = new Map();

  for (let depth = 1; depth <= maxDepth; depth += 1) {
    const column = tasksByDepth.get(depth) || [];
    for (let i = 0; i < column.length; i += 1) {
      const task = column[i];
      const x = PAD + ROOT_CARD_WIDTH + H_GAP + (depth - 1) * (TASK_CARD_WIDTH + H_GAP);
      const y = PAD + i * (TASK_CARD_HEIGHT + V_GAP);
      positions.set(task.id, { x, y });
    }
  }

  const firstColumn = tasksByDepth.get(1) || [];
  let rootY = PAD;
  if (firstColumn.length) {
    const centers = firstColumn
      .map((task) => positions.get(task.id))
      .filter(Boolean)
      .map((pos) => pos.y + TASK_CARD_HEIGHT / 2);

    if (centers.length) {
      const avgCenter = centers.reduce((sum, c) => sum + c, 0) / centers.length;
      rootY = Math.max(PAD, avgCenter - ROOT_CARD_HEIGHT / 2);
    }
  }

  const rootPos = { x: PAD, y: rootY };

  const edges = [];
  for (const task of tasks) {
    const to = positions.get(task.id);
    if (!to) continue;

    const validDeps = uniq((task.dependencies || []).filter((depId) => positions.has(depId)));
    if (!validDeps.length) {
      edges.push({
        key: `root-${task.id}`,
        fromX: rootPos.x + ROOT_CARD_WIDTH,
        fromY: rootPos.y + ROOT_CARD_HEIGHT / 2,
        toX: to.x,
        toY: to.y + TASK_CARD_HEIGHT / 2,
        kind: 'root',
      });
      continue;
    }

    for (const depId of validDeps) {
      const from = positions.get(depId);
      edges.push({
        key: `${depId}-${task.id}`,
        fromX: from.x + TASK_CARD_WIDTH,
        fromY: from.y + TASK_CARD_HEIGHT / 2,
        toX: to.x,
        toY: to.y + TASK_CARD_HEIGHT / 2,
        kind: 'dep',
      });
    }
  }

  const allBottom = [
    rootPos.y + ROOT_CARD_HEIGHT,
    ...Array.from(positions.values()).map((pos) => pos.y + TASK_CARD_HEIGHT),
  ];

  const width =
    PAD + ROOT_CARD_WIDTH + H_GAP + maxDepth * (TASK_CARD_WIDTH + H_GAP) + TASK_CARD_WIDTH + PAD;
  const height = Math.max(260, ...allBottom) + PAD;

  return {
    rootPos,
    positions,
    edges,
    width,
    height,
  };
}

function linePath(edge) {
  const c1x = edge.fromX + 44;
  const c2x = edge.toX - 44;
  return `M ${edge.fromX} ${edge.fromY} C ${c1x} ${edge.fromY}, ${c2x} ${edge.toY}, ${edge.toX} ${edge.toY}`;
}

function renderPreview(lines) {
  if (!lines || lines.length === 0) return '-';
  const preview = lines.slice(0, 2).join(' / ');
  return preview.length > 120 ? `${preview.slice(0, 120)}...` : preview;
}

function matchSearch(task, searchTerm) {
  if (!searchTerm) return false;
  const keyword = searchTerm.trim().toLowerCase();
  if (!keyword) return false;
  return task.title.toLowerCase().includes(keyword);
}

export default function QuestTree({ lang, trader, progress, onToggleTask, t, searchTerm }) {
  const layout = buildLayout(trader);

  return (
    <div className={styles.wrapper}>
      <div className={styles.canvas} style={{ width: layout.width, height: layout.height }}>
        <svg className={styles.lines} width={layout.width} height={layout.height}>
          {layout.edges.map((edge) => (
            <path
              key={edge.key}
              d={linePath(edge)}
              className={edge.kind === 'root' ? styles.rootLine : styles.depLine}
            />
          ))}
        </svg>

        <div
          className={styles.rootCard}
          style={{ left: layout.rootPos.x, top: layout.rootPos.y, width: ROOT_CARD_WIDTH, height: ROOT_CARD_HEIGHT }}
        >
          <div className={styles.rootTop}>{t.merchantCardTitle}</div>
          <div className={styles.rootName}>{trader.name?.[lang] || trader.name?.en}</div>
          <div className={styles.rootNpc}>{trader.npcName || '-'}</div>
          <div className={styles.rootMedia}>
            <div className={styles.mediaSlot}>
              {trader.logoUrl ? (
                <Image src={trader.logoUrl} alt={`${trader.name?.en} logo`} width={132} height={74} />
              ) : (
                <span>LOGO</span>
              )}
            </div>
            <div className={styles.mediaSlot}>
              {trader.portraitUrl ? (
                <Image src={trader.portraitUrl} alt={`${trader.name?.en} portrait`} width={132} height={74} />
              ) : (
                <span>PORTRAIT</span>
              )}
            </div>
          </div>
        </div>

        {(trader.tasks || []).map((task) => {
          const pos = layout.positions.get(task.id);
          if (!pos) return null;

          const done = Boolean(progress?.[task.id]);
          const highlighted = matchSearch(task, searchTerm);

          return (
            <article
              key={task.id}
              className={`${styles.taskCard} ${done ? styles.taskDone : ''} ${highlighted ? styles.taskHit : ''}`}
              style={{ left: pos.x, top: pos.y, width: TASK_CARD_WIDTH, minHeight: TASK_CARD_HEIGHT }}
            >
              <header className={styles.taskHeader}>
                <h4 title={task.title}>{task.title}</h4>
                {task.status?.unavailable && <span className={styles.badge}>{t.unavailable}</span>}
              </header>

              <dl className={styles.taskMeta}>
                <div>
                  <dt>{t.firstRequirement}</dt>
                  <dd title={renderPreview(task.requirements)}>{renderPreview(task.requirements)}</dd>
                </div>
                <div>
                  <dt>{t.firstReward}</dt>
                  <dd title={renderPreview(task.rewards)}>{renderPreview(task.rewards)}</dd>
                </div>
              </dl>

              <div className={styles.taskActions}>
                <button
                  type="button"
                  className={done ? styles.doneButton : styles.pendingButton}
                  onClick={() => onToggleTask(task.id)}
                >
                  {done ? t.toggleUndo : t.toggleDone}
                </button>
                <Link href={`/${lang}/task/${task.id}`} className={styles.detailLink}>
                  {t.details}
                </Link>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
