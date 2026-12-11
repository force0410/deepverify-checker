import {
  buildIndexedCorpus,
  matchSentenceAgainstCorpus,
  type IndexedCorpus,
  type RawSentence,
} from './text-processor';
import type {
  DuplicateReport,
  EngineWarning,
  FilteredSource,
  SearchEngineId,
  SentenceMatch,
  SentenceSegment,
  VerifiedSource,
} from './types';

export interface CorpusSourceEntry {
  sourceId: string;
  url: string;
  title: string;
  httpStatus: number;
  fromCache: boolean;
  sourceType: 'web' | 'internal';
  content: string;
  foundByEngines?: SearchEngineId[];
}

export async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let nextIndex = 0;

  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (true) {
      const current = nextIndex++;
      if (current >= items.length) break;
      results[current] = await worker(items[current], current);
    }
  });

  await Promise.all(runners);
  return results;
}

export function buildDuplicateReport(params: {
  mode: 'web' | 'internal';
  sentences: RawSentence[];
  sources: CorpusSourceEntry[];
  initialFiltered: FilteredSource[];
  nearThreshold: number;
  queriesExecuted: number;
  queriesFromCache: number;
  pagesFetched: number;
  durationMs: number;
  enginesUsed?: SearchEngineId[];
  engineWarnings?: EngineWarning[];
}): DuplicateReport {
  const {
    mode,
    sentences,
    sources,
    initialFiltered,
    nearThreshold,
    queriesExecuted,
    queriesFromCache,
    pagesFetched,
    durationMs,
    enginesUsed,
    engineWarnings,
  } = params;

  const indexedSources: Array<CorpusSourceEntry & { corpus: IndexedCorpus }> = sources.map((s) => ({
    ...s,
    corpus: buildIndexedCorpus(s.content),
  }));

  // Track matches per source
  const sourceStats = new Map<
    string,
    {
      entry: CorpusSourceEntry;
      matchedWords: number;
      exactSentenceCount: number;
      nearSentenceCount: number;
      matchedSentences: number[];
      snippetSamples: string[];
    }
  >();

  for (const s of indexedSources) {
    sourceStats.set(s.sourceId, {
      entry: s,
      matchedWords: 0,
      exactSentenceCount: 0,
      nearSentenceCount: 0,
      matchedSentences: [],
      snippetSamples: [],
    });
  }

  let totalWords = 0;
  let checkedWords = 0;
  let checkedSentences = 0;
  let exactMatchWords = 0;
  let nearMatchWords = 0;

  const segments: SentenceSegment[] = sentences.map((sentence) => {
    totalWords += sentence.wordCount;

    if (sentence.wordCount < 5) {
      return {
        index: sentence.index,
        text: sentence.text,
        wordCount: sentence.wordCount,
        startOffset: sentence.startOffset,
        endOffset: sentence.endOffset,
        status: 'skipped',
        score: 0,
        matches: [],
      };
    }

    checkedWords += sentence.wordCount;
    checkedSentences++;

    const matches: SentenceMatch[] = [];

    for (const src of indexedSources) {
      const m = matchSentenceAgainstCorpus(
        sentence,
        src.corpus,
        {
          sourceId: src.sourceId,
          url: src.url,
          title: src.title,
          sourceType: src.sourceType,
        },
        nearThreshold
      );

      if (m) {
        matches.push(m);
        const st = sourceStats.get(src.sourceId)!;
        st.matchedSentences.push(sentence.index);
        if (m.matchType === 'exact') {
          st.exactSentenceCount++;
          st.matchedWords += sentence.wordCount;
        } else {
          st.nearSentenceCount++;
          st.matchedWords += Math.round(sentence.wordCount * m.similarity);
        }
        if (st.snippetSamples.length < 3 && !st.snippetSamples.includes(m.matchedSnippet)) {
          st.snippetSamples.push(m.matchedSnippet);
        }
      }
    }

    matches.sort((a, b) => b.similarity - a.similarity);

    if (matches.length === 0) {
      return {
        index: sentence.index,
        text: sentence.text,
        wordCount: sentence.wordCount,
        startOffset: sentence.startOffset,
        endOffset: sentence.endOffset,
        status: 'unique',
        score: 0,
        matches: [],
      };
    }

    const top = matches[0];
    if (top.matchType === 'exact') {
      exactMatchWords += sentence.wordCount;
    } else {
      nearMatchWords += Math.round(sentence.wordCount * top.similarity);
    }

    return {
      index: sentence.index,
      text: sentence.text,
      wordCount: sentence.wordCount,
      startOffset: sentence.startOffset,
      endOffset: sentence.endOffset,
      status: top.matchType,
      score: top.similarity,
      matches,
    };
  });

  const verifiedSources: VerifiedSource[] = [];
  const filteredSources: FilteredSource[] = [...initialFiltered];

  for (const st of sourceStats.values()) {
    if (st.matchedSentences.length === 0) {
      filteredSources.push({
        url: st.entry.url,
        title: st.entry.title,
        reason: 'no_match_found',
        httpStatus: st.entry.httpStatus,
        detail: 'Trang tồn tại (HTTP 200) nhưng nội dung thực tế không khớp với văn bản kiểm tra.',
      });
      continue;
    }

    const dupPct =
      checkedWords > 0
        ? Math.min(100, Math.round((st.matchedWords / checkedWords) * 100))
        : 0;

    verifiedSources.push({
      sourceId: st.entry.sourceId,
      url: st.entry.url,
      title: st.entry.title,
      httpStatus: st.entry.httpStatus,
      duplicatePercent: dupPct,
      matchedWords: st.matchedWords,
      exactSentenceCount: st.exactSentenceCount,
      nearSentenceCount: st.nearSentenceCount,
      matchedSentences: st.matchedSentences,
      snippetSamples: st.snippetSamples,
      fromCache: st.entry.fromCache,
      sourceType: st.entry.sourceType,
      foundByEngines: st.entry.foundByEngines,
    });
  }

  verifiedSources.sort((a, b) => b.duplicatePercent - a.duplicatePercent || b.matchedWords - a.matchedWords);

  const dupWordsTotal = Math.min(checkedWords, exactMatchWords + nearMatchWords);
  const uniqueWords = Math.max(0, checkedWords - dupWordsTotal);
  const duplicatePercent = checkedWords > 0 ? Math.min(100, Math.round((dupWordsTotal / checkedWords) * 100)) : 0;
  const exactPercent = checkedWords > 0 ? Math.min(100, Math.round((exactMatchWords / checkedWords) * 100)) : 0;
  const nearPercent = Math.max(0, duplicatePercent - exactPercent);
  const uniquePercent = Math.max(0, 100 - duplicatePercent);

  return {
    mode,
    stats: {
      totalWords,
      checkedWords,
      totalSentences: sentences.length,
      checkedSentences,
      exactMatchWords,
      nearMatchWords,
      uniqueWords,
      duplicatePercent,
      exactPercent,
      nearPercent,
      uniquePercent,
      queriesExecuted,
      queriesFromCache,
      pagesFetched,
      pagesVerified: verifiedSources.length,
      pagesFilteredOut: filteredSources.length,
      durationMs,
    },
    segments,
    verifiedSources,
    filteredSources,
    enginesUsed,
    engineWarnings,
  };
}
