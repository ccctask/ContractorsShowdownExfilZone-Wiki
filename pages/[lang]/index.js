import { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import LanguageSwitch from '@/components/LanguageSwitch';
import QuestCanvas from '@/components/QuestCanvas';
import { getQuestData } from '@/lib/quest-data';
import { getText, resolveLang } from '@/lib/i18n';
import { loadProgress, sanitizeLinearProgress, saveProgress, toggleLinearTask } from '@/lib/progress';

function countDone(tasks, progress) {
  return (tasks || []).reduce((sum, task) => sum + (progress?.[task.id] ? 1 : 0), 0);
}

export default function HomePage({ lang, data }) {
  const t = getText(lang);
  const traders = useMemo(() => data?.traders || [], [data]);

  const [progress, setProgress] = useState({});
  const [search, setSearch] = useState('');
  const [searchRequest, setSearchRequest] = useState({ token: 0, query: '' });

  const traderMap = useMemo(() => new Map(traders.map((trader) => [trader.id, trader])), [traders]);

  useEffect(() => {
    const stored = loadProgress();
    const sanitized = sanitizeLinearProgress(stored, traders);
    setProgress(sanitized);
    saveProgress(sanitized);
  }, [traders]);

  const toggleTask = (traderId, taskId) => {
    const trader = traderMap.get(traderId);
    if (!trader) return;

    setProgress((prev) => {
      const next = toggleLinearTask(prev, trader, taskId);
      saveProgress(next);
      return next;
    });
  };

  const summary = useMemo(() => {
    const total = traders.reduce((sum, trader) => sum + (trader.tasks?.length || 0), 0);
    const done = traders.reduce((sum, trader) => sum + countDone(trader.tasks, progress), 0);

    return {
      total,
      done,
      perTrader: traders.map((trader) => ({
        id: trader.id,
        name: trader.name?.[lang] || trader.name?.en,
        total: trader.tasks?.length || 0,
        done: countDone(trader.tasks, progress),
      })),
    };
  }, [traders, lang, progress]);

  const completionRate = summary.total > 0 ? Math.round((summary.done / summary.total) * 100) : 0;
  const pendingCount = Math.max(0, summary.total - summary.done);

  const runSearch = () => {
    setSearchRequest((prev) => ({
      token: prev.token + 1,
      query: search,
    }));
  };

  const clearSearch = () => {
    setSearch('');
    setSearchRequest((prev) => ({
      token: prev.token + 1,
      query: '',
    }));
  };

  return (
    <>
      <Head>
        <title>{t.siteTitle}</title>
        <meta name="description" content={t.siteSubtitle} />
      </Head>

      <main className="mx-auto flex w-[min(1880px,98vw)] flex-col gap-2.5 py-2 pb-4">
        <header className="border border-slate-300 bg-transparent p-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-[280px] flex-1">
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500">{t.dashboard}</p>
              <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900 md:text-[2rem]">{t.siteTitle}</h1>
              <p className="mt-1 text-xs text-slate-600">{t.siteSubtitle}</p>
            </div>
            <LanguageSwitch lang={lang} pathWithoutLang="/" />
          </div>

          <section className="mt-3 grid grid-cols-2 gap-px bg-slate-300 lg:grid-cols-4">
            <article className="bg-[var(--page-bg)] px-3 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-500">{t.completed}</p>
              <p className="mt-1 text-2xl font-semibold leading-none text-slate-900">{summary.done}</p>
            </article>
            <article className="bg-[var(--page-bg)] px-3 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-500">{t.pendingCount}</p>
              <p className="mt-1 text-2xl font-semibold leading-none text-slate-900">{pendingCount}</p>
            </article>
            <article className="bg-[var(--page-bg)] px-3 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-500">{t.traderCount}</p>
              <p className="mt-1 text-2xl font-semibold leading-none text-slate-900">{summary.perTrader.length}</p>
            </article>
            <article className="bg-[var(--page-bg)] px-3 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-500">{t.completionRateLabel}</p>
              <p className="mt-1 text-2xl font-semibold leading-none text-slate-900">{completionRate}%</p>
            </article>
          </section>
        </header>

        <section className="grid grid-cols-1 gap-2.5 xl:grid-cols-12">
          <article className="border border-slate-300 p-3 xl:col-span-8">
            <div className="flex flex-wrap items-center gap-2">
              <input
                id="taskSearch"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') runSearch();
                }}
                placeholder={t.searchPlaceholder}
                className="h-9 w-full min-w-[220px] flex-1 border border-slate-400 bg-transparent px-3 text-sm text-slate-800 outline-none ring-slate-300 transition placeholder:text-slate-400 focus:ring-1"
              />
              <button
                type="button"
                onClick={runSearch}
                className="h-9 border border-slate-400 bg-transparent px-3 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
              >
                {t.searchAction}
              </button>
              <button
                type="button"
                onClick={clearSearch}
                className="h-9 border border-slate-400 bg-transparent px-3 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
              >
                {t.clearSearch}
              </button>
              <span className="border border-slate-400 px-2.5 py-1 text-[11px] font-medium text-slate-700">
                {summary.done}/{summary.total} {t.completed}
              </span>
            </div>

            <div className="mt-2.5 h-1.5 overflow-hidden bg-slate-300">
              <div
                className="h-full bg-slate-700 transition-all duration-300"
                style={{ width: `${completionRate}%` }}
              />
            </div>

            <ul className="mt-2.5 flex list-none flex-wrap gap-1.5 pl-0">
              {summary.perTrader.map((item) => {
                const traderRate = item.total > 0 ? Math.round((item.done / item.total) * 100) : 0;
                return (
                  <li key={item.id} className="min-w-[150px] border border-slate-300 px-2.5 py-1.5 text-[11px] text-slate-600">
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate font-medium text-slate-700">{item.name}</span>
                      <span>{traderRate}%</span>
                    </div>
                  </li>
                );
              })}
            </ul>

            <p className="mt-2 text-[11px] text-slate-500">{t.linearRule}</p>
          </article>

          <article className="border border-slate-300 p-3 xl:col-span-4">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">{t.dataSourceLabel}</h3>
            <ul className="mt-2 max-h-28 list-none space-y-1.5 overflow-auto pl-0 text-[11px] leading-5 text-slate-600">
              <li className="truncate">
                {t.referenceLabel}:{' '}
                <a className="text-sky-600 hover:text-sky-700" href={data.source.reference} target="_blank" rel="noreferrer">
                  {data.source.reference}
                </a>
              </li>
              {data.source.traders.map((src) => (
                <li key={src.id} className="truncate">
                  {src.page}:{' '}
                  <a className="text-sky-600 hover:text-sky-700" href={src.sourceUrl} target="_blank" rel="noreferrer">
                    {src.sourceUrl}
                  </a>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[11px] text-slate-500">{t.canvasHint}</p>
          </article>
        </section>

        <section className="overflow-hidden border border-slate-300 bg-transparent p-2">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 px-1.5 pb-2">
            <h2 className="text-sm font-semibold uppercase tracking-[0.08em] text-slate-600">{t.questBoard}</h2>
            <span className="border border-slate-400 px-2.5 py-1 text-[11px] font-medium text-slate-700">
              {summary.done}/{summary.total} {t.completed}
            </span>
          </div>
          <QuestCanvas
            lang={lang}
            traders={traders}
            progress={progress}
            onToggleTask={toggleTask}
            searchRequest={searchRequest}
            t={t}
          />
        </section>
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
        destination: `/${lang}`,
        permanent: false,
      },
    };
  }

  return {
    props: {
      lang,
      data: getQuestData(),
    },
  };
}
