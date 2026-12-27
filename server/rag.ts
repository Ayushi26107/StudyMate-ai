import type { DocumentChunkRecord } from './store.ts';

export interface PageText {
  pageNumber: number;
  text: string;
}

export interface ChunkInput {
  pageNumber: number;
  chunkIndex: number;
  content: string;
}

export interface RetrievalHit {
  document_id: number;
  document_name: string;
  page_number: number;
  content: string;
  snippet: string;
  score: number;
}

const STOP_WORDS = new Set([
  'the', 'is', 'in', 'at', 'of', 'a', 'an', 'and', 'or', 'to', 'for', 'on', 'with',
  'as', 'by', 'this', 'that', 'it', 'from', 'be', 'are', 'was', 'were', 'been',
  'have', 'has', 'had', 'do', 'does', 'did', 'but', 'not', 'you', 'your', 'we',
  'can', 'will', 'about', 'what', 'which', 'how', 'why', 'when', 'where',
]);

function extractPrintableTextFromBinary(buffer: Buffer): string {
  // Best-effort extraction of readable ASCII/UTF-8 runs for PDF/DOCX without native addons
  const raw = buffer.toString('latin1');
  const runs = raw.match(/[A-Za-z0-9][A-Za-z0-9\s.,;:!?()'"\-/+%]{20,}/g) ?? [];
  const filtered = runs
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => {
      const letters = (s.match(/[A-Za-z]/g) ?? []).length;
      return letters / Math.max(1, s.length) > 0.6;
    });
  return filtered.join('\n\n').slice(0, 120_000);
}

export function extractPagesFromBuffer(buffer: Buffer, fileType: string): PageText[] {
  const ext = fileType.toLowerCase();
  let text = '';

  if (ext === 'txt' || ext === 'md' || ext === 'csv') {
    text = buffer.toString('utf-8').replace(/\r\n/g, '\n').trim();
  } else {
    text = extractPrintableTextFromBinary(buffer);
    if (!text) {
      text = buffer.toString('utf-8').replace(/[^\x20-\x7E\n\t]/g, ' ').replace(/\s{3,}/g, ' ').trim();
    }
  }

  if (!text) return [];

  // Split by form feed if present, otherwise paginate ~2500 chars per virtual page
  const rawPages = text.includes('\f') ? text.split('\f') : null;
  if (rawPages) {
    return rawPages
      .map((p, i) => ({ pageNumber: i + 1, text: p.trim() }))
      .filter((p) => p.text.length > 0);
  }

  const pages: PageText[] = [];
  const pageSize = 2500;
  let offset = 0;
  let pageNum = 1;
  while (offset < text.length) {
    let end = Math.min(text.length, offset + pageSize);
    if (end < text.length) {
      const newlineIdx = text.lastIndexOf('\n', end);
      if (newlineIdx > offset + 800) end = newlineIdx;
    }
    const slice = text.slice(offset, end).trim();
    if (slice) {
      pages.push({ pageNumber: pageNum++, text: slice });
    }
    offset = end;
  }
  return pages;
}

export function chunkPages(pages: PageText[], chunkSize = 900, overlap = 120): ChunkInput[] {
  const chunks: ChunkInput[] = [];
  let idx = 0;

  for (const page of pages) {
    const clean = page.text.replace(/\s+/g, ' ').trim();
    if (!clean) continue;
    let pos = 0;
    while (pos < clean.length) {
      const end = Math.min(clean.length, pos + chunkSize);
      const content = clean.slice(pos, end).trim();
      if (content) {
        chunks.push({ pageNumber: page.pageNumber, chunkIndex: idx++, content });
      }
      if (end >= clean.length) break;
      pos = Math.max(pos + 1, end - overlap);
    }
  }
  return chunks;
}

function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9]{2,}/g) ?? []).filter((t) => !STOP_WORDS.has(t));
}

function extractCenteredSnippet(content: string, qTokens: string[], maxLen = 240): string {
  if (content.length <= maxLen) return content;
  const lower = content.toLowerCase();
  let bestIdx = 0;
  for (const t of qTokens) {
    const idx = lower.indexOf(t);
    if (idx !== -1) {
      bestIdx = Math.max(0, idx - 60);
      break;
    }
  }
  const end = Math.min(content.length, bestIdx + maxLen);
  const prefix = bestIdx > 0 ? '…' : '';
  const suffix = end < content.length ? '…' : '';
  return `${prefix}${content.slice(bestIdx, end).trim()}${suffix}`;
}

export function retrieveRelevantChunks(
  query: string,
  chunks: DocumentChunkRecord[],
  topK = 6,
  minScore = 0.01
): RetrievalHit[] {
  if (chunks.length === 0) return [];
  const qTokens = tokenize(query);
  if (qTokens.length === 0) {
    return chunks.slice(0, topK).map((c) => ({
      document_id: c.document_id,
      document_name: c.document_name,
      page_number: c.page_number,
      content: c.content,
      snippet: c.content.slice(0, 220),
      score: 0.1,
    }));
  }

  const normalizedPhrase = query.toLowerCase().replace(/\s+/g, ' ').trim();
  const df = new Map<string, number>();
  const docTokens = chunks.map((c) => {
    const tokens = tokenize(c.content);
    const unique = new Set(tokens);
    for (const t of unique) {
      df.set(t, (df.get(t) ?? 0) + 1);
    }
    return tokens;
  });

  const N = chunks.length;
  const avgLen = docTokens.reduce((sum, arr) => sum + arr.length, 0) / Math.max(1, N);
  const k1 = 1.5;
  const b = 0.75;
  const idf = (term: string) => Math.log(1 + (N - (df.get(term) ?? 0) + 0.5) / ((df.get(term) ?? 0) + 0.5));
  const uniqueQueryTerms = Array.from(new Set(qTokens));

  const scored: RetrievalHit[] = [];
  for (let i = 0; i < chunks.length; i++) {
    const c = chunks[i];
    const tokens = docTokens[i];
    const dl = tokens.length || 1;
    const tf = new Map<string, number>();
    for (const t of tokens) {
      tf.set(t, (tf.get(t) ?? 0) + 1);
    }

    let bm25 = 0;
    let matchedUnique = 0;
    for (const term of uniqueQueryTerms) {
      const f = tf.get(term) ?? 0;
      if (f === 0) continue;
      matchedUnique += 1;
      const denom = f + k1 * (1 - b + (b * dl) / Math.max(1, avgLen));
      bm25 += idf(term) * ((f * (k1 + 1)) / denom);
    }

    if (bm25 <= 0) continue;

    // Coverage bonus & exact phrase boost
    const coverage = matchedUnique / Math.max(1, uniqueQueryTerms.length);
    const lowerContent = c.content.toLowerCase();
    const phraseBoost = normalizedPhrase.length >= 6 && lowerContent.includes(normalizedPhrase) ? 0.35 : 0;
    const normalizedScore = Math.min(1, bm25 / (bm25 + 2.2) + coverage * 0.18 + phraseBoost);

    if (normalizedScore >= minScore) {
      scored.push({
        document_id: c.document_id,
        document_name: c.document_name,
        page_number: c.page_number,
        content: c.content,
        snippet: extractCenteredSnippet(c.content, uniqueQueryTerms),
        score: Number(normalizedScore.toFixed(4)),
      });
    }
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, topK);
}
