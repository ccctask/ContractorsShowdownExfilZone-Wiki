import { readFile, writeFile } from 'node:fs/promises';

const SOURCE_FILE = 'data/traders.json';
const OUTPUT_FILE = 'data/task-zh.json';
const PHRASE_CACHE_FILE = 'data/translation-cache.zh.json';
const API_URL = 'https://translate.googleapis.com/translate_a/single';
const CONCURRENCY = 6;

function hasChinese(text = '') {
  return /[\u4e00-\u9fff]/.test(text);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function readJson(path, fallback) {
  try {
    const raw = await readFile(path, 'utf8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

async function writeJson(path, data) {
  await writeFile(path, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

async function translateText(text, phraseCache) {
  const source = String(text || '').trim();
  if (!source) return '';
  if (hasChinese(source)) return source;

  if (phraseCache[source]) {
    return phraseCache[source];
  }

  const params = new URLSearchParams({
    client: 'gtx',
    sl: 'en',
    tl: 'zh-CN',
    dt: 't',
    q: source,
  });

  let lastError = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(`${API_URL}?${params.toString()}`, {
        headers: { 'user-agent': 'csez-quest-tree-translate/1.0' },
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const parsed = await response.json();
      const translated = (parsed?.[0] || [])
        .map((part) => (Array.isArray(part) ? String(part[0] || '') : ''))
        .join('')
        .trim();

      phraseCache[source] = translated || source;
      return phraseCache[source];
    } catch (error) {
      lastError = error;
      await sleep(200 * (attempt + 1));
    }
  }

  console.warn(`translate failed, fallback source: "${source}"`, lastError?.message || lastError);
  phraseCache[source] = source;
  return source;
}

async function mapLimit(items, limit, mapper) {
  if (!items.length) return [];

  const result = new Array(items.length);
  let cursor = 0;

  async function worker() {
    while (true) {
      const index = cursor;
      cursor += 1;
      if (index >= items.length) break;
      result[index] = await mapper(items[index], index);
    }
  }

  const workerCount = Math.max(1, Math.min(limit, items.length));
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return result;
}

function collectUniquePhrases(data) {
  const set = new Set();
  for (const trader of data.traders || []) {
    for (const task of trader.tasks || []) {
      if (task.title) set.add(task.title);
      for (const line of task.requirements || []) set.add(line);
      for (const line of task.rewards || []) set.add(line);
      for (const line of task.prerequisitesText || []) set.add(line);
      if (task.status?.eventNote) set.add(task.status.eventNote);
    }
  }
  return [...set].map((item) => item.trim()).filter(Boolean);
}

function buildTaskZhMap(data, phraseCache) {
  const map = {};

  for (const trader of data.traders || []) {
    for (const task of trader.tasks || []) {
      map[task.id] = {
        title: phraseCache[task.title] || task.title,
        requirements: (task.requirements || []).map((line) => phraseCache[line] || line),
        rewards: (task.rewards || []).map((line) => phraseCache[line] || line),
        prerequisitesText: (task.prerequisitesText || []).map((line) => phraseCache[line] || line),
        eventNote: task.status?.eventNote ? phraseCache[task.status.eventNote] || task.status.eventNote : null,
      };
    }
  }

  return map;
}

async function main() {
  const source = await readJson(SOURCE_FILE, null);
  if (!source) {
    throw new Error(`Cannot read source data: ${SOURCE_FILE}`);
  }

  const phraseCache = await readJson(PHRASE_CACHE_FILE, {});
  const uniquePhrases = collectUniquePhrases(source);

  const missing = uniquePhrases.filter((phrase) => !phraseCache[phrase] && !hasChinese(phrase));
  console.log(`Unique phrases: ${uniquePhrases.length}, pending translate: ${missing.length}`);

  await mapLimit(missing, CONCURRENCY, async (phrase, idx) => {
    await translateText(phrase, phraseCache);
    if ((idx + 1) % 25 === 0 || idx + 1 === missing.length) {
      console.log(`Translated ${idx + 1}/${missing.length}`);
    }
  });

  const taskZhMap = buildTaskZhMap(source, phraseCache);

  await writeJson(PHRASE_CACHE_FILE, phraseCache);
  await writeJson(OUTPUT_FILE, taskZhMap);

  console.log(`Wrote ${OUTPUT_FILE} with ${Object.keys(taskZhMap).length} tasks.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
