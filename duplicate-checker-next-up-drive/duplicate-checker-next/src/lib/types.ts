export type SearchProvider = 'serper' | 'tavily' | 'serpapi' | 'searxng';

export type SearchEngineId = 'google' | 'bing' | 'yandex' | 'duckduckgo' | 'coccoc';

export type CheckDensity = 'economy' | 'standard' | 'deep';

export interface SearchConfig {
  provider: SearchProvider;
  engines?: SearchEngineId[];
  apiKey?: string;
  serpapiKey?: string;
  geminiApiKey?: string;
  coccocApiUrl?: string;
  coccocApiKey?: string;
  searxngUrl?: string;
  country?: string; // e.g., 'vn', 'us'
  language?: string; // e.g., 'vi', 'en'
  excludeDomains?: string[];
  density: CheckDensity;
  nearMatchThreshold: number; // 0.45 - 0.90, default 0.55
  useCache: boolean;
}

export interface SentenceMatch {
  sourceId: string;
  url: string;
  title: string;
  matchType: 'exact' | 'near';
  similarity: number; // 0 to 1
  matchedSnippet: string;
  sourceType: 'web' | 'internal';
}

export interface SentenceSegment {
  index: number;
  text: string;
  wordCount: number;
  startOffset: number;
  endOffset: number;
  status: 'unique' | 'exact' | 'near' | 'skipped';
  score: number; // 0 to 1 (highest similarity across matches)
  matches: SentenceMatch[];
}

export interface VerifiedSource {
  sourceId: string;
  url: string;
  title: string;
  httpStatus: number;
  duplicatePercent: number;
  matchedWords: number;
  exactSentenceCount: number;
  nearSentenceCount: number;
  matchedSentences: number[];
  snippetSamples: string[];
  fromCache: boolean;
  sourceType: 'web' | 'internal';
  foundByEngines?: SearchEngineId[];
}

export interface FilteredSource {
  url: string;
  title: string;
  reason: 'http_error' | 'timeout' | 'blocked' | 'no_match_found' | 'empty_content' | 'excluded_domain';
  httpStatus?: number;
  detail: string;
}

export interface DuplicateStats {
  totalWords: number;
  checkedWords: number;
  totalSentences: number;
  checkedSentences: number;
  exactMatchWords: number;
  nearMatchWords: number;
  uniqueWords: number;
  duplicatePercent: number;
  exactPercent: number;
  nearPercent: number;
  uniquePercent: number;
  queriesExecuted: number;
  queriesFromCache: number;
  pagesFetched: number;
  pagesVerified: number;
  pagesFilteredOut: number;
  durationMs: number;
}

export interface EngineWarning {
  engine: SearchEngineId;
  message: string;
}

export interface DuplicateReport {
  mode: 'web' | 'internal';
  stats: DuplicateStats;
  segments: SentenceSegment[];
  verifiedSources: VerifiedSource[];
  filteredSources: FilteredSource[];
  enginesUsed?: SearchEngineId[];
  engineWarnings?: EngineWarning[];
}

export interface StreamProgressEvent {
  type: 'progress' | 'complete' | 'error';
  phase?: 'chunking' | 'searching' | 'fetching' | 'verifying';
  current?: number;
  total?: number;
  message?: string;
  report?: DuplicateReport;
  error?: string;
}

export interface InternalDocInput {
  id: string;
  title: string;
  url?: string;
  content: string;
}

export interface PairCompareResult {
  similarityPercentA: number;
  similarityPercentB: number;
  totalWordsA: number;
  totalWordsB: number;
  matchedWordsA: number;
  matchedWordsB: number;
  segmentsA: SentenceSegment[];
  segmentsB: SentenceSegment[];
}

export interface SiteAuditMatchedSample {
  sentenceA: string;
  sentenceB: string;
  matchType: 'exact' | 'near';
  similarity: number;
}

export interface SiteAuditPair {
  id: string;
  urlA: string;
  titleA: string;
  wordCountA: number;
  urlB: string;
  titleB: string;
  wordCountB: number;
  duplicatePercent: number; // max(textDuplicatePercent, ideaDuplicatePercent if enabled)
  textDuplicatePercent: number; // max(percentAInB, percentBInA)
  ideaDuplicatePercent: number; // 0-100 semantic/topic overlap (TF-IDF + Headings + optional AI)
  matchCategory: 'text' | 'idea' | 'both';
  percentAInB: number;
  percentBInA: number;
  exactSentenceCount: number;
  nearSentenceCount: number;
  matchedWords: number;
  severity: 'high' | 'medium' | 'low';
  samples: SiteAuditMatchedSample[];
  sharedTopics?: string[];
  aiReason?: string;
  aiRecommendation?: string;
  judgedByAi?: boolean;
}

export interface SiteAuditPageStatus {
  url: string;
  title: string;
  wordCount: number;
  ok: boolean;
  fromCache?: boolean;
  contentPreview?: string;
  errorDetail?: string;
}

export interface SiteAuditReport {
  sourceInput: string;
  resolvedSitemapUrl?: string;
  minDuplicatePercent: number;
  checkIdeaDuplicate?: boolean;
  aiSemanticUsed?: boolean;
  aiWarning?: string;
  stats: {
    totalUrlsDiscovered: number;
    pagesCrawledOk: number;
    pagesFailed: number;
    totalWordsExtracted: number;
    totalPairsCompared: number;
    duplicatePairsFound: number;
    ideaOnlyPairsFound?: number;
    affectedArticlesCount: number;
    durationMs: number;
  };
  duplicatePairs: SiteAuditPair[];
  crawledPages: SiteAuditPageStatus[];
  failedPages: SiteAuditPageStatus[];
}

export interface SiteAuditStreamEvent {
  type: 'progress' | 'complete' | 'error';
  phase?: 'discovering' | 'fetching' | 'comparing';
  current?: number;
  total?: number;
  message?: string;
  report?: SiteAuditReport;
  error?: string;
}
