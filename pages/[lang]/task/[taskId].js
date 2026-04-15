import { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import LanguageSwitch from '@/components/LanguageSwitch';
import { getTaskById } from '@/lib/quest-data';
import { getText, resolveLang } from '@/lib/i18n';
import { loadProgress, sanitizeLinearProgress, saveProgress, toggleLinearTask } from '@/lib/progress';

function normalizePath(path = '') {
  if (!path.startsWith('/')) return `/${path}`;
  return path;
}

function getTaskTitle(task, lang) {
  return task?.titleI18n?.[lang] || task?.title || '';
}

function getTaskLines(task, key, lang) {
  const i18nKey = `${key}I18n`;
  if (Array.isArray(task?.[i18nKey]?.[lang])) return task[i18nKey][lang];
  return task?.[key] || [];
}

function getTaskEventNote(task, lang) {
  return task?.statusI18n?.[lang]?.eventNote || task?.status?.eventNote || null;
}

export default function TaskDetailPage({ lang, trader, task, prerequisiteTasks }) {
  const t = getText(lang);
  const [progress, setProgress] = useState({});

  const done = Boolean(progress?.[task.id]);
  const taskTitle = getTaskTitle(task, lang);
  const taskRequirements = getTaskLines(task, 'requirements', lang);
  const taskRewards = getTaskLines(task, 'rewards', lang);
  const taskEventNote = getTaskEventNote(task, lang);

  useEffect(() => {
    const stored = loadProgress();
    const sanitized = sanitizeLinearProgress(stored, [trader]);
    setProgress(sanitized);
    saveProgress(sanitized);
  }, [trader]);

  const toggleTask = () => {
    setProgress((prev) => {
      const next = toggleLinearTask(prev, trader, task.id);
      saveProgress(next);
      return next;
    });
  };

  const prerequisiteNames = useMemo(() => {
    if (prerequisiteTasks.length > 0) return prerequisiteTasks.map((item) => getTaskTitle(item, lang));
    const localizedText = getTaskLines(task, 'prerequisitesText', lang);
    if (localizedText.length > 0) return localizedText;
    return [];
  }, [prerequisiteTasks, task, lang]);

  const currentPathWithoutLang = normalizePath(`/task/${task.id}`);

  return (
    <>
      <Head>
        <title>
          {taskTitle} | {t.taskDetail}
        </title>
      </Head>

      <main className="mx-auto flex w-[min(1180px,96vw)] flex-col gap-4 py-5">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Link
              href={`/${lang}`}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
            >
              {t.backToTree}
            </Link>
            <LanguageSwitch lang={lang} pathWithoutLang={currentPathWithoutLang} />
          </div>

          <button
            type="button"
            onClick={toggleTask}
            className={`rounded-xl border px-4 py-2 text-xs font-semibold transition ${
              done
                ? 'border-emerald-300 bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {done ? t.toggleUndo : t.toggleDone}
          </button>
        </header>

        <article className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white/95 shadow-[0_30px_70px_-38px_rgba(15,23,42,0.45)] backdrop-blur">
          <div className="border-b border-slate-200/80 bg-gradient-to-r from-sky-50 to-blue-50 px-5 py-5">
            <p className="text-xs font-medium uppercase tracking-[0.08em] text-slate-500">{trader.name?.[lang] || trader.name?.en}</p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900 md:text-3xl">{taskTitle}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {task.status?.unavailable && (
                <span className="rounded-full border border-orange-200 bg-orange-50 px-2.5 py-1 text-[11px] font-medium text-orange-700">
                  {t.unavailable}
                </span>
              )}
              {taskEventNote && (
                <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-600">
                  {t.eventNote}: {taskEventNote}
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-2">
            <section className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4">
              <h3 className="text-sm font-semibold text-slate-700">{t.requirements}</h3>
              {taskRequirements.length ? (
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-slate-600">
                  {taskRequirements.map((line, idx) => (
                    <li key={`req-${idx}`}>{line}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-slate-500">-</p>
              )}
            </section>

            <section className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4">
              <h3 className="text-sm font-semibold text-slate-700">{t.rewards}</h3>
              {taskRewards.length ? (
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-slate-600">
                  {taskRewards.map((line, idx) => (
                    <li key={`reward-${idx}`}>{line}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-slate-500">-</p>
              )}
            </section>

            <section className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4 md:col-span-2">
              <h3 className="text-sm font-semibold text-slate-700">{t.prerequisites}</h3>
              {prerequisiteNames.length ? (
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-slate-600">
                  {prerequisiteNames.map((line, idx) => (
                    <li key={`pre-${idx}`}>{line}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-slate-500">{t.noPrerequisites}</p>
              )}
            </section>

            <section className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4 md:col-span-2">
              <h3 className="text-sm font-semibold text-slate-700">{t.dataSourceLabel}</h3>
              <ul className="mt-2 space-y-2 text-sm text-slate-600">
                <li className="truncate">
                  {t.sourcePage}:{' '}
                  <a className="text-sky-600 hover:text-sky-700" href={trader.sourceUrl} target="_blank" rel="noreferrer">
                    {trader.sourceUrl}
                  </a>
                </li>
                {task.externalWikiUrl && (
                  <li className="truncate">
                    {t.openWiki}:{' '}
                    <a className="text-sky-600 hover:text-sky-700" href={task.externalWikiUrl} target="_blank" rel="noreferrer">
                      {task.externalWikiUrl}
                    </a>
                  </li>
                )}
              </ul>
            </section>
          </div>
        </article>
      </main>
    </>
  );
}

export async function getServerSideProps({ params }) {
  const rawLang = params?.lang;
  const lang = resolveLang(rawLang);

  if (rawLang !== lang) {
    return {
      redirect: {
        destination: `/${lang}/task/${params?.taskId || ''}`,
        permanent: false,
      },
    };
  }

  const taskId = params?.taskId;
  const result = getTaskById(taskId);

  if (!result) {
    return { notFound: true };
  }

  const { trader, task } = result;
  const taskById = new Map((trader.tasks || []).map((item) => [item.id, item]));
  const prerequisiteTasks = (task.dependencies || []).map((id) => taskById.get(id)).filter(Boolean);

  return {
    props: {
      lang,
      trader,
      task,
      prerequisiteTasks,
    },
  };
}
