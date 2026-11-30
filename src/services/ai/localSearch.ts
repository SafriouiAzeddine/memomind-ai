import type { Note } from '../../types/Note';

const STOP_WORDS = new Set([
  // English
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'how', 'in', 'is', 'it', 'of', 'on', 'or',
  'that', 'the', 'this', 'to', 'was', 'what', 'when', 'where', 'which', 'who', 'why', 'with', 'about', 'notes', 'note',
  // French
  'au', 'aux', 'avec', 'ce', 'ces', 'dans', 'de', 'des', 'du', 'elle', 'en', 'et', 'est', 'il', 'ils', 'je', 'la',
  'le', 'les', 'leur', 'mais', 'me', 'mes', 'mon', 'ne', 'nos', 'notre', 'nous', 'ou', 'par', 'pas', 'pour', 'qu',
  'que', 'quel', 'quelle', 'quelles', 'quels', 'qui', 'quoi', 'sa', 'se', 'ses', 'son', 'sur', 'ta', 'te', 'tes',
  'ton', 'tu', 'un', 'une', 'vos', 'votre', 'vous', 'quels', 'sont', 'parle', 'parlent',
]);

export function tokenizeQuery(text: string): string[] {
  const normalized = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const tokens = normalized.split(/[^a-z0-9]+/).filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
  return [...new Set(tokens)];
}

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export interface LocalSearchHit {
  note: Note;
  score: number;
  matchedTerms: string[];
  snippet: string;
}

/**
 * Smart offline natural-language search: tokenizes phrases (EN/FR stop-word filtering),
 * ranks notes by weighted field hits (title, tags, folder/category, content), and extracts a context snippet.
 */
export function searchNotesLocally(notes: Note[], rawQuery: string): LocalSearchHit[] {
  const query = rawQuery.trim();
  if (!query) return [];
  const normalizedQuery = normalizeText(query);
  const terms = tokenizeQuery(query);
  const effectiveTerms = terms.length > 0 ? terms : [normalizedQuery].filter(Boolean);

  const hits: LocalSearchHit[] = [];
  for (const note of notes) {
    const titleN = normalizeText(note.title);
    const contentN = normalizeText(note.content);
    const categoryN = normalizeText(note.category);
    const folderN = normalizeText(note.folder ?? '');
    const tagsN = note.tags.map(normalizeText);

    let score = 0;
    const matched = new Set<string>();

    if (titleN.includes(normalizedQuery)) score += 12;
    if (contentN.includes(normalizedQuery)) score += 8;

    for (const term of effectiveTerms) {
      let termHit = false;
      if (titleN.includes(term)) {
        score += 5;
        termHit = true;
      }
      if (tagsN.some((t) => t.includes(term))) {
        score += 4;
        termHit = true;
      }
      if (categoryN.includes(term) || folderN.includes(term)) {
        score += 3;
        termHit = true;
      }
      if (contentN.includes(term)) {
        // Count frequency with diminishing returns
        const occurrences = contentN.split(term).length - 1;
        score += Math.min(4, 1 + Math.log2(Math.max(1, occurrences)));
        termHit = true;
      }
      if (termHit) matched.add(term);
    }

    if (score > 0) {
      // Bonus for matching a higher fraction of query terms
      score += (matched.size / effectiveTerms.length) * 4;
      hits.push({
        note,
        score,
        matchedTerms: [...matched],
        snippet: extractSnippet(note.content, effectiveTerms),
      });
    }
  }

  return hits.sort((a, b) => b.score - a.score || b.note.updatedAt - a.note.updatedAt);
}

function extractSnippet(content: string, terms: string[]): string {
  const clean = content.replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  const lower = normalizeText(clean);
  let firstIdx = -1;
  for (const term of terms) {
    const idx = lower.indexOf(term);
    if (idx !== -1 && (firstIdx === -1 || idx < firstIdx)) firstIdx = idx;
  }
  if (firstIdx === -1) return clean.length > 160 ? `${clean.slice(0, 160).trimEnd()}…` : clean;
  const start = Math.max(0, firstIdx - 50);
  const end = Math.min(clean.length, firstIdx + 130);
  return `${start > 0 ? '…' : ''}${clean.slice(start, end).trim()}${end < clean.length ? '…' : ''}`;
}
