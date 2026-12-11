import type { SearchEngineId } from './types';

export interface SearchEngineMeta {
  id: SearchEngineId;
  label: string;
  shortLabel: string;
  badgeClass: string;
  dotClass: string;
  backendHint: string;
}

export const ALL_SEARCH_ENGINES: SearchEngineId[] = [
  'google',
  'bing',
  'yandex',
  'duckduckgo',
  'coccoc',
];

export const SEARCH_ENGINE_META: Record<SearchEngineId, SearchEngineMeta> = {
  google: {
    id: 'google',
    label: 'Google',
    shortLabel: 'Google',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    dotClass: 'bg-blue-500',
    backendHint: 'Serper / Tavily / SerpApi / SearXNG',
  },
  bing: {
    id: 'bing',
    label: 'Bing',
    shortLabel: 'Bing',
    badgeClass: 'bg-cyan-50 text-cyan-800 border-cyan-200',
    dotClass: 'bg-cyan-500',
    backendHint: 'Qua SerpApi / SearXNG',
  },
  yandex: {
    id: 'yandex',
    label: 'Yandex',
    shortLabel: 'Yandex',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
    dotClass: 'bg-red-500',
    backendHint: 'Qua SerpApi / SearXNG',
  },
  duckduckgo: {
    id: 'duckduckgo',
    label: 'DuckDuckGo',
    shortLabel: 'DDG',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
    dotClass: 'bg-orange-500',
    backendHint: 'Qua SerpApi / SearXNG',
  },
  coccoc: {
    id: 'coccoc',
    label: 'Cốc Cốc',
    shortLabel: 'Cốc Cốc',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    dotClass: 'bg-emerald-500',
    backendHint: 'Cốc Cốc API / Đối chiếu 1-click',
  },
};

export function normalizeQueryPhrase(sentence: string, maxWords = 14): string {
  const cleaned = sentence
    .replace(/["“”'‘’()[\]{}<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const words = cleaned.split(' ').filter(Boolean);
  if (words.length <= maxWords) return cleaned;
  return words.slice(0, maxWords).join(' ');
}

export function buildEngineBrowserSearchUrl(engine: SearchEngineId, sentence: string): string {
  const phrase = normalizeQueryPhrase(sentence, 14);
  const quoted = `"${phrase}"`;

  switch (engine) {
    case 'google':
      return `https://www.google.com/search?q=${encodeURIComponent(quoted)}`;
    case 'bing':
      return `https://www.bing.com/search?q=${encodeURIComponent(quoted)}`;
    case 'yandex':
      return `https://yandex.com/search/?text=${encodeURIComponent(quoted)}`;
    case 'duckduckgo':
      return `https://duckduckgo.com/?q=${encodeURIComponent(quoted)}`;
    case 'coccoc':
      return `https://coccoc.com/search?query=${encodeURIComponent(quoted)}`;
  }
}
