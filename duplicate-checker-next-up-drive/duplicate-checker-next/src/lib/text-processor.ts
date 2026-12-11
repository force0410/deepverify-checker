import type {
  CheckDensity,
  PairCompareResult,
  SentenceMatch,
  SentenceSegment,
} from './types';

export interface RawSentence {
  index: number;
  text: string;
  wordCount: number;
  startOffset: number;
  endOffset: number;
  words: string[];
  normalized: string;
}

export interface QueryChunk {
  sentenceIndex: number;
  queryText: string;
  quotedQuery: string;
}

export interface IndexedCorpus {
  rawText: string;
  normalizedText: string;
  words: string[];
  shingles5: Set<string>;
  shingles4: Set<string>;
  shingles3: Set<string>;
  contentWordSet: Set<string>;
  contentBigrams: Set<string>;
  sentences: RawSentence[];
}

const STOP_WORDS = new Set([
  'là', 'của', 'và', 'các', 'những', 'được', 'trong', 'cho', 'với', 'để', 'khi', 'này', 'đó',
  'một', 'có', 'không', 'từ', 'đến', 'về', 'như', 'cũng', 'nhưng', 'hoặc', 'nếu', 'thì', 'mà',
  'đã', 'đang', 'sẽ', 'rất', 'hơn', 'nhất', 'tại', 'trên', 'dưới', 'vào', 'ra', 'lại', 'qua',
  'nên', 'vì', 'do', 'bởi', 'theo', 'cùng', 'hay', 'nào', 'bạn', 'tôi', 'chúng', 'họ', 'ta',
  'the', 'and', 'of', 'in', 'to', 'for', 'is', 'are', 'was', 'were', 'be', 'been', 'a', 'an',
  'that', 'this', 'with', 'on', 'at', 'by', 'from', 'as', 'or', 'it', 'you', 'we', 'they',
]);

export function extractContentWords(words: string[]): string[] {
  return words.filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

const ABBREVIATIONS = new Set([
  'tp',
  'mr',
  'mrs',
  'ms',
  'dr',
  'prof',
  'vs',
  'etc',
  'eg',
  'ie',
  'st',
  'no',
  'th',
  'vd',
  'v',
  'ts',
  'ths',
  'pgs',
  'gs',
  'bs',
]);

/**
 * Normalize Unicode to NFC and clean invisible/weird whitespace while keeping offsets aligned when needed.
 */
export function cleanInputText(text: string): string {
  return text
    .normalize('NFC')
    .replace(/\u200B|\u200C|\u200D|\uFEFF/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');
}

/**
 * Normalize text for reliable exact/fuzzy comparison (NFC, lowercase, keep only letters/numbers/spaces).
 */
export function normalizeForComparison(text: string): string {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[“”„‟«»"']/g, ' ')
    .replace(/[–—−‐]/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Tokenize into Unicode words (works accurately for Vietnamese and English).
 */
export function tokenizeWords(text: string): string[] {
  const norm = normalizeForComparison(text);
  if (!norm) return [];
  return norm.split(' ').filter(Boolean);
}

/**
 * Split text into sentence segments while preserving exact startOffset and endOffset in the original string.
 */
export function splitIntoSentences(originalText: string): RawSentence[] {
  const text = originalText;
  const results: RawSentence[] = [];
  const len = text.length;
  let segStart = 0;

  const pushSegment = (start: number, end: number) => {
    // Trim leading/trailing whitespace while updating exact offsets
    let s = start;
    let e = end;
    while (s < e && /\s/.test(text[s])) s++;
    while (e > s && /\s/.test(text[e - 1])) e--;
    if (e <= s) return;

    const raw = text.slice(s, e);
    const words = tokenizeWords(raw);
    if (words.length === 0) return;

    results.push({
      index: results.length,
      text: raw,
      wordCount: words.length,
      startOffset: s,
      endOffset: e,
      words,
      normalized: words.join(' '),
    });
  };

  for (let i = 0; i < len; i++) {
    const ch = text[i];

    // Hard break on newlines
    if (ch === '\n') {
      pushSegment(segStart, i);
      segStart = i + 1;
      continue;
    }

    // Sentence terminators
    if (ch === '.' || ch === '!' || ch === '?') {
      // Check decimal numbers like 3.14 or 1.000
      if (ch === '.' && i > 0 && i + 1 < len && /\d/.test(text[i - 1]) && /\d/.test(text[i + 1])) {
        continue;
      }

      // Check URL/domain dots like example.com
      if (ch === '.' && i > 0 && i + 1 < len && /[\p{L}\p{N}]/u.test(text[i - 1]) && /[\p{L}\p{N}]/u.test(text[i + 1])) {
        continue;
      }

      // Check ellipsis ...
      if (ch === '.' && i + 1 < len && text[i + 1] === '.') {
        continue;
      }

      // Check common abbreviations like TP. or v.v.
      if (ch === '.') {
        const before = text.slice(Math.max(segStart, i - 12), i).toLowerCase();
        const lastTokenMatch = before.match(/([\p{L}]+)$/u);
        if (lastTokenMatch && ABBREVIATIONS.has(lastTokenMatch[1])) {
          // Only skip if next non-space char is not uppercase or if it's v.v.
          const after = text.slice(i + 1, i + 4);
          if (/^\s*[\p{Ll}]/u.test(after) || lastTokenMatch[1] === 'tp' || lastTokenMatch[1] === 'v') {
            continue;
          }
        }
      }

      // Advance past closing quotes/brackets attached to terminator
      let endIdx = i + 1;
      while (endIdx < len && /["'”’)\]]/.test(text[endIdx])) {
        endIdx++;
      }

      // Split if followed by end of string, whitespace, or newline
      if (endIdx >= len || /\s/.test(text[endIdx])) {
        pushSegment(segStart, endIdx);
        segStart = endIdx;
        i = endIdx - 1;
      }
    }
  }

  if (segStart < len) {
    pushSegment(segStart, len);
  }

  return results;
}

/**
 * Generate k-word shingles from a word list.
 */
export function buildShingles(words: string[], k: number): Set<string> {
  const shingles = new Set<string>();
  if (words.length < k) return shingles;
  for (let i = 0; i <= words.length - k; i++) {
    shingles.add(words.slice(i, i + k).join(' '));
  }
  return shingles;
}

/**
 * Build searchable index for a destination webpage or internal document.
 */
export function buildIndexedCorpus(rawText: string): IndexedCorpus {
  const cleaned = cleanInputText(rawText);
  const words = tokenizeWords(cleaned);
  const normalizedText = words.join(' ');
  const shingles5 = buildShingles(words, 5);
  const shingles4 = buildShingles(words, 4);
  const shingles3 = buildShingles(words, 3);
  const contentWords = extractContentWords(words);
  const contentWordSet = new Set(contentWords);
  const contentBigrams = buildShingles(contentWords, 2);
  const sentences = splitIntoSentences(cleaned);

  return {
    rawText: cleaned,
    normalizedText,
    words,
    shingles5,
    shingles4,
    shingles3,
    contentWordSet,
    contentBigrams,
    sentences,
  };
}

/**
 * Pick a representative phrase from a sentence for Search API querying.
 */
function pickRepresentativePhrase(words: string[], startIdx = 0, maxLen = 12): string {
  const slice = words.slice(startIdx, startIdx + maxLen);
  return slice.join(' ');
}

/**
 * Build smart search queries across arbitrarily long articles without limiting to 1000 words.
 */
export function buildQueryChunks(sentences: RawSentence[], density: CheckDensity): QueryChunk[] {
  const chunks: QueryChunk[] = [];
  const eligible = sentences.filter((s) => s.wordCount >= 7);

  if (eligible.length === 0) {
    // Fallback for very short inputs
    const fallback = sentences.filter((s) => s.wordCount >= 4);
    for (const s of fallback.slice(0, 5)) {
      const exactPhrase = s.words.slice(0, 9).join(' ');
      chunks.push({
        sentenceIndex: s.index,
        queryText: s.words.slice(0, 12).join(' '),
        quotedQuery: `"${exactPhrase}"`,
      });
    }
    return chunks;
  }

  if (density === 'economy') {
    // Sample every 2nd or 3rd eligible sentence (depending on article length) to minimize free API usage
    const step = eligible.length > 35 ? 3 : 2;
    for (let i = 0; i < eligible.length; i += step) {
      const s = eligible[i];
      const offset = s.wordCount > 14 ? Math.floor((s.wordCount - 9) / 2) : 0;
      const phrase = pickRepresentativePhrase(s.words, offset, 12);
      const exactPhrase = pickRepresentativePhrase(s.words, offset, 9);
      chunks.push({
        sentenceIndex: s.index,
        queryText: phrase,
        quotedQuery: `"${exactPhrase}"`,
      });
    }
    return chunks;
  }

  if (density === 'standard') {
    for (const s of eligible) {
      const offset = s.wordCount > 16 ? 2 : 0;
      const phrase = pickRepresentativePhrase(s.words, offset, 12);
      const exactPhrase = pickRepresentativePhrase(s.words, offset, 9);
      chunks.push({
        sentenceIndex: s.index,
        queryText: phrase,
        quotedQuery: `"${exactPhrase}"`,
      });
    }
    return chunks;
  }

  // density === 'deep': split long sentences into overlapping windows
  for (const s of eligible) {
    if (s.wordCount <= 18) {
      const phrase = pickRepresentativePhrase(s.words, 0, 12);
      const exactPhrase = pickRepresentativePhrase(s.words, 0, 9);
      chunks.push({
        sentenceIndex: s.index,
        queryText: phrase,
        quotedQuery: `"${exactPhrase}"`,
      });
    } else {
      for (let pos = 0; pos < s.wordCount - 6; pos += 9) {
        const phrase = pickRepresentativePhrase(s.words, pos, 12);
        const exactPhrase = pickRepresentativePhrase(s.words, pos, 9);
        if (exactPhrase.split(' ').length >= 7) {
          chunks.push({
            sentenceIndex: s.index,
            queryText: phrase,
            quotedQuery: `"${exactPhrase}"`,
          });
        }
      }
    }
  }

  return chunks;
}

/**
 * Find the best matching original sentence/snippet from the destination corpus for display & proof.
 */
function findBestEvidenceSnippet(sentence: RawSentence, corpus: IndexedCorpus): string {
  if (corpus.sentences.length === 0) {
    return corpus.rawText.slice(0, 260);
  }

  const targetK = sentence.wordCount >= 6 ? 3 : 2;
  const queryShingles = buildShingles(sentence.words, targetK);
  const queryContent = new Set(extractContentWords(sentence.words));

  let bestScore = -1;
  let bestSentence = corpus.sentences[0];

  for (const cs of corpus.sentences) {
    if (cs.normalized.includes(sentence.normalized) || sentence.normalized.includes(cs.normalized)) {
      return cs.text;
    }

    let shingleScore = 0;
    if (queryShingles.size > 0 && cs.wordCount >= targetK) {
      let hits = 0;
      const csShingles = buildShingles(cs.words, targetK);
      for (const sh of queryShingles) {
        if (csShingles.has(sh)) hits++;
      }
      shingleScore = hits / Math.max(1, queryShingles.size);
    }

    let tokenScore = 0;
    if (queryContent.size > 0 && cs.wordCount >= 4) {
      const csContent = new Set(extractContentWords(cs.words));
      let tokenHits = 0;
      for (const w of queryContent) {
        if (csContent.has(w)) tokenHits++;
      }
      tokenScore = tokenHits / Math.max(1, queryContent.size);
    }

    const combined = shingleScore * 0.65 + tokenScore * 0.35;
    if (combined > bestScore) {
      bestScore = combined;
      bestSentence = cs;
    }
  }

  if (bestScore > 0) {
    return bestSentence.text;
  }

  const probe = sentence.words.slice(0, Math.min(5, sentence.words.length)).join(' ');
  const idx = corpus.normalizedText.indexOf(probe);
  if (idx !== -1) {
    const ratio = idx / Math.max(1, corpus.normalizedText.length);
    const approxChar = Math.max(0, Math.floor(ratio * corpus.rawText.length) - 60);
    return corpus.rawText.slice(approxChar, approxChar + 280).trim();
  }

  return bestSentence.text;
}

/**
 * Compare one sentence against an indexed corpus (real fetched page or internal document).
 */
export function matchSentenceAgainstCorpus(
  sentence: RawSentence,
  corpus: IndexedCorpus,
  sourceMeta: {
    sourceId: string;
    url: string;
    title: string;
    sourceType: 'web' | 'internal';
  },
  nearThreshold = 0.55
): SentenceMatch | null {
  if (sentence.wordCount < 5 || corpus.words.length < 5) {
    return null;
  }

  // 1. Exact sentence match inside normalized destination text
  if (corpus.normalizedText.includes(sentence.normalized)) {
    return {
      ...sourceMeta,
      matchType: 'exact',
      similarity: 1,
      matchedSnippet: findBestEvidenceSnippet(sentence, corpus),
    };
  }

  // 2. Contiguous long sub-phrase match (>= 8 words verbatim) inside long sentences
  if (sentence.wordCount >= 10) {
    const windowSize = Math.min(10, Math.max(8, Math.floor(sentence.wordCount * 0.65)));
    let matchedWindows = 0;
    let totalWindows = 0;
    for (let i = 0; i <= sentence.words.length - windowSize; i += 2) {
      totalWindows++;
      const sub = sentence.words.slice(i, i + windowSize).join(' ');
      if (corpus.normalizedText.includes(sub)) {
        matchedWindows++;
      }
    }
    if (matchedWindows > 0) {
      const ratio = Math.min(0.98, 0.72 + (matchedWindows / Math.max(1, totalWindows)) * 0.25);
      return {
        ...sourceMeta,
        matchType: ratio >= 0.9 ? 'exact' : 'near',
        similarity: Number(ratio.toFixed(2)),
        matchedSnippet: findBestEvidenceSnippet(sentence, corpus),
      };
    }
  }

  // 3. K-Shingle containment (detects minor word edits / sentence splicing)
  const k = sentence.wordCount >= 7 ? 5 : 4;
  const sentenceShingles = buildShingles(sentence.words, k);
  const corpusShingles = k === 5 ? corpus.shingles5 : corpus.shingles4;

  if (sentenceShingles.size > 0 && corpusShingles.size > 0) {
    let overlap = 0;
    for (const sh of sentenceShingles) {
      if (corpusShingles.has(sh)) {
        overlap++;
      }
    }

    const containment = overlap / sentenceShingles.size;
    if (containment >= nearThreshold) {
      return {
        ...sourceMeta,
        matchType: containment >= 0.92 ? 'exact' : 'near',
        similarity: Number(containment.toFixed(2)),
        matchedSnippet: findBestEvidenceSnippet(sentence, corpus),
      };
    }
  }

  // 4. Paraphrase / AI-style reworded sentence matching (content-word Dice + content-word bigrams)
  if (sentence.wordCount >= 7 && corpus.sentences.length > 0) {
    const sContentList = extractContentWords(sentence.words);
    const sContent = new Set(sContentList);
    const sBigrams = buildShingles(sContentList, 2);

    if (sContent.size >= 4 && sBigrams.size >= 3) {
      let corpusTokenHits = 0;
      for (const w of sContent) {
        if (corpus.contentWordSet.has(w)) corpusTokenHits++;
      }
      const corpusTokenRatio = corpusTokenHits / sContent.size;

      let corpusBigramHits = 0;
      for (const bg of sBigrams) {
        if (corpus.contentBigrams.has(bg)) corpusBigramHits++;
      }
      const corpusBigramRatio = corpusBigramHits / sBigrams.size;

      // Only scan sentence-by-sentence if document shows meaningful paraphrase signals
      if (corpusTokenRatio >= 0.42 && (corpusBigramRatio >= 0.15 || corpusTokenRatio >= 0.62)) {
        let bestParaScore = 0;
        let bestSnippet = '';

        for (const cs of corpus.sentences) {
          if (cs.wordCount < 5) continue;
          const csContentList = extractContentWords(cs.words);
          const csContent = new Set(csContentList);
          if (csContent.size < 4) continue;

          let commonTokens = 0;
          for (const w of sContent) {
            if (csContent.has(w)) commonTokens++;
          }
          const dice = (2 * commonTokens) / (sContent.size + csContent.size);

          const csBigrams = buildShingles(csContentList, 2);
          let commonBigrams = 0;
          for (const bg of sBigrams) {
            if (csBigrams.has(bg)) commonBigrams++;
          }
          const bigramOverlap =
            csBigrams.size > 0 ? commonBigrams / Math.min(sBigrams.size, csBigrams.size) : 0;

          const isParaphrase =
            (dice >= 0.48 && bigramOverlap >= 0.28 && commonTokens >= 5) ||
            (dice >= 0.58 && commonTokens >= 6);

          if (isParaphrase) {
            const score = dice * 0.65 + bigramOverlap * 0.35;
            if (score > bestParaScore) {
              bestParaScore = score;
              bestSnippet = cs.text;
            }
          }
        }

        if (bestParaScore > 0 && bestSnippet) {
          return {
            ...sourceMeta,
            matchType: 'near',
            similarity: Number(Math.min(0.89, Math.max(nearThreshold, bestParaScore)).toFixed(2)),
            matchedSnippet: bestSnippet,
          };
        }
      }
    }
  }

  return null;
}

/**
 * Bidirectional 1-to-1 comparison between Text A and Text B.
 */
export function compareTwoTexts(
  textA: string,
  textB: string,
  nearThreshold = 0.55,
  titleA = 'Văn bản A',
  titleB = 'Văn bản B'
): PairCompareResult {
  const cleanA = cleanInputText(textA);
  const cleanB = cleanInputText(textB);

  const corpusA = buildIndexedCorpus(cleanA);
  const corpusB = buildIndexedCorpus(cleanB);

  const evaluateSide = (
    sentences: RawSentence[],
    againstCorpus: IndexedCorpus,
    sourceMeta: { sourceId: string; url: string; title: string }
  ): { segments: SentenceSegment[]; totalWords: number; matchedWords: number } => {
    let totalWords = 0;
    let matchedWords = 0;

    const segments: SentenceSegment[] = sentences.map((s) => {
      if (s.wordCount < 5) {
        return {
          index: s.index,
          text: s.text,
          wordCount: s.wordCount,
          startOffset: s.startOffset,
          endOffset: s.endOffset,
          status: 'skipped',
          score: 0,
          matches: [],
        };
      }

      totalWords += s.wordCount;
      const m = matchSentenceAgainstCorpus(
        s,
        againstCorpus,
        { ...sourceMeta, sourceType: 'internal' },
        nearThreshold
      );

      if (!m) {
        return {
          index: s.index,
          text: s.text,
          wordCount: s.wordCount,
          startOffset: s.startOffset,
          endOffset: s.endOffset,
          status: 'unique',
          score: 0,
          matches: [],
        };
      }

      matchedWords += Math.round(s.wordCount * (m.matchType === 'exact' ? 1 : m.similarity));
      return {
        index: s.index,
        text: s.text,
        wordCount: s.wordCount,
        startOffset: s.startOffset,
        endOffset: s.endOffset,
        status: m.matchType,
        score: m.similarity,
        matches: [m],
      };
    });

    return { segments, totalWords, matchedWords };
  };

  const resA = evaluateSide(corpusA.sentences, corpusB, {
    sourceId: 'doc-b',
    url: '#doc-b',
    title: titleB,
  });

  const resB = evaluateSide(corpusB.sentences, corpusA, {
    sourceId: 'doc-a',
    url: '#doc-a',
    title: titleA,
  });

  return {
    similarityPercentA: resA.totalWords > 0 ? Math.min(100, Math.round((resA.matchedWords / resA.totalWords) * 100)) : 0,
    similarityPercentB: resB.totalWords > 0 ? Math.min(100, Math.round((resB.matchedWords / resB.totalWords) * 100)) : 0,
    totalWordsA: resA.totalWords,
    totalWordsB: resB.totalWords,
    matchedWordsA: resA.matchedWords,
    matchedWordsB: resB.matchedWords,
    segmentsA: resA.segments,
    segmentsB: resB.segments,
  };
}
