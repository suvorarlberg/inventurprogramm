import type { InventoryItem } from '../types';

/**
 * Suche nach „bestem Treffer“.
 *
 * Jeder Artikel bekommt eine Punktzahl. Je höher, desto weiter oben steht er:
 * exakter Name, dann Name beginnt mit dem Suchwort, dann ein Wort im Namen beginnt damit,
 * dann Name enthält es, dann Synonyme, dann Stellplatz. Zuletzt kommen Tippfehler-Treffer
 * („Bir“ findet „Bier“). Kein Treffer ergibt 0.
 */

/** Kleinschreibung, Umlaute und ß vereinheitlicht, Akzente entfernt */
export function normalizeSearchText(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function words(text: string): string[] {
  return text.split(/[^a-z0-9,.]+/).filter(Boolean);
}

/** Abstand nach Damerau-Levenshtein (vertauschte Nachbarbuchstaben zählen als ein Fehler) */
export function editDistance(a: string, b: string, max = 3): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const rows = a.length + 1;
  const cols = b.length + 1;
  const d: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
  for (let i = 0; i < rows; i++) d[i][0] = i;
  for (let j = 0; j < cols; j++) d[0][j] = j;
  for (let i = 1; i < rows; i++) {
    let rowMin = Infinity;
    for (let j = 1; j < cols; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, d[i - 2][j - 2] + 1);
      }
      d[i][j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
  }
  return d[a.length][b.length];
}

/** Wie viele Tippfehler bei einem Suchwort dieser Länge erlaubt sind */
function allowedTypos(length: number): number {
  if (length < 3) return 0;
  if (length < 6) return 1;
  return 2;
}

/** Passt ein Suchwort mit Tippfehlern zu einem Wort (auch zum Wortanfang, z. B. „kabl“ → „kabeltrommel“)? */
function fuzzyWordMatch(queryWord: string, word: string): number | null {
  const max = allowedTypos(queryWord.length);
  if (max === 0) return null;
  const whole = editDistance(queryWord, word, max);
  if (whole <= max) return whole;
  // Kurze Suchwörter (3 Buchstaben) nur gegen ganze Wörter, sonst passt fast alles
  if (queryWord.length < 4) return null;
  // Wortanfang: gleich lange Stücke vergleichen, eins kürzer oder länger erlaubt
  let best: number | null = null;
  for (const len of [queryWord.length - 1, queryWord.length, queryWord.length + 1]) {
    if (len < 2 || len >= word.length) continue;
    const dist = editDistance(queryWord, word.slice(0, len), max);
    if (dist <= max && (best === null || dist < best)) best = dist;
  }
  return best;
}

/** Punkte für einen Text (Name, Synonym oder Stellplatz) und eine Suchanfrage */
function scoreText(textRaw: string, query: string, queryWords: string[]): number {
  const text = normalizeSearchText(textRaw);
  if (!text) return 0;
  if (text === query) return 100;
  if (text.startsWith(query)) return 90;
  const textWords = words(text);
  if (textWords.some((w) => w.startsWith(query))) return 80;
  if (text.includes(query)) return 70;

  // Mehrere Suchwörter: alle müssen (genau oder mit Tippfehlern) vorkommen
  let total = 0;
  for (const qw of queryWords) {
    if (textWords.some((w) => w.startsWith(qw))) {
      total += 60;
      continue;
    }
    if (text.includes(qw)) {
      total += 50;
      continue;
    }
    let bestTypo: number | null = null;
    for (const w of textWords) {
      const dist = fuzzyWordMatch(qw, w);
      if (dist !== null && (bestTypo === null || dist < bestTypo)) bestTypo = dist;
    }
    if (bestTypo === null) return 0;
    total += 40 - bestTypo * 10;
  }
  return Math.round(total / queryWords.length);
}

/** Punktzahl eines Artikels für eine Suchanfrage. 0 heißt: kein Treffer. */
export function scoreItem(item: InventoryItem, rawQuery: string): number {
  const query = normalizeSearchText(rawQuery);
  if (!query) return 0;
  const queryWords = words(query);
  if (queryWords.length === 0) return 0;

  const nameScore = scoreText(item.name, query, queryWords);
  if (nameScore > 0) return nameScore + 100;

  let aliasScore = 0;
  for (const alias of item.aliases || []) {
    aliasScore = Math.max(aliasScore, scoreText(alias, query, queryWords));
  }
  if (aliasScore > 0) return aliasScore;

  // Stellplatz nur genau (ohne Tippfehler), sonst findet „P01“ jedes Regal
  const loc = normalizeSearchText(item.location || '');
  if (loc && loc.includes(query)) return 30;
  return 0;
}

/**
 * Filtert und sortiert Artikel nach bestem Treffer. Bei gleicher Punktzahl entscheidet der Name.
 * `extraScore` kann zusätzliche Punkte liefern, z. B. den besten Unterartikel einer Kiste.
 */
export function rankItems<T extends InventoryItem>(
  items: T[],
  query: string,
  extraScore?: (item: T) => number,
): T[] {
  const scored: { item: T; score: number }[] = [];
  for (const item of items) {
    const score = Math.max(scoreItem(item, query), extraScore ? extraScore(item) : 0);
    if (score > 0) scored.push({ item, score });
  }
  scored.sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name, 'de'));
  return scored.map((s) => s.item);
}
