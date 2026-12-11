import { getCachedSearch, setCachedSearch } from './cache';
import type { SearchConfig, SearchEngineId } from './types';

export interface SearchHit {
  url: string;
  title: string;
  snippet: string;
}

export interface SearchResponse {
  hits: SearchHit[];
  fromCache: boolean;
}

export class EngineFatalError extends Error {
  engine: SearchEngineId;
  constructor(engine: SearchEngineId, message: string) {
    super(message);
    this.name = 'EngineFatalError';
    this.engine = engine;
  }
}

function getSerpApiKey(config: SearchConfig): string {
  return (
    config.serpapiKey?.trim() ||
    (config.provider === 'serpapi' ? config.apiKey?.trim() : '') ||
    process.env.SERPAPI_KEY?.trim() ||
    ''
  );
}

function getSearxngUrl(config: SearchConfig): string {
  return (config.searxngUrl?.trim() || process.env.SEARXNG_URL?.trim() || '').replace(/\/+$/, '');
}

async function querySerper(query: string, config: SearchConfig): Promise<SearchHit[]> {
  const apiKey =
    (config.provider === 'serper' ? config.apiKey?.trim() : '') ||
    process.env.SERPER_API_KEY?.trim();
  if (!apiKey) {
    throw new EngineFatalError(
      'google',
      'Thiếu Serper API Key cho Google. Vui lòng nhập API Key (miễn phí 2.500 lượt tại serper.dev) trong phần Cài đặt.'
    );
  }

  const res = await fetch('https://google.serper.dev/search', {
    method: 'POST',
    headers: {
      'X-API-KEY': apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      q: query,
      gl: config.country || 'vn',
      hl: config.language || 'vi',
      num: 10,
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    if (res.status === 401 || res.status === 403 || res.status === 429) {
      throw new EngineFatalError(
        'google',
        res.status === 429
          ? 'Serper API đã chạm giới hạn lượt truy vấn.'
          : 'Serper API Key không hợp lệ hoặc đã hết hạn.'
      );
    }
    throw new Error(`Serper API lỗi (${res.status}): ${text.slice(0, 150)}`);
  }

  const data = (await res.json()) as {
    organic?: Array<{ link?: string; title?: string; snippet?: string }>;
  };

  return (data.organic || [])
    .filter((item) => item.link)
    .map((item) => ({
      url: item.link!,
      title: item.title || item.link!,
      snippet: item.snippet || '',
    }));
}

async function queryTavily(query: string, config: SearchConfig): Promise<SearchHit[]> {
  const apiKey =
    (config.provider === 'tavily' ? config.apiKey?.trim() : '') ||
    process.env.TAVILY_API_KEY?.trim();
  if (!apiKey) {
    throw new EngineFatalError(
      'google',
      'Thiếu Tavily API Key. Vui lòng nhập API Key (miễn phí 1.000 lượt/tháng tại tavily.com) trong phần Cài đặt.'
    );
  }

  const res = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      api_key: apiKey,
      query,
      search_depth: 'basic',
      max_results: 8,
      include_answer: false,
      include_raw_content: false,
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    if (res.status === 401 || res.status === 403 || res.status === 429) {
      throw new EngineFatalError(
        'google',
        res.status === 429 ? 'Tavily API đã hết hạn mức truy vấn.' : 'Tavily API Key không hợp lệ.'
      );
    }
    throw new Error(`Tavily API lỗi (${res.status}): ${text.slice(0, 150)}`);
  }

  const data = (await res.json()) as {
    results?: Array<{ url?: string; title?: string; content?: string }>;
  };

  return (data.results || [])
    .filter((item) => item.url)
    .map((item) => ({
      url: item.url!,
      title: item.title || item.url!,
      snippet: item.content || '',
    }));
}

async function querySerpApi(
  query: string,
  engine: 'google' | 'bing' | 'yandex' | 'duckduckgo',
  config: SearchConfig
): Promise<SearchHit[]> {
  const apiKey = getSerpApiKey(config);
  if (!apiKey) {
    throw new EngineFatalError(
      engine,
      `Thiếu SerpApi Key cho ${engine.toUpperCase()}. Nhập 1 SerpApi Key duy nhất (miễn phí 250 lượt/tháng tại serpapi.com) trong Cài đặt để quét Bing, Yandex và DuckDuckGo.`
    );
  }

  const params = new URLSearchParams({
    api_key: apiKey,
    engine,
  });

  const country = (config.country || 'vn').toLowerCase();
  const lang = (config.language || 'vi').toLowerCase();

  if (engine === 'yandex') {
    params.set('text', query);
    params.set('yandex_domain', 'yandex.com');
    params.set('lang', lang);
  } else if (engine === 'bing') {
    params.set('q', query);
    params.set('cc', country.toUpperCase());
    params.set('setlang', lang);
    params.set('count', '10');
  } else if (engine === 'duckduckgo') {
    params.set('q', query);
    const klMap: Record<string, string> = {
      vn: 'vn-vi',
      us: 'us-en',
      uk: 'uk-en',
    };
    params.set('kl', klMap[country] || 'wt-wt');
  } else {
    params.set('q', query);
    params.set('gl', country);
    params.set('hl', lang);
    params.set('num', '10');
  }

  const res = await fetch(`https://serpapi.com/search.json?${params.toString()}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    if (res.status === 401 || res.status === 403 || res.status === 429) {
      throw new EngineFatalError(
        engine,
        res.status === 429
          ? 'SerpApi đã hết quota miễn phí tháng này (250 lượt/tháng).'
          : 'SerpApi Key không hợp lệ hoặc đã hết hạn.'
      );
    }
    throw new Error(`SerpApi (${engine}) lỗi (${res.status}): ${text.slice(0, 150)}`);
  }

  const data = (await res.json()) as {
    error?: string;
    organic_results?: Array<{ link?: string; title?: string; snippet?: string }>;
  };

  if (data.error) {
    if (
      data.error.toLowerCase().includes('api key') ||
      data.error.toLowerCase().includes('run out of searches')
    ) {
      throw new EngineFatalError(engine, `SerpApi: ${data.error}`);
    }
    // Some queries legitimately return "hasn't returned any results"
    if (data.error.toLowerCase().includes("hasn't returned any results")) {
      return [];
    }
    throw new Error(`SerpApi (${engine}): ${data.error}`);
  }

  return (data.organic_results || [])
    .filter((item) => item.link)
    .slice(0, 10)
    .map((item) => ({
      url: item.link!,
      title: item.title || item.link!,
      snippet: item.snippet || '',
    }));
}

async function querySearxng(
  query: string,
  config: SearchConfig,
  engine?: SearchEngineId
): Promise<SearchHit[]> {
  const baseUrl = getSearxngUrl(config);
  if (!baseUrl) {
    throw new EngineFatalError(
      engine || 'google',
      'Thiếu URL của máy chủ SearXNG nội bộ (ví dụ: http://localhost:8080).'
    );
  }

  const searchUrl = new URL(`${baseUrl}/search`);
  searchUrl.searchParams.set('q', query);
  searchUrl.searchParams.set('format', 'json');
  searchUrl.searchParams.set('language', config.language || 'vi');

  if (engine && engine !== 'coccoc') {
    searchUrl.searchParams.set('engines', engine);
  }

  const res = await fetch(searchUrl.toString(), {
    headers: {
      Accept: 'application/json',
    },
  });

  if (!res.ok) {
    throw new EngineFatalError(
      engine || 'google',
      `SearXNG lỗi (${res.status}). Hãy đảm bảo SearXNG đã bật format: json trong settings.yml.`
    );
  }

  const data = (await res.json()) as {
    results?: Array<{ url?: string; title?: string; content?: string }>;
  };

  return (data.results || [])
    .filter((item) => item.url)
    .slice(0, 10)
    .map((item) => ({
      url: item.url!,
      title: item.title || item.url!,
      snippet: item.content || '',
    }));
}

async function queryCocCocApi(query: string, config: SearchConfig): Promise<SearchHit[]> {
  const endpoint = (config.coccocApiUrl?.trim() || process.env.COCCOC_API_URL?.trim() || '').replace(
    /\/+$/,
    ''
  );
  const apiKey = config.coccocApiKey?.trim() || process.env.COCCOC_API_KEY?.trim() || '';

  if (!endpoint || !apiKey) {
    throw new EngineFatalError(
      'coccoc',
      'Cốc Cốc không cung cấp API miễn phí công khai và chặn bot tự động. Để quét tự động cần Cốc Cốc Search API doanh nghiệp (coccoc.com/search-api) trong Cài đặt — hoặc dùng nút đối chiếu 1-click trên Cốc Cốc ngay trong kết quả bên dưới.'
    );
  }

  const url = new URL(endpoint);
  url.searchParams.set('query', query);
  url.searchParams.set('q', query);

  const res = await fetch(url.toString(), {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${apiKey}`,
      'X-API-Key': apiKey,
    },
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    if (res.status === 401 || res.status === 403 || res.status === 429) {
      throw new EngineFatalError('coccoc', `Cốc Cốc API từ chối truy cập (${res.status}).`);
    }
    throw new Error(`Cốc Cốc API lỗi (${res.status}): ${text.slice(0, 150)}`);
  }

  type RawCocCocItem = {
    url?: string;
    link?: string;
    title?: string;
    snippet?: string;
    description?: string;
  };
  const data = (await res.json()) as {
    results?: RawCocCocItem[];
    items?: RawCocCocItem[];
    organic_results?: RawCocCocItem[];
  };

  const rawItems: RawCocCocItem[] = data.results || data.items || data.organic_results || [];
  return rawItems
    .filter((item) => Boolean(item.url || item.link))
    .slice(0, 10)
    .map((item) => ({
      url: (item.url || item.link)!,
      title: item.title || (item.url || item.link)!,
      snippet: item.snippet || item.description || '',
    }));
}

function resolveBackendForEngine(engine: SearchEngineId, config: SearchConfig): string {
  if (engine === 'google') {
    return config.provider;
  }
  if (engine === 'coccoc') {
    return 'coccoc_api';
  }
  // bing, yandex, duckduckgo
  if (config.provider === 'searxng') return 'searxng';
  if (getSerpApiKey(config)) return 'serpapi';
  if (getSearxngUrl(config)) return 'searxng';
  return 'serpapi';
}

export async function runEngineSearchQuery(
  query: string,
  engine: SearchEngineId,
  config: SearchConfig
): Promise<SearchResponse> {
  const backend = resolveBackendForEngine(engine, config);
  const cacheKey = `${engine}:${backend}:${config.country || 'vn'}:${config.language || 'vi'}:${query}`;

  if (config.useCache) {
    const cached = await getCachedSearch<SearchHit[]>(cacheKey);
    if (cached) {
      return { hits: cached, fromCache: true };
    }
  }

  let hits: SearchHit[];

  if (engine === 'google') {
    switch (config.provider) {
      case 'serper':
        hits = await querySerper(query, config);
        break;
      case 'tavily':
        hits = await queryTavily(query, config);
        break;
      case 'serpapi':
        hits = await querySerpApi(query, 'google', config);
        break;
      case 'searxng':
        hits = await querySearxng(query, config, 'google');
        break;
      default:
        throw new EngineFatalError('google', `Nguồn tìm kiếm không được hỗ trợ: ${String(config.provider)}`);
    }
  } else if (engine === 'coccoc') {
    hits = await queryCocCocApi(query, config);
  } else {
    // bing, yandex, duckduckgo
    if (backend === 'searxng') {
      hits = await querySearxng(query, config, engine);
    } else {
      hits = await querySerpApi(query, engine, config);
    }
  }

  if (config.useCache) {
    await setCachedSearch(cacheKey, hits);
  }

  return { hits, fromCache: false };
}

export async function runSearchQuery(
  query: string,
  config: SearchConfig
): Promise<SearchResponse> {
  return runEngineSearchQuery(query, 'google', config);
}
