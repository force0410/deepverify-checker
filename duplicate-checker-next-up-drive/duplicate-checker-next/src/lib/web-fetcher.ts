import { Readability } from '@mozilla/readability';
import { JSDOM, VirtualConsole } from 'jsdom';
import * as cheerio from 'cheerio';
import { getCachedPage, setCachedPage } from './cache';
import { cleanInputText } from './text-processor';

export interface FetchedPageResult {
  ok: boolean;
  url: string;
  finalUrl: string;
  httpStatus: number;
  title: string;
  content: string;
  headings?: string[];
  fromCache: boolean;
  errorReason?: 'http_error' | 'timeout' | 'blocked' | 'empty_content';
  errorDetail?: string;
}

const REQUEST_TIMEOUT_MS = 10000;
const MAX_HTML_BYTES = 4 * 1024 * 1024; // 4 MB cap

const DEFAULT_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7',
};

function isSupportedHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function extractNodeText($: cheerio.CheerioAPI, root: ReturnType<cheerio.CheerioAPI>): string {
  const leafSelector = 'h1, h2, h3, h4, h5, h6, p, li, blockquote, td, div';
  const lines = root
    .find(leafSelector)
    .map((_, el) => {
      const node = $(el);
      if (node.is('div') && node.find('h1, h2, h3, h4, h5, h6, p, li, blockquote, table, ul, ol, div').length > 0) {
        return '';
      }
      return node.text().trim();
    })
    .get()
    .filter((line) => line.length > 0);

  // Deduplicate adjacent identical lines while preserving order
  const deduped: string[] = [];
  for (const line of lines) {
    if (deduped[deduped.length - 1] !== line) {
      deduped.push(line);
    }
  }

  const blockText = deduped.join('\n');
  const rawText = root.text();
  return blockText.length > 100 ? blockText : rawText;
}

function extractHeadings($: cheerio.CheerioAPI, root: ReturnType<cheerio.CheerioAPI>): string[] {
  const seen = new Set<string>();
  const headings: string[] = [];
  root.find('h1, h2, h3').each((_, el) => {
    const text = cleanInputText($(el).text()).replace(/\s+/g, ' ').trim();
    if (text.length >= 3 && text.length <= 180) {
      const key = text.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        headings.push(text);
      }
    }
  });
  return headings.slice(0, 24);
}

function extractWithCheerio(html: string): { title: string; content: string; headings: string[] } {
  const $ = cheerio.load(html);
  const title =
    $('meta[property="og:title"]').attr('content') ||
    $('title').text().trim() ||
    $('h1').first().text().trim() ||
    '';

  // Remove noise widgets/navigation/footers, while keeping <header> inside <article>/<main> so H1 stays intact
  $(
    'script, style, noscript, iframe, svg, canvas, nav, footer, aside, form, button, .sidebar, #sidebar, .menu, .navbar, .breadcrumb, .breadcrumbs, .comments, #comments, .comment-respond, .related-posts, .related-articles, .share-buttons, .social-share, .ez-toc-container, [aria-hidden="true"]'
  ).remove();
  $('body > header, #masthead, .site-header, header.header').remove();

  const bodyEl = $('body');
  const bodyRoot = bodyEl.length ? bodyEl : $.root();
  const fullBodyText = cleanInputText(extractNodeText($, bodyRoot))
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  // Prefer largest matching article/main container (never blindly grab .first() which could be a small card)
  const contentSelectors = [
    '.entry-content',
    '.post-content',
    '.article-content',
    '.article-body',
    '.content-detail',
    '.fck_detail',
    'article',
    'main',
    '[role="main"]',
    '#main-content',
  ];

  let bestContainerText = '';
  let bestContainerEl: ReturnType<cheerio.CheerioAPI> | null = null;
  for (const selector of contentSelectors) {
    $(selector).each((_, el) => {
      const wrapped = $(el);
      const candidateText = cleanInputText(extractNodeText($, wrapped))
        .replace(/\n{3,}/g, '\n\n')
        .trim();
      if (candidateText.length > bestContainerText.length) {
        bestContainerText = candidateText;
        bestContainerEl = wrapped;
      }
    });
  }

  // If the best container caught at least 40% of the cleaned body (or >= 400 chars), use it;
  // otherwise Elementor/Flatsome split content across sections outside <article>, so use fullBodyText.
  const useBestContainer =
    bestContainerEl !== null &&
    bestContainerText.length >= 120 &&
    (bestContainerText.length >= fullBodyText.length * 0.4 || bestContainerText.length >= 400);

  const finalContent = useBestContainer ? bestContainerText : fullBodyText;
  const headings = extractHeadings($, useBestContainer && bestContainerEl ? bestContainerEl : bodyRoot);

  return {
    title: cleanInputText(title).trim(),
    content: finalContent,
    headings,
  };
}

function extractMainContent(
  html: string,
  pageUrl: string
): { title: string; content: string; headings: string[] } {
  const cheerioRes = extractWithCheerio(html);

  try {
    const virtualConsole = new VirtualConsole();
    const dom = new JSDOM(html, { url: pageUrl, virtualConsole });
    const reader = new Readability(dom.window.document);
    const article = reader.parse();
    dom.window.close();

    if (article && article.textContent) {
      const readableText = cleanInputText(article.textContent).replace(/\n{3,}/g, '\n\n').trim();
      // Only prefer Readability if it didn't truncate a large portion of the page
      if (readableText.length >= 120 && readableText.length >= cheerioRes.content.length * 0.7) {
        return {
          title: cleanInputText(article.title || cheerioRes.title).trim(),
          content: readableText,
          headings: cheerioRes.headings,
        };
      }
    }
  } catch {
    // Fallback to cheerio result
  }

  return cheerioRes;
}

/**
 * Fetch and verify an external or internal webpage, filtering dead links (404/410/5xx) and bot walls.
 */
export async function fetchAndExtractUrl(
  url: string,
  useCache = true
): Promise<FetchedPageResult> {
  if (!isSupportedHttpUrl(url)) {
    return {
      ok: false,
      url,
      finalUrl: url,
      httpStatus: 0,
      title: '',
      content: '',
      fromCache: false,
      errorReason: 'http_error',
      errorDetail: 'URL không hợp lệ (chỉ hỗ trợ http/https)',
    };
  }

  if (useCache) {
    const cached = await getCachedPage<FetchedPageResult>(url);
    if (cached && cached.ok) {
      return { ...cached, fromCache: true };
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: DEFAULT_HEADERS,
      redirect: 'follow',
      signal: controller.signal,
    });

    const httpStatus = res.status;
    const finalUrl = res.url || url;

    if (httpStatus === 403 || httpStatus === 429) {
      return {
        ok: false,
        url,
        finalUrl,
        httpStatus,
        title: '',
        content: '',
        fromCache: false,
        errorReason: 'blocked',
        errorDetail: `Trang đích từ chối truy cập tự động (HTTP ${httpStatus})`,
      };
    }

    if (httpStatus >= 400 || !res.ok) {
      return {
        ok: false,
        url,
        finalUrl,
        httpStatus,
        title: '',
        content: '',
        fromCache: false,
        errorReason: 'http_error',
        errorDetail: `Link chết hoặc lỗi máy chủ (HTTP ${httpStatus})`,
      };
    }

    const contentType = res.headers.get('content-type') || '';
    if (
      contentType &&
      !contentType.includes('text/html') &&
      !contentType.includes('application/xhtml+xml') &&
      !contentType.includes('text/plain')
    ) {
      return {
        ok: false,
        url,
        finalUrl,
        httpStatus,
        title: '',
        content: '',
        fromCache: false,
        errorReason: 'empty_content',
        errorDetail: `Định dạng không phải HTML/text (${contentType})`,
      };
    }

    const rawText = await res.text();
    const boundedHtml = rawText.length > MAX_HTML_BYTES ? rawText.slice(0, MAX_HTML_BYTES) : rawText;

    if (contentType.includes('text/plain')) {
      const clean = cleanInputText(boundedHtml).trim();
      const result: FetchedPageResult = {
        ok: clean.length > 40,
        url,
        finalUrl,
        httpStatus,
        title: finalUrl,
        content: clean,
        fromCache: false,
        ...(clean.length <= 40
          ? { errorReason: 'empty_content', errorDetail: 'Trang không có nội dung văn bản' }
          : {}),
      };
      if (result.ok && useCache) await setCachedPage(url, result);
      return result;
    }

    // Detect obvious Cloudflare / anti-bot interstitial pages
    const lowerHtml = boundedHtml.slice(0, 4000).toLowerCase();
    if (
      (lowerHtml.includes('just a moment') && lowerHtml.includes('cloudflare')) ||
      lowerHtml.includes('cf-browser-verification')
    ) {
      return {
        ok: false,
        url,
        finalUrl,
        httpStatus,
        title: '',
        content: '',
        fromCache: false,
        errorReason: 'blocked',
        errorDetail: 'Trang đích bật tường lửa xác minh trình duyệt (Cloudflare)',
      };
    }

    const extracted = extractMainContent(boundedHtml, finalUrl);
    if (!extracted.content || extracted.content.length < 40) {
      return {
        ok: false,
        url,
        finalUrl,
        httpStatus,
        title: extracted.title || finalUrl,
        content: '',
        fromCache: false,
        errorReason: 'empty_content',
        errorDetail: 'Không trích xuất được nội dung văn bản (có thể là trang JS-only hoặc rỗng)',
      };
    }

    const result: FetchedPageResult = {
      ok: true,
      url,
      finalUrl,
      httpStatus,
      title: extracted.title || finalUrl,
      content: extracted.content,
      headings: extracted.headings,
      fromCache: false,
    };

    if (useCache) {
      await setCachedPage(url, result);
    }

    return result;
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      url,
      finalUrl: url,
      httpStatus: 0,
      title: '',
      content: '',
      fromCache: false,
      errorReason: isTimeout ? 'timeout' : 'http_error',
      errorDetail: isTimeout
        ? 'Quá thời gian phản hồi (> 10 giây)'
        : err instanceof Error
          ? err.message
          : 'Lỗi kết nối',
    };
  } finally {
    clearTimeout(timer);
  }
}

export interface SitemapInspectResult {
  kind: 'urlset' | 'sitemapindex';
  sitemapUrl: string;
  subSitemaps: string[];
  sampleUrls: string[];
  totalDirectUrls: number;
}

export interface ParsedSitemapResult {
  urls: string[];
  totalDiscovered: number;
  subSitemapsRead: number;
  truncatedByLimit: boolean;
}

function cleanLocText(raw: string): string {
  return raw
    .replace(/^<!\[CDATA\[/i, '')
    .replace(/\]\]>$/, '')
    .trim();
}

async function fetchXmlText(url: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      headers: {
        ...DEFAULT_HEADERS,
        Accept: 'application/xml,text/xml,text/plain,*/*',
      },
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(`Không tải được sitemap (${res.status})`);
    }

    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

function extractSitemapLocs(xml: string): { subSitemaps: string[]; pageUrls: string[] } {
  const $ = cheerio.load(xml, { xmlMode: true });

  const subSitemaps = $('sitemap > loc, sitemap loc')
    .map((_, el) => cleanLocText($(el).text()))
    .get()
    .filter((u) => isSupportedHttpUrl(u));

  const pageUrls = $('url > loc, url loc')
    .map((_, el) => cleanLocText($(el).text()))
    .get()
    .filter((u) => isSupportedHttpUrl(u));

  if (subSitemaps.length === 0 && pageUrls.length === 0) {
    const locMatches = Array.from(xml.matchAll(/<loc[^>]*>([\s\S]*?)<\/loc>/gi)).map((m) =>
      cleanLocText(m[1])
    );
    const valid = locMatches.filter((u) => isSupportedHttpUrl(u));
    const isIndex = /<sitemapindex/i.test(xml);
    return isIndex
      ? { subSitemaps: Array.from(new Set(valid)), pageUrls: [] }
      : { subSitemaps: [], pageUrls: Array.from(new Set(valid)) };
  }

  return {
    subSitemaps: Array.from(new Set(subSitemaps)),
    pageUrls: Array.from(new Set(pageUrls)),
  };
}

/**
 * Inspect root sitemap (or domain's auto-discovered sitemap) without downloading pages.
 */
export async function inspectSitemap(rawInput: string): Promise<SitemapInspectResult> {
  let normalized = rawInput.trim();
  if (!normalized) throw new Error('Vui lòng nhập URL website hoặc Sitemap.');
  if (!/^https?:\/\//i.test(normalized)) normalized = `https://${normalized}`;
  if (!isSupportedHttpUrl(normalized)) throw new Error('URL Sitemap không hợp lệ');

  const parsed = new URL(normalized);
  const looksLikeSitemap =
    parsed.pathname.toLowerCase().endsWith('.xml') ||
    parsed.pathname.toLowerCase().includes('sitemap');

  let targetSitemap = normalized;
  if (!looksLikeSitemap) {
    const resolved = await resolveSiteOrSitemapUrls(normalized, 10);
    targetSitemap = resolved.resolvedSitemapUrl;
  }

  const xml = await fetchXmlText(targetSitemap);
  const { subSitemaps, pageUrls } = extractSitemapLocs(xml);

  if (subSitemaps.length > 0) {
    return {
      kind: 'sitemapindex',
      sitemapUrl: targetSitemap,
      subSitemaps,
      sampleUrls: pageUrls.slice(0, 10),
      totalDirectUrls: pageUrls.length,
    };
  }

  return {
    kind: 'urlset',
    sitemapUrl: targetSitemap,
    subSitemaps: [],
    sampleUrls: pageUrls.slice(0, 10),
    totalDirectUrls: pageUrls.length,
  };
}

/**
 * Parse XML Sitemap (supports both <urlset> and nested <sitemapindex>, plus CDATA).
 */
export async function parseSitemapUrls(
  sitemapUrl: string,
  maxUrls = 60
): Promise<ParsedSitemapResult> {
  if (!isSupportedHttpUrl(sitemapUrl)) {
    throw new Error('URL Sitemap không hợp lệ');
  }

  const collected: string[] = [];
  const seenUrls = new Set<string>();
  const visitedSitemaps = new Set<string>();
  let totalDiscovered = 0;
  let subSitemapsRead = 0;
  let truncatedByLimit = false;

  const sortSubSitemaps = (subs: string[]) => {
    const score = (u: string) => {
      const low = u.toLowerCase();
      if (low.includes('post') || low.includes('blog') || low.includes('article') || low.includes('news')) return 0;
      if (low.includes('page')) return 1;
      if (low.includes('product') || low.includes('service')) return 2;
      if (low.includes('category') || low.includes('tag') || low.includes('author')) return 4;
      return 3;
    };
    return [...subs].sort((a, b) => score(a) - score(b));
  };

  const crawlSitemap = async (url: string, depth: number) => {
    if (depth > 2 || visitedSitemaps.has(url)) return;
    visitedSitemaps.add(url);
    subSitemapsRead++;

    const xml = await fetchXmlText(url);
    const { subSitemaps, pageUrls } = extractSitemapLocs(xml);

    if (subSitemaps.length > 0) {
      const ordered = sortSubSitemaps(subSitemaps);
      for (const sub of ordered.slice(0, 40)) {
        if (collected.length >= maxUrls) {
          truncatedByLimit = true;
          break;
        }
        await crawlSitemap(sub, depth + 1);
      }
    }

    totalDiscovered += pageUrls.length;
    for (const u of pageUrls) {
      if (collected.length >= maxUrls) {
        truncatedByLimit = true;
        break;
      }
      if (!seenUrls.has(u)) {
        seenUrls.add(u);
        collected.push(u);
      }
    }
  };

  await crawlSitemap(sitemapUrl, 0);
  return {
    urls: collected,
    totalDiscovered,
    subSitemapsRead,
    truncatedByLimit,
  };
}

/**
 * Accept either a direct XML sitemap URL or a website domain/homepage URL,
 * auto-discovering sitemap URLs via robots.txt and common sitemap paths.
 */
export async function resolveSiteOrSitemapUrls(
  rawInput: string,
  maxUrls = 60
): Promise<{
  resolvedSitemapUrl: string;
  urls: string[];
  totalDiscovered: number;
  subSitemapsRead: number;
  truncatedByLimit: boolean;
}> {
  let normalized = rawInput.trim();
  if (!normalized) {
    throw new Error('Vui lòng nhập tên miền website hoặc link XML Sitemap.');
  }
  if (!/^https?:\/\//i.test(normalized)) {
    normalized = `https://${normalized}`;
  }
  if (!isSupportedHttpUrl(normalized)) {
    throw new Error('URL website hoặc Sitemap không hợp lệ.');
  }

  const parsed = new URL(normalized);
  const looksLikeSitemap =
    parsed.pathname.toLowerCase().endsWith('.xml') ||
    parsed.pathname.toLowerCase().includes('sitemap');

  if (looksLikeSitemap) {
    const res = await parseSitemapUrls(normalized, maxUrls);
    if (res.urls.length === 0) {
      throw new Error('Không tìm thấy URL bài viết nào trong Sitemap này.');
    }
    return {
      resolvedSitemapUrl: normalized,
      ...res,
    };
  }

  const origin = parsed.origin;
  const candidates: string[] = [];

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const res = await fetch(`${origin}/robots.txt`, {
        headers: DEFAULT_HEADERS,
        signal: controller.signal,
      });
      if (res.ok) {
        const text = await res.text();
        const matches = text.matchAll(/^sitemap:\s*(\S+)/gim);
        for (const m of matches) {
          const sm = m[1]?.trim();
          if (sm && isSupportedHttpUrl(sm) && !candidates.includes(sm)) {
            candidates.push(sm);
          }
        }
      }
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // ignore robots.txt failure
  }

  const defaults = [
    `${origin}/post-sitemap.xml`,
    `${origin}/sitemap_index.xml`,
    `${origin}/sitemap.xml`,
    `${origin}/wp-sitemap.xml`,
  ];
  for (const d of defaults) {
    if (!candidates.includes(d)) candidates.push(d);
  }

  for (const candidate of candidates) {
    try {
      const res = await parseSitemapUrls(candidate, maxUrls);
      if (res.urls.length > 0) {
        return {
          resolvedSitemapUrl: candidate,
          ...res,
        };
      }
    } catch {
      // try next candidate
    }
  }

  throw new Error(
    `Không tự động tìm thấy XML Sitemap cho ${origin}. Hãy thử dán trực tiếp link Sitemap (vd: ${origin}/sitemap.xml hoặc ${origin}/post-sitemap.xml) hoặc dán danh sách URL thủ công.`
  );
}
