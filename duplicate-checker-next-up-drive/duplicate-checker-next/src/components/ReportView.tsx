'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Filter,
  Globe2,
  Link2Off,
  Search,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import {
  ALL_SEARCH_ENGINES,
  buildEngineBrowserSearchUrl,
  SEARCH_ENGINE_META,
} from '@/lib/search-engines';
import type { DuplicateReport, FilteredSource } from '@/lib/types';
import { HighlightedText } from './HighlightedText';

interface ReportViewProps {
  originalText: string;
  report: DuplicateReport;
}

const REASON_LABELS: Record<FilteredSource['reason'], string> = {
  http_error: 'Link chết / Lỗi HTTP',
  timeout: 'Hết thời gian chờ',
  blocked: 'Bị chặn truy cập',
  no_match_found: 'Không tìm thấy đoạn trùng trên trang',
  empty_content: 'Trang rỗng / Chỉ chạy JS',
  excluded_domain: 'Domain loại trừ',
};

export function ReportView({ originalText, report }: ReportViewProps) {
  const [selectedSentenceIndex, setSelectedSentenceIndex] = useState<number | null>(null);
  const [onlyDuplicates, setOnlyDuplicates] = useState(false);
  const [highlightSourceId, setHighlightSourceId] = useState<string | null>(null);
  const [rightTab, setRightTab] = useState<'verified' | 'filtered'>('verified');
  const [copiedMd, setCopiedMd] = useState(false);

  const selectedSegment = useMemo(() => {
    if (selectedSentenceIndex === null) return null;
    return report.segments.find((s) => s.index === selectedSentenceIndex) || null;
  }, [report.segments, selectedSentenceIndex]);

  const handleCopyRewriteList = async () => {
    const dupSegments = report.segments.filter((s) => s.status === 'exact' || s.status === 'near');
    const lines = [
      `# Báo cáo Trùng Lặp Nội Dung (${report.stats.duplicatePercent}% trùng / ${report.stats.uniquePercent}% độc nhất)`,
      `- Tổng số từ: ${report.stats.totalWords} từ (đã kiểm tra ${report.stats.checkedWords} từ)`,
      `- Số câu trùng cần viết lại: ${dupSegments.length}`,
      '',
      ...dupSegments.map((s, idx) => {
        const top = s.matches[0];
        return `${idx + 1}. **[${s.status === 'exact' ? 'Trùng 100%' : `Gần đúng ${Math.round(s.score * 100)}%`}]** "${s.text}"\n   - Nguồn đối chứng: ${top ? `${top.title} (${top.url})` : 'N/A'}`;
      }),
    ];
    await navigator.clipboard.writeText(lines.join('\n'));
    setCopiedMd(true);
    setTimeout(() => setCopiedMd(false), 2000);
  };

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `duplicate-report-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const { stats } = report;

  // Pick up to 5 representative sentences across the article for quick 1-click Cốc Cốc / multi-engine double-check
  const quickCheckSentences = useMemo(() => {
    const eligible = report.segments.filter((s) => s.status !== 'skipped' && s.wordCount >= 8);
    if (eligible.length <= 5) return eligible;
    const step = (eligible.length - 1) / 4;
    const picked: typeof eligible = [];
    for (let i = 0; i < 5; i++) {
      const seg = eligible[Math.round(i * step)];
      if (seg && !picked.some((p) => p.index === seg.index)) {
        picked.push(seg);
      }
    }
    return picked;
  }, [report.segments]);

  return (
    <div className="space-y-5">
      {/* Top KPI Summary */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex flex-wrap items-center gap-6">
            <div>
              <div className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Độ Độc Nhất (Unique)
              </div>
              <div className="text-3xl font-bold text-emerald-600 mt-0.5">
                {stats.uniquePercent}%
              </div>
            </div>
            <div className="h-10 w-px bg-slate-200 hidden sm:block" />
            <div>
              <div className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Trùng Lặp Tổng
              </div>
              <div
                className={`text-3xl font-bold mt-0.5 ${
                  stats.duplicatePercent >= 30
                    ? 'text-rose-600'
                    : stats.duplicatePercent > 10
                      ? 'text-amber-600'
                      : 'text-slate-700'
                }`}
              >
                {stats.duplicatePercent}%
              </div>
            </div>
            <div className="flex flex-col gap-1 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block" />
                <span>
                  Trùng chính xác: <strong>{stats.exactPercent}%</strong> ({stats.exactMatchWords} từ)
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" />
                <span>
                  Trùng gần đúng: <strong>{stats.nearPercent}%</strong> ({stats.nearMatchWords} từ)
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyRewriteList}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {copiedMd ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  Đã copy danh sách sửa
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy câu cần viết lại
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDownloadJson}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" />
              Xuất JSON
            </button>
          </div>
        </div>

        {/* Stacked Progress Bar */}
        <div className="mt-4 h-3 w-full rounded-full bg-slate-100 overflow-hidden flex">
          {stats.exactPercent > 0 && (
            <div
              className="bg-rose-500 h-full transition-all"
              style={{ width: `${stats.exactPercent}%` }}
              title={`Trùng chính xác: ${stats.exactPercent}%`}
            />
          )}
          {stats.nearPercent > 0 && (
            <div
              className="bg-amber-400 h-full transition-all"
              style={{ width: `${stats.nearPercent}%` }}
              title={`Trùng gần đúng: ${stats.nearPercent}%`}
            />
          )}
          <div
            className="bg-emerald-500 h-full flex-1"
            title={`Độc nhất: ${stats.uniquePercent}%`}
          />
        </div>

        {/* Technical Transparency Stats */}
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-500">
          <span>
            Tổng văn bản: <strong className="text-slate-700">{stats.totalWords} từ</strong> ({stats.checkedSentences} câu dài)
          </span>
          {report.mode === 'web' && (
            <span>
              Truy vấn Search: <strong className="text-slate-700">{stats.queriesExecuted}</strong> ({stats.queriesFromCache} từ cache)
            </span>
          )}
          <span>
            Nguồn xác minh thật:{' '}
            <strong className="text-emerald-700">{stats.pagesVerified} nguồn có trùng</strong>
          </span>
          <span>
            Đã lọc bỏ:{' '}
            <strong className="text-slate-700">{stats.pagesFilteredOut} link chết / không khớp</strong>
          </span>
          <span>Thời gian: {(stats.durationMs / 1000).toFixed(1)}s</span>
        </div>

        {/* Multi-engine badges & warnings */}
        {report.mode === 'web' && report.enginesUsed && report.enginesUsed.length > 0 && (
          <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 text-slate-500 font-medium">
              <Globe2 className="w-3.5 h-3.5 text-indigo-600" />
              Đã quét tự động trên:
            </span>
            {report.enginesUsed.map((eng) => {
              const meta = SEARCH_ENGINE_META[eng];
              return (
                <span
                  key={eng}
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11px] font-semibold ${meta.badgeClass}`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                  {meta.label}
                </span>
              );
            })}
          </div>
        )}

        {report.engineWarnings && report.engineWarnings.length > 0 && (
          <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 space-y-1">
            {report.engineWarnings.map((w, i) => (
              <div key={`${w.engine}-${i}`} className="flex items-start gap-2 text-xs text-amber-900">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  <strong>{SEARCH_ENGINE_META[w.engine].label}:</strong> {w.message}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Main Split Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Highlighted Original Text */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-slate-800">
                Nội dung đã phân tích
              </span>
              {highlightSourceId && (
                <button
                  type="button"
                  onClick={() => setHighlightSourceId(null)}
                  className="inline-flex items-center gap-1 rounded-full bg-indigo-100 text-indigo-800 px-2.5 py-0.5 text-xs font-medium hover:bg-indigo-200"
                >
                  Đang lọc 1 nguồn • Bỏ lọc ×
                </button>
              )}
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyDuplicates}
                onChange={(e) => setOnlyDuplicates(e.target.checked)}
                className="accent-indigo-600 rounded"
              />
              <Filter className="w-3.5 h-3.5" />
              Chỉ hiện câu trùng
            </label>
          </div>

          <div className="max-h-[640px] overflow-y-auto">
            <HighlightedText
              originalText={originalText}
              segments={report.segments}
              selectedSentenceIndex={selectedSentenceIndex}
              onSelectSentence={setSelectedSentenceIndex}
              onlyDuplicates={onlyDuplicates}
              highlightSourceId={highlightSourceId}
            />
          </div>

          <div className="px-4 py-2.5 border-t border-slate-100 bg-slate-50 text-xs text-slate-500 flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-rose-200 border border-rose-500 inline-block" />
              Trùng chính xác
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-amber-200 border border-amber-500 inline-block" />
              Trùng gần đúng
            </span>
            <span className="ml-auto italic">
              Bấm vào bất kỳ câu nào để xem đối chứng hoặc kiểm tra chéo trên Cốc Cốc / Bing / Yandex / DDG
            </span>
          </div>
        </div>

        {/* Right: Evidence & Source List */}
        <div className="lg:col-span-5 space-y-4">
          {/* Selected Sentence Evidence Box */}
          {selectedSegment && (
            <div className="rounded-2xl border-2 border-indigo-300 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-indigo-700">
                  Đối chứng câu #{selectedSegment.index + 1}{' '}
                  {selectedSegment.status === 'unique' ? '(Độc nhất)' : ''}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedSentenceIndex(null)}
                  className="text-xs text-slate-400 hover:text-slate-700"
                >
                  Đóng
                </button>
              </div>
              <p className="text-xs bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-700 mb-3">
                “{selectedSegment.text}”
              </p>

              {/* 1-click multi-engine cross-check */}
              <div className="mb-3 rounded-xl border border-slate-200 bg-slate-50/80 p-2.5">
                <div className="text-[11px] font-semibold text-slate-600 mb-1.5 flex items-center gap-1">
                  <Search className="w-3 h-3 text-indigo-600" />
                  Kiểm tra chéo 1-click cụm nguyên văn trên trình duyệt:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_SEARCH_ENGINES.map((eng) => {
                    const meta = SEARCH_ENGINE_META[eng];
                    return (
                      <a
                        key={eng}
                        href={buildEngineBrowserSearchUrl(eng, selectedSegment.text)}
                        target="_blank"
                        rel="noreferrer"
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-semibold hover:opacity-85 transition-opacity ${meta.badgeClass}`}
                      >
                        {meta.label}
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    );
                  })}
                </div>
              </div>

              {selectedSegment.matches.length === 0 ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-xs text-emerald-800">
                  Không tìm thấy nguồn trùng khớp cho câu này trong lần quét tự động. Bạn có thể bấm các nút ở trên để đối chiếu trực tiếp trên Cốc Cốc, Bing, Yandex hoặc DuckDuckGo.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                  {selectedSegment.matches.map((m, i) => (
                    <div
                      key={`${m.sourceId}-${i}`}
                      className="rounded-xl border border-slate-200 p-3 bg-slate-50/50"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 truncate">
                            {m.title}
                          </div>
                          {m.url.startsWith('http') ? (
                            <a
                              href={m.url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] text-indigo-600 hover:underline truncate max-w-full"
                            >
                              <span className="truncate">{m.url}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          ) : (
                            <span className="text-[11px] text-slate-500">{m.url}</span>
                          )}
                        </div>
                        <span
                          className={`shrink-0 px-2 py-0.5 rounded text-[11px] font-semibold ${
                            m.matchType === 'exact'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {m.matchType === 'exact' ? '100%' : `${Math.round(m.similarity * 100)}%`}
                        </span>
                      </div>
                      <div className="mt-2 text-xs text-slate-600 bg-white rounded border border-slate-200/80 p-2 leading-relaxed">
                        <span className="text-[10px] font-semibold uppercase text-slate-400 block mb-0.5">
                          Đoạn trích thực tế trên trang đích:
                        </span>
                        {m.matchedSnippet}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Verified vs Filtered Tabs */}
          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="flex border-b border-slate-200 bg-slate-50/60">
              <button
                type="button"
                onClick={() => setRightTab('verified')}
                className={`flex-1 py-3 px-3 text-xs font-semibold border-b-2 transition-colors flex items-center justify-center gap-1.5 ${
                  rightTab === 'verified'
                    ? 'border-indigo-600 text-indigo-700 bg-white'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Nguồn Trùng ({report.verifiedSources.length})
              </button>
              <button
                type="button"
                onClick={() => setRightTab('filtered')}
                className={`flex-1 py-3 px-3 text-xs font-semibold border-b-2 transition-colors flex items-center justify-center gap-1.5 ${
                  rightTab === 'filtered'
                    ? 'border-indigo-600 text-indigo-700 bg-white'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Link2Off className="w-4 h-4 text-slate-500" />
                Đã Lọc Bỏ ({report.filteredSources.length})
              </button>
            </div>

            <div className="max-h-[540px] overflow-y-auto divide-y divide-slate-100">
              {rightTab === 'verified' ? (
                report.verifiedSources.length === 0 ? (
                  <div className="p-8 text-center">
                    <Sparkles className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                    <div className="text-sm font-semibold text-slate-800">
                      Tuyệt vời! Không phát hiện nguồn trùng lặp nào.
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Tất cả các trang tìm được đều không chứa nội dung trùng khớp thực tế.
                    </p>
                  </div>
                ) : (
                  report.verifiedSources.map((src) => {
                    const isFocused = highlightSourceId === src.sourceId;
                    return (
                      <div
                        key={src.sourceId}
                        className={`p-4 transition-colors ${
                          isFocused ? 'bg-indigo-50/50' : 'hover:bg-slate-50/70'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h4 className="text-sm font-semibold text-slate-900 line-clamp-2">
                              {src.title}
                            </h4>
                            {src.url.startsWith('http') ? (
                              <a
                                href={src.url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-xs text-indigo-600 hover:underline mt-0.5 max-w-full"
                              >
                                <span className="truncate">{src.url}</span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                            ) : (
                              <span className="text-xs text-slate-500 block mt-0.5">
                                Tài liệu nội bộ
                              </span>
                            )}
                          </div>
                          <span className="shrink-0 inline-flex items-center px-2.5 py-1 rounded-lg bg-rose-100 text-rose-800 text-xs font-bold">
                            {src.duplicatePercent}%
                          </span>
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-medium bg-emerald-50 px-1.5 py-0.5 rounded">
                            HTTP {src.httpStatus} Verified
                          </span>
                          {src.foundByEngines &&
                            src.foundByEngines.map((eng) => {
                              const meta = SEARCH_ENGINE_META[eng];
                              return (
                                <span
                                  key={eng}
                                  className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-semibold ${meta.badgeClass}`}
                                >
                                  {meta.shortLabel}
                                </span>
                              );
                            })}
                          <span>• {src.matchedWords} từ trùng</span>
                          <span>
                            • {src.exactSentenceCount} câu 100%, {src.nearSentenceCount} gần đúng
                          </span>
                          {src.fromCache && <span>• Cache</span>}
                        </div>

                        {src.snippetSamples[0] && (
                          <p className="mt-2 text-xs text-slate-600 bg-slate-50 border border-slate-200/70 rounded-lg p-2 line-clamp-3">
                            “{src.snippetSamples[0]}”
                          </p>
                        )}

                        <div className="mt-2.5 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setHighlightSourceId(isFocused ? null : src.sourceId);
                              if (!isFocused && src.matchedSentences.length > 0) {
                                setSelectedSentenceIndex(src.matchedSentences[0]);
                              }
                            }}
                            className={`text-xs font-medium px-2.5 py-1 rounded-md border transition-colors ${
                              isFocused
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {isFocused ? 'Đang lọc nguồn này' : 'Highlight câu thuộc nguồn này'}
                          </button>
                        </div>
                      </div>
                    );
                  })
                )
              ) : report.filteredSources.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  Không có URL nào bị lọc bỏ.
                </div>
              ) : (
                report.filteredSources.map((f, idx) => (
                  <div key={`${f.url}-${idx}`} className="p-3.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-medium text-slate-800 line-clamp-1">
                        {f.title || f.url}
                      </span>
                      <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                        {f.reason === 'blocked' ? (
                          <ShieldAlert className="w-3 h-3 text-amber-600" />
                        ) : (
                          <AlertTriangle className="w-3 h-3 text-slate-500" />
                        )}
                        {REASON_LABELS[f.reason]}
                      </span>
                    </div>
                    <a
                      href={f.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] text-slate-400 hover:text-indigo-600 truncate block mt-0.5"
                    >
                      {f.url}
                    </a>
                    <p className="text-[11px] text-slate-500 mt-1">{f.detail}</p>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* 1-Click Quick Cross-Check Panel (Cốc Cốc + Multi-Engine) */}
          {report.mode === 'web' && quickCheckSentences.length > 0 && (
            <div className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-xs space-y-3">
              <div>
                <h4 className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                  <Globe2 className="w-4 h-4 text-emerald-600" />
                  Kiểm tra chéo nhanh 1-click trên Cốc Cốc & Đa công cụ
                </h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  5 câu tiêu biểu rải đều bài viết — bấm mở trực tiếp trên trình duyệt (100% miễn phí, không tốn API quota).
                </p>
              </div>
              <div className="space-y-2.5">
                {quickCheckSentences.map((seg) => (
                  <div
                    key={seg.index}
                    className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 space-y-2"
                  >
                    <p className="text-xs text-slate-700 line-clamp-2">
                      <span className="font-semibold text-slate-500 mr-1">#{seg.index + 1}</span>
                      “{seg.text}”
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {(['coccoc', 'bing', 'yandex', 'duckduckgo', 'google'] as const).map((eng) => {
                        const meta = SEARCH_ENGINE_META[eng];
                        return (
                          <a
                            key={eng}
                            href={buildEngineBrowserSearchUrl(eng, seg.text)}
                            target="_blank"
                            rel="noreferrer"
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium hover:opacity-85 ${meta.badgeClass}`}
                          >
                            {meta.label}
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
