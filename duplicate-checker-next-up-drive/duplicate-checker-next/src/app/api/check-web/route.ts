import { NextRequest } from 'next/server';
import { buildDuplicateReport, mapWithConcurrency, type CorpusSourceEntry } from '@/lib/report-builder';
import { ALL_SEARCH_ENGINES, SEARCH_ENGINE_META } from '@/lib/search-engines';
import { EngineFatalError, runEngineSearchQuery } from '@/lib/search-providers';
import { buildQueryChunks, cleanInputText, splitIntoSentences } from '@/lib/text-processor';
import type {
  EngineWarning,
  FilteredSource,
  SearchConfig,
  SearchEngineId,
  StreamProgressEvent,
} from '@/lib/types';
import { fetchAndExtractUrl } from '@/lib/web-fetcher';

export const maxDuration = 300;

function isExcludedDomain(rawUrl: string, excluded: string[]): boolean {
  if (!excluded || excluded.length === 0) return false;
  try {
    const host = new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, '');
    return excluded.some((d) => {
      const clean = d.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];
      if (!clean) return false;
      return host === clean || host.endsWith(`.${clean}`);
    });
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  let body: {
    text: string;
    config: SearchConfig;
  };

  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Dữ liệu JSON không hợp lệ' }), { status: 400 });
  }

  const rawText = cleanInputText(body.text || '');
  const requestedEngines = (body.config?.engines || ['google']).filter((e): e is SearchEngineId =>
    ALL_SEARCH_ENGINES.includes(e)
  );
  const selectedEngines: SearchEngineId[] =
    requestedEngines.length > 0 ? Array.from(new Set(requestedEngines)) : ['google'];

  const config: SearchConfig = {
    provider: body.config?.provider || 'serper',
    engines: selectedEngines,
    apiKey: body.config?.apiKey,
    serpapiKey: body.config?.serpapiKey,
    coccocApiUrl: body.config?.coccocApiUrl,
    coccocApiKey: body.config?.coccocApiKey,
    searxngUrl: body.config?.searxngUrl,
    country: body.config?.country || 'vn',
    language: body.config?.language || 'vi',
    excludeDomains: body.config?.excludeDomains || [],
    density: body.config?.density || 'standard',
    nearMatchThreshold: body.config?.nearMatchThreshold ?? 0.55,
    useCache: body.config?.useCache ?? true,
  };

  if (rawText.trim().length < 30) {
    return new Response(JSON.stringify({ error: 'Vui lòng nhập ít nhất 30 ký tự để kiểm tra.' }), {
      status: 400,
    });
  }

  const encoder = new TextEncoder();
  const startedAt = Date.now();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: StreamProgressEvent) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };

      try {
        // Phase 1: Chunking
        send({
          type: 'progress',
          phase: 'chunking',
          current: 0,
          total: 1,
          message: 'Đang phân tích và tách cụm câu thông minh (không giới hạn số từ)...',
        });

        const sentences = splitIntoSentences(rawText);
        const queryChunks = buildQueryChunks(sentences, config.density);

        if (queryChunks.length === 0) {
          throw new Error('Không tìm thấy câu đủ dài để tạo truy vấn tìm kiếm.');
        }

        // Phase 2: Multi-engine search queries
        const candidateMap = new Map<
          string,
          { url: string; title: string; hitCount: number; engines: Set<SearchEngineId> }
        >();
        const filteredInitial: FilteredSource[] = [];
        const excludedSeen = new Set<string>();
        const engineWarnings: EngineWarning[] = [];
        const failedEngines = new Set<SearchEngineId>();
        const succeededEngines = new Set<SearchEngineId>();

        let queriesExecuted = 0;
        let queriesFromCache = 0;
        let completedTasks = 0;

        const totalPlannedTasks = queryChunks.length * selectedEngines.length;
        const engineNamesStr = selectedEngines.map((e) => SEARCH_ENGINE_META[e].label).join(', ');

        send({
          type: 'progress',
          phase: 'searching',
          current: 0,
          total: totalPlannedTasks,
          message: `Bắt đầu quét ${queryChunks.length} cụm câu trên ${selectedEngines.length} công cụ (${engineNamesStr})...`,
        });

        const recordEngineFailure = (engine: SearchEngineId, message: string) => {
          if (!failedEngines.has(engine)) {
            failedEngines.add(engine);
            engineWarnings.push({ engine, message });
          }
        };

        // Run per-engine sequentially across engines, with concurrency=3 per engine,
        // so a missing key / quota error on 1 engine fails fast on chunk #1 without wasting requests.
        for (const engine of selectedEngines) {
          const engineLabel = SEARCH_ENGINE_META[engine].label;

          // Probe first chunk before fanning out concurrently
          // Use exact quoted phrase ("...") for Google/Bing/Yandex/DDG/SearXNG (except Tavily semantic search)
          const useQuoted = !(engine === 'google' && config.provider === 'tavily');
          const firstChunk = queryChunks[0];
          try {
            const firstRes = await runEngineSearchQuery(
              useQuoted ? firstChunk.quotedQuery : firstChunk.queryText,
              engine,
              config
            );
            queriesExecuted++;
            if (firstRes.fromCache) queriesFromCache++;
            succeededEngines.add(engine);

            for (const hit of firstRes.hits) {
              if (isExcludedDomain(hit.url, config.excludeDomains || [])) {
                if (!excludedSeen.has(hit.url)) {
                  excludedSeen.add(hit.url);
                  filteredInitial.push({
                    url: hit.url,
                    title: hit.title,
                    reason: 'excluded_domain',
                    detail: 'Thuộc tên miền bạn chọn loại trừ (whitelist)',
                  });
                }
                continue;
              }
              const existing = candidateMap.get(hit.url);
              if (existing) {
                existing.hitCount++;
                existing.engines.add(engine);
              } else {
                candidateMap.set(hit.url, {
                  url: hit.url,
                  title: hit.title,
                  hitCount: 1,
                  engines: new Set([engine]),
                });
              }
            }
            completedTasks++;
            send({
              type: 'progress',
              phase: 'searching',
              current: completedTasks,
              total: totalPlannedTasks,
              message: `[${engineLabel}] Đã quét ${completedTasks}/${totalPlannedTasks} lượt (${candidateMap.size} URL ứng viên)...`,
            });
          } catch (err) {
            const msg = err instanceof Error ? err.message : `Lỗi khi truy vấn ${engineLabel}`;
            recordEngineFailure(engine, msg);
            completedTasks += queryChunks.length;
            send({
              type: 'progress',
              phase: 'searching',
              current: completedTasks,
              total: totalPlannedTasks,
              message: `[${engineLabel}] Bỏ qua: ${msg}`,
            });
            continue;
          }

          const remainingChunks = queryChunks.slice(1);
          if (remainingChunks.length === 0) continue;

          await mapWithConcurrency(remainingChunks, 3, async (chunk) => {
            if (failedEngines.has(engine)) {
              completedTasks++;
              return;
            }
            try {
              const res = await runEngineSearchQuery(
                useQuoted ? chunk.quotedQuery : chunk.queryText,
                engine,
                config
              );
              queriesExecuted++;
              if (res.fromCache) queriesFromCache++;
              succeededEngines.add(engine);

              for (const hit of res.hits) {
                if (isExcludedDomain(hit.url, config.excludeDomains || [])) {
                  if (!excludedSeen.has(hit.url)) {
                    excludedSeen.add(hit.url);
                    filteredInitial.push({
                      url: hit.url,
                      title: hit.title,
                      reason: 'excluded_domain',
                      detail: 'Thuộc tên miền bạn chọn loại trừ (whitelist)',
                    });
                  }
                  continue;
                }

                const existing = candidateMap.get(hit.url);
                if (existing) {
                  existing.hitCount++;
                  existing.engines.add(engine);
                } else {
                  candidateMap.set(hit.url, {
                    url: hit.url,
                    title: hit.title,
                    hitCount: 1,
                    engines: new Set([engine]),
                  });
                }
              }
            } catch (err) {
              const msg = err instanceof Error ? err.message : `Lỗi khi truy vấn ${engineLabel}`;
              if (err instanceof EngineFatalError) {
                recordEngineFailure(engine, msg);
              }
            } finally {
              completedTasks++;
              send({
                type: 'progress',
                phase: 'searching',
                current: completedTasks,
                total: totalPlannedTasks,
                message: `[${engineLabel}] Đã quét ${completedTasks}/${totalPlannedTasks} lượt (${candidateMap.size} URL ứng viên)...`,
              });
            }
          });
        }

        if (succeededEngines.size === 0 && engineWarnings.length > 0) {
          throw new Error(
            engineWarnings.map((w) => `[${SEARCH_ENGINE_META[w.engine].label}] ${w.message}`).join(' • ')
          );
        }

        // Sort candidates by number of engines & hitCount descending, cap at top 40 unique URLs
        const candidates = Array.from(candidateMap.values())
          .sort((a, b) => b.engines.size - a.engines.size || b.hitCount - a.hitCount)
          .slice(0, 40);

        // Phase 3: Fetch & verify actual page contents
        const verifiedCorpusEntries: CorpusSourceEntry[] = [];
        let fetchedCount = 0;

        if (candidates.length > 0) {
          send({
            type: 'progress',
            phase: 'fetching',
            current: 0,
            total: candidates.length,
            message: `Đang truy cập & xác minh nội dung thực tế của ${candidates.length} trang đích (lọc link chết / 404)...`,
          });

          await mapWithConcurrency(candidates, 5, async (cand, idx) => {
            const page = await fetchAndExtractUrl(cand.url, config.useCache);
            fetchedCount++;

            if (!page.ok) {
              filteredInitial.push({
                url: cand.url,
                title: cand.title,
                reason: page.errorReason || 'http_error',
                httpStatus: page.httpStatus,
                detail: page.errorDetail || 'Không thể tải trang đích',
              });
            } else {
              verifiedCorpusEntries.push({
                sourceId: `web-${idx}`,
                url: page.finalUrl || cand.url,
                title: page.title || cand.title,
                httpStatus: page.httpStatus,
                fromCache: page.fromCache,
                sourceType: 'web',
                content: page.content,
                foundByEngines: Array.from(cand.engines),
              });
            }

            send({
              type: 'progress',
              phase: 'fetching',
              current: fetchedCount,
              total: candidates.length,
              message: `Đã xác minh ${fetchedCount}/${candidates.length} URL...`,
            });
          });
        }

        // Phase 4: Exact & N-gram verification against real page bodies
        send({
          type: 'progress',
          phase: 'verifying',
          current: 1,
          total: 1,
          message: 'Đang đối chiếu từng câu với văn bản thực tế trên các trang đã tải...',
        });

        const report = buildDuplicateReport({
          mode: 'web',
          sentences,
          sources: verifiedCorpusEntries,
          initialFiltered: filteredInitial,
          nearThreshold: config.nearMatchThreshold,
          queriesExecuted,
          queriesFromCache,
          pagesFetched: candidates.length,
          durationMs: Date.now() - startedAt,
          enginesUsed: Array.from(succeededEngines),
          engineWarnings: engineWarnings.length > 0 ? engineWarnings : undefined,
        });

        send({
          type: 'complete',
          report,
        });
      } catch (err) {
        send({
          type: 'error',
          error: err instanceof Error ? err.message : 'Lỗi không xác định trong quá trình kiểm tra.',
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
