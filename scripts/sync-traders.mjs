import { writeFile } from 'node:fs/promises';

const API_URL = 'https://csez.miraheze.org/w/api.php';
const BASE_WIKI_URL = 'https://csez.miraheze.org/wiki';

const TRADERS = [
  {
    id: 'regiment',
    page: 'Regiment',
    sourceUrl: 'https://csez.miraheze.org/wiki/Regiment',
    displayName: { en: 'Regiment', zh: 'Regiment' },
  },
  {
    id: 'ntg',
    page: 'NTG',
    sourceUrl: 'https://csez.miraheze.org/wiki/NTG',
    displayName: { en: 'NTG', zh: 'NTG' },
  },
  {
    id: 'trupiks',
    page: "TRUPIK'S",
    sourceUrl: "https://csez.miraheze.org/wiki/TRUPIK%27S",
    displayName: { en: "TRUPIK'S", zh: "TRUPIK'S" },
  },
  {
    id: 'ark',
    page: 'ARK',
    sourceUrl: 'https://csez.miraheze.org/wiki/ARK',
    displayName: { en: 'ARK', zh: 'ARK' },
  },
  {
    id: 'boulder-forge',
    page: 'Boulder_Forge',
    sourceUrl: 'https://csez.miraheze.org/wiki/Boulder_Forge',
    displayName: { en: 'Boulder Forge', zh: 'Boulder Forge' },
  },
];

function encodeTitleForUrl(title) {
  return encodeURIComponent(title.replace(/ /g, '_')).replace(/%3A/g, ':');
}

function normalizeFileName(input) {
  return input
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function slugify(input) {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
}

function uniq(arr) {
  return [...new Set(arr)];
}

function decodeHtmlEntities(text) {
  const map = {
    '&nbsp;': ' ',
    '&amp;': '&',
    '&quot;': '"',
    '&#39;': "'",
    '&lt;': '<',
    '&gt;': '>',
    '&emsp;': ' ',
  };
  return text.replace(/&nbsp;|&amp;|&quot;|&#39;|&lt;|&gt;|&emsp;/g, (s) => map[s] || s);
}

function stripWikiMarkup(raw) {
  if (!raw) return '';
  let text = raw;

  text = text.replace(/<\/?translate>/gi, '');
  text = text.replace(/<languages\s*\/>/gi, '');
  text = text.replace(/<!--[^]*?-->/g, '');
  text = text.replace(/'''''/g, '');
  text = text.replace(/'''/g, '');
  text = text.replace(/''/g, '');

  text = text.replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2');
  text = text.replace(/\[\[([^\]]+)\]\]/g, '$1');

  text = text.replace(/<[^>]+>/g, '');
  text = decodeHtmlEntities(text);

  text = text
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return text;
}

function extractWikiLinks(raw) {
  const links = [];
  if (!raw) return links;

  const pattern = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;
  for (const match of raw.matchAll(pattern)) {
    const target = (match[1] || '').trim();
    const label = (match[2] || match[1] || '').trim();
    if (target) {
      links.push({ target, label });
    }
  }

  return links;
}

function parseTraderTemplate(wikiText) {
  const match = wikiText.match(/\{\{Trader([\s\S]*?)\}\}/i);
  if (!match) return {};

  const lines = match[1].split('\n').map((line) => line.trim());
  const data = {};

  for (const line of lines) {
    if (!line.startsWith('|')) continue;
    const [keyRaw, ...valueParts] = line.slice(1).split('=');
    const key = keyRaw?.trim();
    const value = valueParts.join('=').trim();
    if (key) data[key] = value;
  }

  return data;
}

function parseTableRows(wikiText) {
  const taskHeadingIndex = wikiText.search(/==\s*Tasks\s*==/i);
  const start = wikiText.indexOf('{|', taskHeadingIndex >= 0 ? taskHeadingIndex : 0);
  if (start === -1) return [];

  const end = wikiText.indexOf('|}', start);
  if (end === -1) return [];

  const block = wikiText.slice(start, end + 2);
  const lines = block.split('\n');

  const rows = [];
  let currentRow = null;

  for (const rawLine of lines) {
    const line = rawLine.replace(/\r/g, '').trimEnd();
    const trimmed = line.trim();

    if (!trimmed) continue;
    if (trimmed.startsWith('{|') || trimmed.startsWith('|+')) continue;
    if (trimmed.startsWith('!')) continue;

    if (trimmed.startsWith('|-')) {
      if (currentRow && currentRow.length) rows.push(currentRow);
      currentRow = [];
      continue;
    }

    if (trimmed.startsWith('|}')) {
      if (currentRow && currentRow.length) rows.push(currentRow);
      break;
    }

    if (trimmed.startsWith('|')) {
      if (!currentRow) currentRow = [];
      currentRow.push(trimmed.slice(1).trim());
      continue;
    }

    if (currentRow && currentRow.length) {
      const prev = currentRow[currentRow.length - 1];
      currentRow[currentRow.length - 1] = `${prev}\n${trimmed}`;
    }
  }

  return rows
    .map((cells) => {
      const out = [...cells];
      while (out.length < 4) out.push('');
      return out.slice(0, 4);
    })
    .filter((cells) => stripWikiMarkup(cells[0]).length > 0);
}

function splitCellToLines(raw) {
  return stripWikiMarkup(raw)
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

function parseTaskName(rawNameCell) {
  const cleaned = stripWikiMarkup(rawNameCell);
  const lines = cleaned.split('\n').map((line) => line.trim()).filter(Boolean);

  let unavailable = false;
  let eventNote = null;
  let title = lines[0] || '';

  if (/^not available$/i.test(title)) {
    unavailable = true;
    title = lines.find((line, idx) => idx > 0 && !/^\(.*\)$/.test(line)) || title;
    const note = lines.find((line) => /^\(.*\)$/.test(line));
    eventNote = note ? note.replace(/^\(|\)$/g, '') : null;
  }

  return {
    title,
    unavailable,
    eventNote,
  };
}

function parsePrerequisiteNames(rawPrereqCell) {
  const linkLabels = extractWikiLinks(rawPrereqCell).map((link) => stripWikiMarkup(link.label));
  const lines = splitCellToLines(rawPrereqCell);

  const flat = lines
    .flatMap((line) => line.split(/,|;|&|\band\b/gi))
    .map((s) => s.trim())
    .filter(Boolean);

  const merged = uniq([...linkLabels, ...flat]);

  return merged.filter((value) => !/^(tbd|none|n\/a|null|-)?$/i.test(value));
}

function parseTaskRows(merchantId, rows) {
  const tasks = [];
  const titleCounter = new Map();

  rows.forEach((cells, idx) => {
    const [nameRaw, requirementsRaw, rewardsRaw, prerequisitesRaw] = cells;
    const nameData = parseTaskName(nameRaw);

    const baseSlug = slugify(nameData.title) || `task-${idx + 1}`;
    const seen = titleCounter.get(baseSlug) || 0;
    titleCounter.set(baseSlug, seen + 1);
    const uniqueSlug = seen === 0 ? baseSlug : `${baseSlug}-${seen + 1}`;

    const nameLinks = extractWikiLinks(nameRaw);
    const explicitTarget = nameLinks[0]?.target || null;

    const guessedTaskPageTitle = explicitTarget || (!nameData.unavailable ? `Task:${nameData.title}` : null);
    const externalWikiUrl = guessedTaskPageTitle
      ? `${BASE_WIKI_URL}/${encodeTitleForUrl(guessedTaskPageTitle)}`
      : null;

    tasks.push({
      id: `${merchantId}-${uniqueSlug}`,
      slug: uniqueSlug,
      order: idx + 1,
      title: nameData.title,
      status: {
        unavailable: nameData.unavailable,
        eventNote: nameData.eventNote,
      },
      requirements: splitCellToLines(requirementsRaw),
      rewards: splitCellToLines(rewardsRaw),
      prerequisitesText: splitCellToLines(prerequisitesRaw),
      prerequisiteNames: parsePrerequisiteNames(prerequisitesRaw),
      externalWikiUrl,
    });
  });

  tasks.forEach((task, index) => {
    const previousTask = index > 0 ? tasks[index - 1] : null;
    task.dependencies = previousTask ? [previousTask.id] : [];
  });

  return tasks;
}

async function fetchJson(url, params) {
  const searchParams = new URLSearchParams(params);
  const response = await fetch(`${url}?${searchParams.toString()}`, {
    headers: {
      'user-agent': 'csez-quest-tree-builder/1.0',
    },
  });

  if (!response.ok) {
    throw new Error(`Request failed: ${response.status} ${response.statusText}`);
  }

  return response.json();
}

async function fetchWikiText(page) {
  const data = await fetchJson(API_URL, {
    action: 'parse',
    page,
    prop: 'wikitext',
    format: 'json',
    formatversion: '2',
  });

  if (!data.parse?.wikitext) {
    throw new Error(`Missing parse.wikitext for page: ${page}`);
  }

  return data.parse.wikitext;
}

async function resolveFileUrls(fileNames) {
  const titles = fileNames.filter(Boolean).map((name) => `File:${name}`);
  if (!titles.length) return {};

  const data = await fetchJson(API_URL, {
    action: 'query',
    titles: titles.join('|'),
    prop: 'imageinfo',
    iiprop: 'url',
    format: 'json',
    formatversion: '2',
  });

  const urlByTitle = {};
  for (const page of data.query?.pages || []) {
    if (page.missing) continue;
    const full = page.title || '';
    const fileName = full.replace(/^File:/i, '');
    const imageUrl = page.imageinfo?.[0]?.url || null;
    if (fileName && imageUrl) {
      urlByTitle[normalizeFileName(fileName)] = imageUrl;
    }
  }

  return urlByTitle;
}

async function buildData() {
  const results = [];

  for (const trader of TRADERS) {
    const wikiText = await fetchWikiText(trader.page);
    const template = parseTraderTemplate(wikiText);
    const rows = parseTableRows(wikiText);
    const tasks = parseTaskRows(trader.id, rows);

    results.push({
      id: trader.id,
      pageTitle: trader.page,
      sourceUrl: trader.sourceUrl,
      name: trader.displayName,
      npcName: template.data1 || '',
      logoFile: template.image || null,
      portraitFile: template.image1 || null,
      tasks,
    });
  }

  const allFiles = results.flatMap((trader) => [trader.logoFile, trader.portraitFile]);
  const fileUrlMap = await resolveFileUrls(allFiles);

  for (const trader of results) {
    trader.logoUrl = trader.logoFile ? fileUrlMap[normalizeFileName(trader.logoFile)] || null : null;
    trader.portraitUrl = trader.portraitFile
      ? fileUrlMap[normalizeFileName(trader.portraitFile)] || null
      : null;
  }

  return {
    generatedAt: new Date().toISOString(),
    source: {
      reference: 'https://www.eftarkov.com/news/web_205.html',
      traders: TRADERS.map(({ page, sourceUrl, id }) => ({ id, page, sourceUrl })),
    },
    traders: results,
  };
}

function buildReport(data) {
  const lines = [];
  lines.push('# Quest Data Sync Report');
  lines.push('');
  lines.push(`Generated at: ${data.generatedAt}`);
  lines.push('');

  const totalTasks = data.traders.reduce((sum, trader) => sum + trader.tasks.length, 0);
  const unavailableTasks = data.traders.reduce(
    (sum, trader) => sum + trader.tasks.filter((task) => task.status.unavailable).length,
    0,
  );

  lines.push(`Total traders: ${data.traders.length}`);
  lines.push(`Total tasks: ${totalTasks}`);
  lines.push(`Unavailable/event tasks: ${unavailableTasks}`);
  lines.push('');

  for (const trader of data.traders) {
    const depCount = trader.tasks.filter((task) => task.dependencies.length > 0).length;
    const unavailableCount = trader.tasks.filter((task) => task.status.unavailable).length;

    lines.push(
      `- ${trader.name.en}: ${trader.tasks.length} tasks, ${depCount} with linear dependencies, ${unavailableCount} unavailable/event tasks`,
    );
  }

  return `${lines.join('\n')}\n`;
}

async function main() {
  const data = await buildData();

  await writeFile('data/traders.json', JSON.stringify(data, null, 2), 'utf8');
  await writeFile('docs/data-sync-report.md', buildReport(data), 'utf8');

  console.log(`Wrote data/traders.json with ${data.traders.length} traders.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
