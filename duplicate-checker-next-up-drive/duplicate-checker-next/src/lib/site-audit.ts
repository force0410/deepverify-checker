import type { AiPairJudgment, SemanticCandidatePair, SemanticPageSummary } from './ai-semantic';
import {
  analyzeSearchIntent,
  compareSearchIntent,
  type SearchIntentComparison,
  type SearchIntentProfile,
} from './search-intent';
import {
  buildIndexedCorpus,
  extractContentWords,
  matchSentenceAgainstCorpus,
  tokenizeWords,
  type IndexedCorpus,
} from './text-processor';
import type {
  SiteAuditMatchedSample,
  SiteAuditPageStatus,
  SiteAuditPair,
  SiteAuditReport,
} from './types';

export interface AuditedPageInput {
  url: string;
  title: string;
  content: string;
  headings?: string[];
  fromCache: boolean;
}

interface PreparedPage {
  idx: number;
  url: string;
  title: string;
  headings: string[];
  fromCache: boolean;
  corpus: IndexedCorpus;
  checkedSentences: IndexedCorpus['sentences'];
  checkedWords: number;
  contentPreview: string;
  termCounts: Map<string, number>;
  headingTerms: Set<string>;
  intentProfile: SearchIntentProfile;
}

interface TfidfVector {
  weights: Map<string, number>;
  norm: number;
}

interface IdeaSimilarityResult {
  ideaPercent: number;
  bodyCosine: number;
  headingSim: number;
  sharedTopics: string[];
}

function extractBodyTermCounts(words: string[]): Map<string, number> {
  const contentWords = extractContentWords(words);
  const counts = new Map<string, number>();

  for (const w of contentWords) {
    counts.set(w, (counts.get(w) || 0) + 1);
  }

  // Add content-word bigrams (crucial for Vietnamese compound nouns like "giảm cân", "du lịch", "bảo hiểm")
  for (let i = 0; i < contentWords.length - 1; i++) {
    const bg = `${contentWords[i]} ${contentWords[i + 1]}`;
    counts.set(bg, (counts.get(bg) || 0) + 1);
  }

  return counts;
}

function extractHeadingTerms(title: string, headings: string[]): Set<string> {
  const combined = [title, ...headings.slice(0, 16)].join(' ');
  const contentWords = extractContentWords(tokenizeWords(combined));
  const terms = new Set<string>();
  for (const w of contentWords) {
    terms.add(w);
  }
  for (let i = 0; i < contentWords.length - 1; i++) {
    terms.add(`${contentWords[i]} ${contentWords[i + 1]}`);
  }
  return terms;
}

function buildTfidfVectors(pages: PreparedPage[]): TfidfVector[] {
  const docCount = pages.length;
  const docFreq = new Map<string, number>();

  for (const p of pages) {
    for (const term of p.termCounts.keys()) {
      docFreq.set(term, (docFreq.get(term) || 0) + 1);
    }
  }

  return pages.map((p) => {
    const weights = new Map<string, number>();
    let normSq = 0;

    for (const [term, count] of p.termCounts) {
      const df = docFreq.get(term) || 1;
      // Ignore ultra-common site boilerplate appearing in > 75% of pages (when corpus >= 6 pages)
      if (docCount >= 6 && df > docCount * 0.75) continue;

      const tf = 1 + Math.log(count);
      const idf = Math.log((docCount + 1) / (df + 0.5)) + 1;
      const isBigram = term.includes(' ');
      const weight = tf * idf * (isBigram ? 1.35 : 1.0);
      weights.set(term, weight);
      normSq += weight * weight;
    }

    return {
      weights,
      norm: Math.sqrt(normSq) || 1,
    };
  });
}

function computeIdeaSimilarity(
  pageA: PreparedPage,
  vecA: TfidfVector,
  pageB: PreparedPage,
  vecB: TfidfVector
): IdeaSimilarityResult {
  const smaller = vecA.weights.size <= vecB.weights.size ? vecA.weights : vecB.weights;
  const larger = smaller === vecA.weights ? vecB.weights : vecA.weights;

  let dot = 0;
  let uniDot = 0;
  let uniNormSqA = 0;
  let uniNormSqB = 0;
  const sharedContribs: Array<{ term: string; score: number; isBigram: boolean }> = [];

  for (const [term, w] of vecA.weights) {
    if (!term.includes(' ')) uniNormSqA += w * w;
  }
  for (const [term, w] of vecB.weights) {
    if (!term.includes(' ')) uniNormSqB += w * w;
  }

  for (const [term, w1] of smaller) {
    const w2 = larger.get(term);
    if (w2 !== undefined) {
      const prod = w1 * w2;
      dot += prod;
      const isBigram = term.includes(' ');
      if (!isBigram) uniDot += prod;
      sharedContribs.push({ term, score: prod, isBigram });
    }
  }

  const fullCosine = dot / (vecA.norm * vecB.norm);
  const uniCosine =
    uniNormSqA > 0 && uniNormSqB > 0 ? uniDot / (Math.sqrt(uniNormSqA) * Math.sqrt(uniNormSqB)) : 0;
  const bodyCosine = Math.max(fullCosine, uniCosine * 0.92);

  // Heading & Title intent similarity (Dice coefficient over content words + bigrams)
  let headingOverlap = 0;
  if (pageA.headingTerms.size > 0 && pageB.headingTerms.size > 0) {
    const hSmall = pageA.headingTerms.size <= pageB.headingTerms.size ? pageA.headingTerms : pageB.headingTerms;
    const hLarge = hSmall === pageA.headingTerms ? pageB.headingTerms : pageA.headingTerms;
    for (const t of hSmall) {
      if (hLarge.has(t)) headingOverlap++;
    }
  }
  const headingSim =
    pageA.headingTerms.size + pageB.headingTerms.size > 0
      ? (2 * headingOverlap) / (pageA.headingTerms.size + pageB.headingTerms.size)
      : 0;

  // Calibrated idea score:
  // - Noise floor suppresses weak accidental matches (< 0.14 body cosine & < 0.20 heading sim)
  // - Same-topic articles written with completely different wording map intuitively to ~40–85%
  let ideaScore = 0;
  if (bodyCosine >= 0.14 || headingSim >= 0.22) {
    const bodyScaled = Math.min(1, bodyCosine * 1.85);
    const headingScaled = Math.min(1, headingSim * 1.55);
    ideaScore = Math.min(1, bodyScaled * 0.6 + headingScaled * 0.4);
    if (bodyCosine >= 0.2 && headingSim >= 0.22) {
      ideaScore = Math.min(1, ideaScore + 0.12);
    }
  }

  // Prefer 2-word Vietnamese compound phrases (bigrams) first in sharedTopics so explanations are clear
  sharedContribs.sort((a, b) => {
    const scoreA = a.score * (a.isBigram ? 2.2 : 1.0);
    const scoreB = b.score * (b.isBigram ? 2.2 : 1.0);
    return scoreB - scoreA;
  });

  const sharedTopics: string[] = [];
  for (const item of sharedContribs) {
    if (sharedTopics.length >= 6) break;
    const alreadyCovered = sharedTopics.some(
      (existing) => existing.includes(item.term) || item.term.includes(existing)
    );
    if (!alreadyCovered) {
      sharedTopics.push(item.term);
    }
  }

  return {
    ideaPercent: Math.round(ideaScore * 100),
    bodyCosine,
    headingSim,
    sharedTopics,
  };
}

export interface SiteAuditComputation {
  report: SiteAuditReport;
  semanticPages: SemanticPageSummary[];
  aiCandidatePairs: SemanticCandidatePair[];
  applyAiJudgments: (
    judgments: Map<string, AiPairJudgment>,
    meta: { used: boolean; warning?: string; totalDurationMs: number }
  ) => SiteAuditReport;
}

/**
 * High-speed pairwise duplicate audit across all pages of a website/sitemap.
 * Combines:
 * 1) Text/Sentence duplicate check (exact, N-gram, and paraphrase sentence matching)
 * 2) Idea/Topic duplicate check ("trùng ý" — TF-IDF cosine + Title/Heading intent similarity)
 * 3) Optional AI Semantic Judge hook (Gemini) for pure synonym/concept duplicates with 0 shared words.
 */
export function runSitePairwiseAudit(params: {
  sourceInput: string;
  resolvedSitemapUrl?: string;
  pages: AuditedPageInput[];
  failedPages: SiteAuditPageStatus[];
  totalUrlsDiscovered: number;
  minDuplicatePercent: number;
  nearMatchThreshold: number;
  checkIdeaDuplicate?: boolean;
  ignoreDifferentLocationIntent?: boolean;
  durationMs: number;
}): SiteAuditComputation {
  const {
    sourceInput,
    resolvedSitemapUrl,
    pages,
    failedPages,
    totalUrlsDiscovered,
    minDuplicatePercent,
    nearMatchThreshold,
    checkIdeaDuplicate = true,
    ignoreDifferentLocationIntent = true,
    durationMs,
  } = params;

  const prepared: PreparedPage[] = pages.map((p, idx) => {
    const corpus = buildIndexedCorpus(p.content);
    const checkedSentences = corpus.sentences.filter((s) => s.wordCount >= 5);
    const checkedWords = checkedSentences.reduce((acc, s) => acc + s.wordCount, 0);
    const preview = corpus.rawText.replace(/\s+/g, ' ').trim().slice(0, 220);
    const headings = p.headings || [];
    return {
      idx,
      url: p.url,
      title: p.title || p.url,
      headings,
      fromCache: p.fromCache,
      corpus,
      checkedSentences,
      checkedWords,
      contentPreview: preview,
      termCounts: extractBodyTermCounts(corpus.words),
      headingTerms: extractHeadingTerms(p.title || '', headings),
      intentProfile: analyzeSearchIntent(p.url, p.title, headings[0]),
    };
  });

  // Build TF-IDF vectors once for idea/topic similarity across all pages
  const tfidfVectors = buildTfidfVectors(prepared);

  // Build inverted index on 3-word shingles to find verbatim & paraphrased text candidate pairs
  const shingle3ToPages = new Map<string, number[]>();
  for (const p of prepared) {
    for (const sh of p.corpus.shingles3) {
      let arr = shingle3ToPages.get(sh);
      if (!arr) {
        arr = [];
        shingle3ToPages.set(sh, arr);
      }
      arr.push(p.idx);
    }
  }

  const textCandidatePairs = new Set<string>();
  const pairSharedShingles3 = new Map<string, number>();

  for (const pageList of shingle3ToPages.values()) {
    // Ignore site-wide boilerplate appearing on > 50% of pages
    if (pageList.length < 2 || (prepared.length >= 6 && pageList.length > prepared.length * 0.5)) {
      continue;
    }
    for (let a = 0; a < pageList.length; a++) {
      for (let b = a + 1; b < pageList.length; b++) {
        const i = pageList[a];
        const j = pageList[b];
        const key = i < j ? `${i}:${j}` : `${j}:${i}`;
        const nextCount = (pairSharedShingles3.get(key) || 0) + 1;
        pairSharedShingles3.set(key, nextCount);
        if (nextCount >= 2) {
          textCandidatePairs.add(key);
        }
      }
    }
  }

  // Evaluate Search Intent + Idea similarity across pairs
  const ideaCache = new Map<string, IdeaSimilarityResult>();
  const intentCache = new Map<string, SearchIntentComparison>();
  const allPairRankings: SemanticCandidatePair[] = [];

  if (checkIdeaDuplicate) {
    for (let i = 0; i < prepared.length; i++) {
      const pA = prepared[i];
      if (pA.checkedWords < 20) continue;
      for (let j = i + 1; j < prepared.length; j++) {
        const pB = prepared[j];
        if (pB.checkedWords < 20) continue;

        const key = `${i}:${j}`;
        const intentCmp = compareSearchIntent(pA.intentProfile, pB.intentProfile);
        intentCache.set(key, intentCmp);

        // If 2 pages target DIFFERENT locations/routes or distinct specs (e.g., Bình Dương -> Thái Nguyên vs Bình Dương -> Hải Dương),
        // they are 2 DIFFERENT Search Intents — skip flagging them as cannibalization!
        if (ignoreDifferentLocationIntent && (intentCmp.hasLocationConflict || intentCmp.hasSpecConflict)) {
          textCandidatePairs.delete(key);
          continue;
        }

        const ideaRes = computeIdeaSimilarity(pA, tfidfVectors[i], pB, tfidfVectors[j]);
        const combinedIdeaPercent = Math.max(ideaRes.ideaPercent, intentCmp.intentPercent);

        if (
          combinedIdeaPercent >= Math.max(10, minDuplicatePercent - 5) ||
          intentCmp.sameSearchIntent ||
          textCandidatePairs.has(key)
        ) {
          ideaCache.set(key, {
            ...ideaRes,
            ideaPercent: combinedIdeaPercent,
            sharedTopics:
              intentCmp.sharedIntentTerms.length > 0
                ? Array.from(new Set([...intentCmp.sharedIntentTerms, ...ideaRes.sharedTopics])).slice(0, 6)
                : ideaRes.sharedTopics,
          });
        }

        if (combinedIdeaPercent >= minDuplicatePercent || intentCmp.sameSearchIntent) {
          textCandidatePairs.add(key);
        }

        // Track for optional Gemini AI semantic judge
        if (prepared.length <= 18 || combinedIdeaPercent >= 12 || textCandidatePairs.has(key)) {
          allPairRankings.push({
            pairId: `${i}-${j}`,
            idxA: i,
            idxB: j,
            localIdeaPercent: combinedIdeaPercent,
            localTextPercent: 0,
          });
        }
      }
    }
  }

  // Also add content-word overlap candidates for <= 80 pages (catches heavily rewritten text)
  if (prepared.length <= 80) {
    for (let i = 0; i < prepared.length; i++) {
      const pA = prepared[i];
      if (pA.corpus.contentWordSet.size < 15) continue;
      for (let j = i + 1; j < prepared.length; j++) {
        const key = `${i}:${j}`;
        if (textCandidatePairs.has(key)) continue;
        const pB = prepared[j];
        if (pB.corpus.contentWordSet.size < 15) continue;

        let sharedTokens = 0;
        const smaller =
          pA.corpus.contentWordSet.size <= pB.corpus.contentWordSet.size
            ? pA.corpus.contentWordSet
            : pB.corpus.contentWordSet;
        const larger =
          smaller === pA.corpus.contentWordSet
            ? pB.corpus.contentWordSet
            : pA.corpus.contentWordSet;

        for (const tok of smaller) {
          if (larger.has(tok)) sharedTokens++;
        }
        if (sharedTokens / smaller.size >= 0.35) {
          textCandidatePairs.add(key);
        }
      }
    }
  }

  const pairDetailsMap = new Map<string, SiteAuditPair>();

  const computeTextMatchForPair = (pageA: PreparedPage, pageB: PreparedPage) => {
    let matchedWordsA = 0;
    let exactCount = 0;
    let nearCount = 0;
    const samples: SiteAuditMatchedSample[] = [];

    for (const sent of pageA.checkedSentences) {
      const m = matchSentenceAgainstCorpus(
        sent,
        pageB.corpus,
        {
          sourceId: `p-${pageB.idx}`,
          url: pageB.url,
          title: pageB.title,
          sourceType: 'internal',
        },
        nearMatchThreshold
      );
      if (m) {
        if (m.matchType === 'exact') {
          exactCount++;
          matchedWordsA += sent.wordCount;
        } else {
          nearCount++;
          matchedWordsA += Math.round(sent.wordCount * m.similarity);
        }
        if (samples.length < 4) {
          samples.push({
            sentenceA: sent.text,
            sentenceB: m.matchedSnippet,
            matchType: m.matchType,
            similarity: m.similarity,
          });
        }
      }
    }

    let matchedWordsB = 0;
    for (const sent of pageB.checkedSentences) {
      const m = matchSentenceAgainstCorpus(
        sent,
        pageA.corpus,
        {
          sourceId: `p-${pageA.idx}`,
          url: pageA.url,
          title: pageA.title,
          sourceType: 'internal',
        },
        nearMatchThreshold
      );
      if (m) {
        matchedWordsB +=
          m.matchType === 'exact' ? sent.wordCount : Math.round(sent.wordCount * m.similarity);
      }
    }

    const percentAInB = Math.min(100, Math.round((matchedWordsA / pageA.checkedWords) * 100));
    const percentBInA = Math.min(100, Math.round((matchedWordsB / pageB.checkedWords) * 100));
    const textDuplicatePercent = Math.max(percentAInB, percentBInA);

    return {
      textDuplicatePercent,
      percentAInB,
      percentBInA,
      exactCount,
      nearCount,
      matchedWords: Math.max(matchedWordsA, matchedWordsB),
      samples,
    };
  };

  for (const key of textCandidatePairs) {
    const [iStr, jStr] = key.split(':');
    const pageA = prepared[Number(iStr)];
    const pageB = prepared[Number(jStr)];
    if (!pageA || !pageB || pageA.checkedWords < 20 || pageB.checkedWords < 20) continue;

    const intentCmp =
      intentCache.get(key) || compareSearchIntent(pageA.intentProfile, pageB.intentProfile);
    if (
      ignoreDifferentLocationIntent &&
      (intentCmp.hasLocationConflict || intentCmp.hasSpecConflict)
    ) {
      continue;
    }

    const textRes = computeTextMatchForPair(pageA, pageB);
    const ideaRes =
      ideaCache.get(key) ||
      (checkIdeaDuplicate
        ? computeIdeaSimilarity(pageA, tfidfVectors[pageA.idx], pageB, tfidfVectors[pageB.idx])
        : { ideaPercent: 0, bodyCosine: 0, headingSim: 0, sharedTopics: [] });

    const effectiveIdeaPercent = checkIdeaDuplicate
      ? Math.max(ideaRes.ideaPercent, intentCmp.intentPercent)
      : 0;

    const effectivePercent = checkIdeaDuplicate
      ? Math.max(textRes.textDuplicatePercent, effectiveIdeaPercent)
      : textRes.textDuplicatePercent;

    if (effectivePercent < minDuplicatePercent) continue;

    const hasTextMatch = textRes.textDuplicatePercent >= minDuplicatePercent;
    const hasIdeaMatch = checkIdeaDuplicate && effectiveIdeaPercent >= minDuplicatePercent;
    const matchCategory: SiteAuditPair['matchCategory'] =
      hasTextMatch && hasIdeaMatch ? 'both' : hasIdeaMatch ? 'idea' : 'text';

    const severity: SiteAuditPair['severity'] =
      effectivePercent >= 50 ? 'high' : effectivePercent >= 30 ? 'medium' : 'low';

    const mergedTopics =
      intentCmp.sharedIntentTerms.length > 0
        ? Array.from(new Set([...intentCmp.sharedIntentTerms, ...ideaRes.sharedTopics])).slice(0, 6)
        : ideaRes.sharedTopics;

    const pairId = `${pageA.idx}-${pageB.idx}`;
    pairDetailsMap.set(pairId, {
      id: pairId,
      urlA: pageA.url,
      titleA: pageA.title,
      wordCountA: pageA.checkedWords,
      urlB: pageB.url,
      titleB: pageB.title,
      wordCountB: pageB.checkedWords,
      duplicatePercent: effectivePercent,
      textDuplicatePercent: textRes.textDuplicatePercent,
      ideaDuplicatePercent: effectiveIdeaPercent,
      matchCategory,
      percentAInB: textRes.percentAInB,
      percentBInA: textRes.percentBInA,
      exactSentenceCount: textRes.exactCount,
      nearSentenceCount: textRes.nearCount,
      matchedWords: textRes.matchedWords,
      severity,
      samples: textRes.samples,
      sharedTopics: mergedTopics.length > 0 ? mergedTopics : undefined,
      aiReason: intentCmp.reason || undefined,
      aiRecommendation: intentCmp.recommendation || undefined,
    });
  }

  const buildFinalReport = (
    pairs: SiteAuditPair[],
    meta: { aiSemanticUsed: boolean; aiWarning?: string; finalDurationMs: number }
  ): SiteAuditReport => {
    const sorted = [...pairs].sort(
      (a, b) => b.duplicatePercent - a.duplicatePercent || b.matchedWords - a.matchedWords
    );
    const affectedUrls = new Set<string>();
    let ideaOnlyPairsFound = 0;
    for (const pair of sorted) {
      affectedUrls.add(pair.urlA);
      affectedUrls.add(pair.urlB);
      if (pair.matchCategory === 'idea') ideaOnlyPairsFound++;
    }

    const crawledPages: SiteAuditPageStatus[] = prepared.map((p) => ({
      url: p.url,
      title: p.title,
      wordCount: p.corpus.words.length,
      ok: true,
      fromCache: p.fromCache,
      contentPreview: p.contentPreview,
    }));

    const totalWordsExtracted = crawledPages.reduce((acc, p) => acc + p.wordCount, 0);
    const totalPairsCompared = (prepared.length * (prepared.length - 1)) / 2;

    return {
      sourceInput,
      resolvedSitemapUrl,
      minDuplicatePercent,
      checkIdeaDuplicate,
      aiSemanticUsed: meta.aiSemanticUsed,
      aiWarning: meta.aiWarning,
      stats: {
        totalUrlsDiscovered,
        pagesCrawledOk: prepared.length,
        pagesFailed: failedPages.length,
        totalWordsExtracted,
        totalPairsCompared,
        duplicatePairsFound: sorted.length,
        ideaOnlyPairsFound,
        affectedArticlesCount: affectedUrls.size,
        durationMs: meta.finalDurationMs,
      },
      duplicatePairs: sorted,
      crawledPages,
      failedPages,
    };
  };

  // Select top pairs for optional Gemini AI semantic judge (up to 36 pairs so it stays fast & within free tier)
  const aiCandidatePairs = allPairRankings
    .map((c) => {
      const existing = pairDetailsMap.get(c.pairId);
      return {
        ...c,
        localTextPercent: existing?.textDuplicatePercent ?? 0,
      };
    })
    .sort(
      (a, b) =>
        Math.max(b.localIdeaPercent, b.localTextPercent) -
        Math.max(a.localIdeaPercent, a.localTextPercent)
    )
    .slice(0, prepared.length <= 18 ? 153 : 36);

  const semanticPages: SemanticPageSummary[] = prepared.map((p) => ({
    idx: p.idx,
    url: p.url,
    title: p.title,
    headings: p.headings,
    excerpt: p.corpus.rawText.replace(/\s+/g, ' ').trim().slice(0, 480),
  }));

  const baseReport = buildFinalReport(Array.from(pairDetailsMap.values()), {
    aiSemanticUsed: false,
    finalDurationMs: durationMs,
  });

  const applyAiJudgments = (
    judgments: Map<string, AiPairJudgment>,
    meta: { used: boolean; warning?: string; totalDurationMs: number }
  ): SiteAuditReport => {
    const mergedMap = new Map<string, SiteAuditPair>(pairDetailsMap);

    for (const [pairId, judgment] of judgments) {
      const [iStr, jStr] = pairId.split('-');
      const pageA = prepared[Number(iStr)];
      const pageB = prepared[Number(jStr)];
      if (!pageA || !pageB) continue;

      const existing = mergedMap.get(pairId);
      if (existing) {
        const updatedIdea = Math.max(existing.ideaDuplicatePercent, judgment.ideaPercent);
        const updatedDup = Math.max(existing.textDuplicatePercent, updatedIdea);
        const hasText = existing.textDuplicatePercent >= minDuplicatePercent;
        const hasIdea = updatedIdea >= minDuplicatePercent;
        mergedMap.set(pairId, {
          ...existing,
          ideaDuplicatePercent: updatedIdea,
          duplicatePercent: updatedDup,
          matchCategory: hasText && hasIdea ? 'both' : hasIdea ? 'idea' : 'text',
          severity: updatedDup >= 50 ? 'high' : updatedDup >= 30 ? 'medium' : 'low',
          aiReason: judgment.reason || existing.aiReason,
          aiRecommendation: judgment.recommendation || existing.aiRecommendation,
          judgedByAi: true,
        });
      } else if (judgment.ideaPercent >= minDuplicatePercent) {
        // Caught purely by AI semantic understanding (even with 0% lexical overlap!)
        const textRes = computeTextMatchForPair(pageA, pageB);
        const ideaRes = computeIdeaSimilarity(pageA, tfidfVectors[pageA.idx], pageB, tfidfVectors[pageB.idx]);
        const updatedIdea = Math.max(ideaRes.ideaPercent, judgment.ideaPercent);
        const updatedDup = Math.max(textRes.textDuplicatePercent, updatedIdea);
        const hasText = textRes.textDuplicatePercent >= minDuplicatePercent;
        mergedMap.set(pairId, {
          id: pairId,
          urlA: pageA.url,
          titleA: pageA.title,
          wordCountA: pageA.checkedWords,
          urlB: pageB.url,
          titleB: pageB.title,
          wordCountB: pageB.checkedWords,
          duplicatePercent: updatedDup,
          textDuplicatePercent: textRes.textDuplicatePercent,
          ideaDuplicatePercent: updatedIdea,
          matchCategory: hasText ? 'both' : 'idea',
          percentAInB: textRes.percentAInB,
          percentBInA: textRes.percentBInA,
          exactSentenceCount: textRes.exactCount,
          nearSentenceCount: textRes.nearCount,
          matchedWords: textRes.matchedWords,
          severity: updatedDup >= 50 ? 'high' : updatedDup >= 30 ? 'medium' : 'low',
          samples: textRes.samples,
          sharedTopics: ideaRes.sharedTopics.length > 0 ? ideaRes.sharedTopics : undefined,
          aiReason: judgment.reason || undefined,
          aiRecommendation: judgment.recommendation || undefined,
          judgedByAi: true,
        });
      }
    }

    return buildFinalReport(Array.from(mergedMap.values()), {
      aiSemanticUsed: meta.used,
      aiWarning: meta.warning,
      finalDurationMs: meta.totalDurationMs,
    });
  };

  return {
    report: baseReport,
    semanticPages,
    aiCandidatePairs,
    applyAiJudgments,
  };
}
