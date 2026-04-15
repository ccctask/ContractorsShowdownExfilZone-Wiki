import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { pinyin } from 'pinyin-pro';

const ROOT_WIDTH = 292;
const ROOT_HEIGHT = 196;
const TASK_WIDTH = 284;
const TASK_HEIGHT = 178;
const ROOT_TO_TASK_GAP = 96;
const TASK_GAP = 54;
const COLUMN_GAP = 420;
const PAD_X = 160;
const PAD_Y = 110;

const MIN_SCALE = 0.35;
const MAX_SCALE = 1.8;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function cn(...parts) {
  return parts.filter(Boolean).join(' ');
}

function buildLayout(traders) {
  const tasksByTrader = new Map();
  const positions = new Map();
  const roots = [];
  const edges = [];

  let maxBottom = 0;

  traders.forEach((trader, traderIndex) => {
    const x = PAD_X + traderIndex * COLUMN_GAP;
    const rootY = PAD_Y;

    const sortedTasks = [...(trader.tasks || [])].sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
    tasksByTrader.set(trader.id, sortedTasks);

    roots.push({
      traderId: trader.id,
      x,
      y: rootY,
      width: ROOT_WIDTH,
      height: ROOT_HEIGHT,
    });

    sortedTasks.forEach((task, taskIndex) => {
      const y = rootY + ROOT_HEIGHT + ROOT_TO_TASK_GAP + taskIndex * (TASK_HEIGHT + TASK_GAP);

      positions.set(task.id, {
        x,
        y,
        width: TASK_WIDTH,
        height: TASK_HEIGHT,
        traderId: trader.id,
      });

      if (taskIndex === 0) {
        edges.push({
          key: `${trader.id}-root-${task.id}`,
          fromX: x + ROOT_WIDTH / 2,
          fromY: rootY + ROOT_HEIGHT,
          toX: x + TASK_WIDTH / 2,
          toY: y,
        });
      } else {
        const prev = sortedTasks[taskIndex - 1];
        const prevPos = positions.get(prev.id);
        if (prevPos) {
          edges.push({
            key: `${prev.id}-${task.id}`,
            fromX: prevPos.x + TASK_WIDTH / 2,
            fromY: prevPos.y + TASK_HEIGHT,
            toX: x + TASK_WIDTH / 2,
            toY: y,
          });
        }
      }

      maxBottom = Math.max(maxBottom, y + TASK_HEIGHT);
    });

    maxBottom = Math.max(maxBottom, rootY + ROOT_HEIGHT);
  });

  const width = PAD_X * 2 + Math.max(0, traders.length - 1) * COLUMN_GAP + TASK_WIDTH;
  const height = maxBottom + PAD_Y;

  return {
    tasksByTrader,
    positions,
    roots,
    edges,
    width,
    height,
  };
}

function edgePath(edge) {
  const middle = (edge.fromY + edge.toY) / 2;
  return `M ${edge.fromX} ${edge.fromY} C ${edge.fromX} ${middle}, ${edge.toX} ${middle}, ${edge.toX} ${edge.toY}`;
}

function toPreview(lines) {
  if (!lines || lines.length === 0) return '-';
  const text = lines.slice(0, 2).join(' / ');
  return text.length > 100 ? `${text.slice(0, 100)}...` : text;
}

function getTaskTitle(task, lang) {
  return task?.titleI18n?.[lang] || task?.title || '';
}

function getTaskLines(task, key, lang) {
  const i18nKey = `${key}I18n`;
  if (Array.isArray(task?.[i18nKey]?.[lang])) {
    return task[i18nKey][lang];
  }
  return task?.[key] || [];
}

function normalizeForSearch(text = '') {
  return String(text)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '');
}

function toPinyinSearchText(text = '') {
  if (!/[\u4e00-\u9fff]/.test(text)) return '';
  const full = pinyin(text, { toneType: 'none', type: 'array' }).join('');
  const initials = pinyin(text, { toneType: 'none', pattern: 'first', type: 'array' }).join('');
  return `${full} ${initials}`;
}

function buildTaskSearchText(task) {
  const zhTitle = getTaskTitle(task, 'zh');
  const enTitle = getTaskTitle(task, 'en');
  const zhRequirements = getTaskLines(task, 'requirements', 'zh').join(' ');
  const enRequirements = getTaskLines(task, 'requirements', 'en').join(' ');

  const base = `${zhTitle} ${enTitle} ${zhRequirements} ${enRequirements}`;
  const pinyinText = `${toPinyinSearchText(zhTitle)} ${toPinyinSearchText(zhRequirements)}`;

  return `${normalizeForSearch(base)} ${normalizeForSearch(pinyinText)}`;
}

export default function QuestCanvas({ lang, traders, progress, onToggleTask, searchRequest, t }) {
  const layout = useMemo(() => buildLayout(traders || []), [traders]);
  const traderById = useMemo(() => new Map((traders || []).map((item) => [item.id, item])), [traders]);
  const searchIndex = useMemo(() => {
    const index = new Map();
    for (const trader of traders || []) {
      for (const task of trader.tasks || []) {
        index.set(task.id, buildTaskSearchText(task));
      }
    }
    return index;
  }, [traders]);

  const viewportRef = useRef(null);
  const dragRef = useRef({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
  });

  const [camera, setCamera] = useState({ x: 24, y: 18, scale: 0.72 });
  const [clickGuard, setClickGuard] = useState(false);
  const [matchedTaskIds, setMatchedTaskIds] = useState([]);
  const cameraRef = useRef(camera);

  useEffect(() => {
    cameraRef.current = camera;
  }, [camera]);

  const startDrag = (event) => {
    if (event.button !== 0) return;
    if (event.target.closest('a, button, input, [data-no-drag="1"]')) return;

    dragRef.current = {
      active: true,
      moved: false,
      startX: event.clientX,
      startY: event.clientY,
      originX: cameraRef.current.x,
      originY: cameraRef.current.y,
    };

    const handleMove = (moveEvent) => {
      const drag = dragRef.current;
      if (!drag.active) return;

      const dx = moveEvent.clientX - drag.startX;
      const dy = moveEvent.clientY - drag.startY;

      if (!drag.moved && Math.hypot(dx, dy) > 4) {
        drag.moved = true;
      }

      setCamera((prev) => ({ ...prev, x: drag.originX + dx, y: drag.originY + dy }));
    };

    const handleUp = () => {
      const drag = dragRef.current;
      if (drag.active && drag.moved) {
        setClickGuard(true);
        setTimeout(() => setClickGuard(false), 0);
      }
      dragRef.current.active = false;

      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
    };

    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
  };

  const zoomByWheel = useCallback((event) => {
    event.preventDefault();
    event.stopPropagation();

    const viewport = viewportRef.current;
    if (!viewport) return;

    const rect = viewport.getBoundingClientRect();
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;

    const current = cameraRef.current;
    const factor = event.deltaY > 0 ? 0.9 : 1.1;
    const nextScale = clamp(current.scale * factor, MIN_SCALE, MAX_SCALE);

    const worldX = (px - current.x) / current.scale;
    const worldY = (py - current.y) / current.scale;

    const nextX = px - worldX * nextScale;
    const nextY = py - worldY * nextScale;

    setCamera({ x: nextX, y: nextY, scale: nextScale });
  }, []);

  const zoomWithButton = (factor) => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const rect = viewport.getBoundingClientRect();
    const px = rect.width / 2;
    const py = rect.height / 2;

    const current = cameraRef.current;
    const nextScale = clamp(current.scale * factor, MIN_SCALE, MAX_SCALE);
    const worldX = (px - current.x) / current.scale;
    const worldY = (py - current.y) / current.scale;

    setCamera({
      x: px - worldX * nextScale,
      y: py - worldY * nextScale,
      scale: nextScale,
    });
  };

  const resetCamera = () => setCamera({ x: 24, y: 18, scale: 0.72 });

  const handleViewportClickCapture = (event) => {
    if (!clickGuard) return;
    event.preventDefault();
    event.stopPropagation();
  };

  const focusTasksInViewport = useCallback(
    (taskIds) => {
      const viewport = viewportRef.current;
      if (!viewport || taskIds.length === 0) return;

      const boxes = taskIds.map((id) => layout.positions.get(id)).filter(Boolean);
      if (boxes.length === 0) return;

      const minX = Math.min(...boxes.map((box) => box.x));
      const minY = Math.min(...boxes.map((box) => box.y));
      const maxX = Math.max(...boxes.map((box) => box.x + box.width));
      const maxY = Math.max(...boxes.map((box) => box.y + box.height));

      const boundsWidth = Math.max(1, maxX - minX);
      const boundsHeight = Math.max(1, maxY - minY);

      const padding = boxes.length > 1 ? 96 : 140;
      const availableWidth = Math.max(1, viewport.clientWidth - padding * 2);
      const availableHeight = Math.max(1, viewport.clientHeight - padding * 2);
      const fitScale = Math.min(availableWidth / boundsWidth, availableHeight / boundsHeight);

      const scaleCap = boxes.length > 1 ? 0.95 : 0.82;
      const scale = clamp(Math.min(fitScale, scaleCap), MIN_SCALE, MAX_SCALE);
      const nextX = (viewport.clientWidth - boundsWidth * scale) / 2 - minX * scale;
      const nextY = (viewport.clientHeight - boundsHeight * scale) / 2 - minY * scale;

      setCamera({ x: nextX, y: nextY, scale });
    },
    [layout.positions],
  );

  useEffect(() => {
    const token = searchRequest?.token;
    if (token === undefined || token === null) return;

    const query = String(searchRequest?.query || '').trim();
    const normalizedQuery = normalizeForSearch(query);

    if (!normalizedQuery) {
      setMatchedTaskIds([]);
      return;
    }

    const matched = [];
    for (const trader of traders || []) {
      for (const task of trader.tasks || []) {
        const searchText = searchIndex.get(task.id) || '';
        if (searchText.includes(normalizedQuery)) {
          matched.push(task.id);
        }
      }
    }

    setMatchedTaskIds(matched);
    if (matched.length > 0) {
      const focusIds = matched.length > 1 ? matched.slice(0, 2) : matched;
      focusTasksInViewport(focusIds);
    }
  }, [searchRequest, traders, searchIndex, focusTasksInViewport]);

  const matchedTaskIdSet = useMemo(() => new Set(matchedTaskIds), [matchedTaskIds]);

  return (
    <div className="relative overflow-hidden border border-slate-300 bg-transparent">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,rgba(148,163,184,0.3)_1px,transparent_0)] [background-size:18px_18px]" />

      <div className="absolute left-3 top-3 z-20 border border-slate-300 bg-[var(--page-bg)] px-3 py-2 text-[11px] text-slate-600" data-no-drag="1">
        <p className="font-semibold text-slate-700">{t.questBoard}</p>
        <p>{t.canvasHint}</p>
      </div>

      <div className="absolute right-3 top-3 z-20 flex gap-2" data-no-drag="1">
        <button
          type="button"
          onClick={() => zoomWithButton(1.12)}
          className="h-9 min-w-9 border border-slate-400 bg-transparent px-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
        >
          +
        </button>
        <button
          type="button"
          onClick={() => zoomWithButton(0.88)}
          className="h-9 min-w-9 border border-slate-400 bg-transparent px-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
        >
          -
        </button>
        <button
          type="button"
          onClick={resetCamera}
          className="h-9 border border-slate-400 bg-transparent px-3 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
        >
          {t.resetView}
        </button>
      </div>

      <div
        ref={viewportRef}
        className="relative h-[78vh] min-h-[700px] w-full cursor-grab select-none overflow-hidden overscroll-none touch-none active:cursor-grabbing"
        onMouseDown={startDrag}
        onWheel={zoomByWheel}
        onClickCapture={handleViewportClickCapture}
      >
        <div
          className="absolute left-0 top-0 origin-top-left"
          style={{
            width: layout.width,
            height: layout.height,
            transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.scale})`,
          }}
        >
          <svg className="pointer-events-none absolute inset-0" width={layout.width} height={layout.height}>
            {layout.edges.map((edge) => (
              <path key={edge.key} d={edgePath(edge)} className="fill-none stroke-[2.2] stroke-slate-400/90" />
            ))}
          </svg>

          {layout.roots.map((root) => {
            const trader = traderById.get(root.traderId);
            if (!trader) return null;

            const orderedTasks = layout.tasksByTrader.get(trader.id) || [];
            const doneCount = orderedTasks.reduce((sum, task) => sum + (progress?.[task.id] ? 1 : 0), 0);
            const totalCount = orderedTasks.length;
            const progressPercent = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

            return (
              <section
                key={root.traderId}
                className="absolute rounded-3xl border border-slate-200/90 bg-white/95 p-4 shadow-[0_20px_34px_-22px_rgba(15,23,42,0.48)] backdrop-blur"
                style={{ left: root.x, top: root.y, width: root.width, height: root.height }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-500">{t.merchantCardTitle}</p>
                    <h3 className="mt-1 text-xl font-bold text-slate-900">{trader.name?.[lang] || trader.name?.en}</h3>
                    <p className="text-xs text-slate-500">{trader.npcName}</p>
                  </div>
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-600">
                    {doneCount}/{totalCount}
                  </span>
                </div>

                <div className="mt-2.5 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-600">
                    <span>{t.merchantProgress}</span>
                    <span>{progressPercent}%</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-green-400 transition-all duration-200"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div className="flex min-h-[56px] items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/90 text-[11px] text-slate-500">
                    {trader.logoUrl ? (
                      <Image src={trader.logoUrl} alt={`${trader.name?.en} logo`} width={120} height={56} className="object-contain" />
                    ) : (
                      <span>LOGO</span>
                    )}
                  </div>
                  <div className="flex min-h-[56px] items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/90 text-[11px] text-slate-500">
                    {trader.portraitUrl ? (
                      <Image
                        src={trader.portraitUrl}
                        alt={`${trader.name?.en} portrait`}
                        width={120}
                        height={56}
                        className="object-contain"
                      />
                    ) : (
                      <span>PORTRAIT</span>
                    )}
                  </div>
                </div>
              </section>
            );
          })}

          {(traders || []).flatMap((trader) => {
            const orderedTasks = layout.tasksByTrader.get(trader.id) || [];

            return orderedTasks.map((task) => {
              const pos = layout.positions.get(task.id);
              if (!pos) return null;

              const done = Boolean(progress?.[task.id]);
              const hit = matchedTaskIdSet.has(task.id);
              const taskTitle = getTaskTitle(task, lang);
              const taskRequirements = getTaskLines(task, 'requirements', lang);

              return (
                <article
                  key={task.id}
                  className={cn(
                    'absolute flex min-h-[178px] flex-col gap-2.5 rounded-2xl border p-3.5 backdrop-blur transition',
                    done
                      ? 'border-emerald-300 bg-gradient-to-br from-emerald-50/95 to-green-50/90 shadow-[0_14px_30px_-16px_rgba(16,185,129,0.5)]'
                      : 'border-slate-200/90 bg-white/95 shadow-[0_16px_30px_-16px_rgba(15,23,42,0.38)]',
                    hit && 'ring-2 ring-amber-300/80 shadow-[0_0_0_2px_rgba(252,211,77,0.45)]',
                  )}
                  style={{ left: pos.x, top: pos.y, width: pos.width }}
                >
                  <header className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-500">#{task.order || 0}</p>
                      <h4 className="overflow-hidden text-sm font-semibold leading-5 text-slate-900 [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2]">
                        {taskTitle}
                      </h4>
                    </div>
                    {task.status?.unavailable && (
                      <span className="rounded-full border border-orange-200 bg-orange-50 px-2 py-0.5 text-[10px] font-medium text-orange-700">
                        {t.unavailable}
                      </span>
                    )}
                  </header>

                  <p
                    className="min-h-[58px] rounded-xl border border-slate-100 bg-slate-50/90 p-2 text-xs leading-5 text-slate-600 [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:3] overflow-hidden"
                    title={toPreview(taskRequirements)}
                  >
                    {toPreview(taskRequirements)}
                  </p>

                  <div className="mt-auto flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onToggleTask(trader.id, task.id)}
                      className={cn(
                        'h-8 rounded-lg border px-2.5 text-xs font-medium transition',
                        done
                          ? 'border-emerald-300 bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100',
                      )}
                    >
                      {done ? t.toggleUndo : t.toggleDone}
                    </button>
                    <Link href={`/${lang}/task/${task.id}`} className="text-xs font-semibold text-sky-600 hover:text-sky-700">
                      {t.details}
                    </Link>
                  </div>
                </article>
              );
            });
          })}
        </div>
      </div>
    </div>
  );
}
