import Link from 'next/link';

export default function LanguageSwitch({ lang, pathWithoutLang = '' }) {
  const base = pathWithoutLang.startsWith('/') ? pathWithoutLang : `/${pathWithoutLang}`;

  return (
    <div className="inline-flex overflow-hidden border border-slate-300 bg-transparent">
      <Link
        href={`/zh${base}`}
        className={`px-3 py-1.5 text-sm font-medium transition ${
          lang === 'zh' ? 'bg-slate-800 text-white' : 'text-slate-700 hover:bg-slate-100'
        }`}
      >
        中文
      </Link>
      <Link
        href={`/en${base}`}
        className={`border-l border-slate-300 px-3 py-1.5 text-sm font-medium transition ${
          lang === 'en' ? 'bg-slate-800 text-white' : 'text-slate-700 hover:bg-slate-100'
        }`}
      >
        EN
      </Link>
    </div>
  );
}
