import { NextRequest } from 'next/server';
import { evaluatePairsWithGemini } from '@/lib/ai-semantic';
import { mapWithConcurrency } from '@/lib/report-builder';
import { findPriorityCannibalizationUrls } from '@/lib/search-intent';
import { runSitePairwiseAudit, type AuditedPageInput } from '@/lib/site-audit';
import type { SiteAuditPageStatus, SiteAuditStreamEvent } from '@/lib/types';
import { fetchAndExtractUrl, resolveSiteOrSitemapUrls } from '@/lib/web-fetcher';

export const maxDuration = 300;

async function fetchWithRetry(url: string, useCache: boolean) {
  const first = await fetchAndExtractUrl(url, useCache);
  if (!first.ok && (first.httpStatus === 429 || first.httpStatus === 503 || first.errorReason === 'timeout')) {
    await new Promise((r) => setTimeout(r, 700));
    return fetchAndExtractUrl(url, useCache);
  }
  return first;
}

export async function POST(req: NextRequest) {
  let body: {
    siteOrSitemapUrl?: string;
    urls?: string[];
    maxUrls?: number;
    minDuplicatePercent?: number;
    nearMatchThreshold?: number;
    checkIdeaDuplicate?: boolean;
    ignoreDifferentLocationIntent?: boolean;
    geminiApiKey?: string;
    useCache?: boolean;
  };

  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Dữ liệu JSON không hợp lệ' }), { status: 400 });
  }

  const siteOrSitemapUrl = body.siteOrSitemapUrl?.trim() || '';
  const manualUrls = (body.urls || []).map((u) => u.trim()).filter(Boolean);
  const maxUrls = Math.min(300, Math.max(2, Number(body.maxUrls) || 60));
  const minDuplicatePercent = Math.min(95, Math.max(5, Number(body.minDuplicatePercent) || 15));
  const nearMatchThreshold = body.nearMatchThreshold ?? 0.55;
  const checkIdeaDuplicate = body.checkIdeaDuplicate ?? true;
  const ignoreDifferentLocationIntent = body.ignoreDifferentLocationIntent ?? true;
  const geminiApiKey = (body.geminiApiKey || process.env.GEMINI_API_KEY || '').trim();
  const useCache = body.useCache ?? true;

  if (!siteOrSitemapUrl && manualUrls.length < 2) {
    return new Response(
      JSON.stringify({
        error: 'Vui lòng nhập link Sitemap / tên miền website, hoặc dán ít nhất 2 URL để đối chiếu.',
      }),
      { status: 400 }
    );
  }

  const encoder = new TextEncoder();
  const startedAt = Date.now();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: SiteAuditStreamEvent) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };

      try {
        // Phase 1: Discover ALL URLs (up to 2,000) so we never miss cannibalization pairs across post-sitemap1/2/3
        const urlSet = new Set<string>(manualUrls);
        let resolvedSitemapUrl: string | undefined;
        let totalDiscoveredAll = manualUrls.length;

        if (siteOrSitemapUrl) {
          send({
            type: 'progress',
            phase: 'discovering',
            current: 0,
            total: 1,
            message: `Đang đọc toàn bộ danh sách bài viết từ ${siteOrSitemapUrl}...`,
          });

          const discovered = await resolveSiteOrSitemapUrls(siteOrSitemapUrl, 2000);
          resolvedSitemapUrl = discovered.resolvedSitemapUrl;
          totalDiscoveredAll = Math.max(discovered.totalDiscovered, discovered.urls.length);
          for (const u of discovered.urls) {
            urlSet.add(u);
          }

          send({
            type: 'progress',
            phase: 'discovering',
            current: 1,
            total: 1,
            message: `Đã đọc ${discovered.urls.length} URL từ ${discovered.subSitemapsRead} sitemap. Đang lọc ưu tiên các bài nghi trùng Ý định tìm kiếm SEO...`,
          });
        }

        const allUrls = Array.from(urlSet);
        let targetUrls: string[];

        if (checkIdeaDuplicate && allUrls.length > maxUrls) {
          // Pre-scan ALL sitemap URLs (< 50ms) to pull potential cannibalization pairs from post-sitemap1/2/3 to the front!
          const { priorityUrls, estimatedPairsCount } = findPriorityCannibalizationUrls(allUrls);
          const orderedSet = new Set<string>();
          for (const pu of priorityUrls) {
            if (orderedSet.size >= maxUrls) break;
            orderedSet.add(pu);
          }
          for (const u of allUrls) {
            if (orderedSet.size >= maxUrls) break;
            orderedSet.add(u);
          }
          targetUrls = Array.from(orderedSet);

          if (priorityUrls.length > 0) {
            send({
              type: 'progress',
              phase: 'discovering',
              current: 1,
              total: 1,
              message: `Quét nhanh ${allUrls.length} URL phát hiện ${priorityUrls.length} bài (~${estimatedPairsCount} cặp) nghi trùng Ý định tìm kiếm trên toàn Sitemap. Ưu tiên tải & xác minh nội dung thật ngay...`,
            });
          }
        } else {
          targetUrls = allUrls.slice(0, maxUrls);
        }

        if (targetUrls.length < 2) {
          throw new Error(
            `Chỉ tìm thấy ${targetUrls.length} URL. Cần tối thiểu 2 bài viết để quét chéo trùng lặp.`
          );
        }

        // Phase 2: Fetch & extract article contents (gentle concurrency=3 to avoid hosting 429/403 rate limits)
        send({
          type: 'progress',
          phase: 'fetching',
          current: 0,
          total: targetUrls.length,
          message: `Tìm thấy ${targetUrls.length} bài viết. Đang truy cập từng URL để đọc toàn bộ nội dung...`,
        });

        const pages: AuditedPageInput[] = [];
        const failedPages: SiteAuditPageStatus[] = [];
        let fetchedCount = 0;

        await mapWithConcurrency(targetUrls, 3, async (url) => {
          const res = await fetchWithRetry(url, useCache);
          fetchedCount++;

          if (!res.ok) {
            failedPages.push({
              url,
              title: res.title || url,
              wordCount: 0,
              ok: false,
              errorDetail: res.errorDetail || `HTTP ${res.httpStatus}`,
            });
          } else {
            pages.push({
              url: res.finalUrl || url,
              title: res.title || url,
              content: res.content,
              headings: res.headings || [],
              fromCache: res.fromCache,
            });
          }

          send({
            type: 'progress',
            phase: 'fetching',
            current: fetchedCount,
            total: targetUrls.length,
            message: `Đã tải & đọc nội dung ${fetchedCount}/${targetUrls.length} URL (${pages.length} bài đọc được chữ, ${failedPages.length} lỗi)...`,
          });
        });

        if (pages.length < 2) {
          throw new Error(
            `Chỉ tải thành công ${pages.length}/${targetUrls.length} bài viết. Không đủ dữ liệu để đối chiếu chéo.`
          );
        }

        // Phase 3: Cross-compare all pairs (text + idea/topic similarity)
        const totalPairs = (pages.length * (pages.length - 1)) / 2;
        send({
          type: 'progress',
          phase: 'comparing',
          current: 1,
          total: geminiApiKey && checkIdeaDuplicate ? 2 : 1,
          message: checkIdeaDuplicate
            ? `Đang đối chiếu chéo ${pages.length} bài viết (${totalPairs.toLocaleString('vi-VN')} cặp): kiểm tra cả TRÙNG CÂU TỪ & TRÙNG Ý / CHỦ ĐỀ (≥ ${minDuplicatePercent}%)...`
            : `Đang đối chiếu chéo nội dung ${pages.length} bài viết (${totalPairs.toLocaleString('vi-VN')} cặp) & lọc trùng ≥ ${minDuplicatePercent}%...`,
        });

        const computation = runSitePairwiseAudit({
          sourceInput: siteOrSitemapUrl || `${manualUrls.length} URL thủ công`,
          resolvedSitemapUrl,
          pages,
          failedPages,
          totalUrlsDiscovered: totalDiscoveredAll,
          minDuplicatePercent,
          nearMatchThreshold,
          checkIdeaDuplicate,
          ignoreDifferentLocationIntent,
          durationMs: Date.now() - startedAt,
        });

        let finalReport = computation.report;

        if (checkIdeaDuplicate && geminiApiKey && computation.aiCandidatePairs.length > 0) {
          send({
            type: 'progress',
            phase: 'comparing',
            current: 1,
            total: 2,
            message: `Đang nhờ AI Gemini đọc hiểu sâu ${computation.aiCandidatePairs.length} cặp bài để bắt các bài trùng ý dù viết khác câu từ hoàn toàn...`,
          });

          const aiRes = await evaluatePairsWithGemini(
            computation.semanticPages,
            computation.aiCandidatePairs,
            geminiApiKey,
            (done, total) => {
              send({
                type: 'progress',
                phase: 'comparing',
                current: done,
                total,
                message: `AI Gemini đã phân tích ngữ nghĩa ${done}/${total} cặp bài...`,
              });
            }
          );

          finalReport = computation.applyAiJudgments(aiRes.judgments, {
            used: aiRes.used,
            warning: aiRes.warning,
            totalDurationMs: Date.now() - startedAt,
          });
        }

        send({
          type: 'complete',
          report: finalReport,
        });
      } catch (err) {
        send({
          type: 'error',
          error: err instanceof Error ? err.message : 'Lỗi không xác định khi quét Sitemap.',
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
    },
  });
}
