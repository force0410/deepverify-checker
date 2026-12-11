'use client';

import React, { useState } from 'react';
import { ArrowLeftRight, Globe, Loader2 } from 'lucide-react';
import type { PairCompareResult } from '@/lib/types';
import { HighlightedText } from './HighlightedText';

interface PairCompareTabProps {
  nearMatchThreshold: number;
}

export function PairCompareTab({ nearMatchThreshold }: PairCompareTabProps) {
  const [textA, setTextA] = useState('');
  const [textB, setTextB] = useState('');
  const [urlA, setUrlA] = useState('');
  const [urlB, setUrlB] = useState('');
  const [loadingUrl, setLoadingUrl] = useState<'A' | 'B' | null>(null);
  const [comparing, setComparing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PairCompareResult | null>(null);
  const [selA, setSelA] = useState<number | null>(null);
  const [selB, setSelB] = useState<number | null>(null);

  const handleLoadUrl = async (side: 'A' | 'B') => {
    const targetUrl = side === 'A' ? urlA.trim() : urlB.trim();
    if (!targetUrl) return;
    setError(null);
    setLoadingUrl(side);
    try {
      const res = await fetch('/api/extract-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: targetUrl }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không tải được URL');
      if (side === 'A') setTextA(data.content);
      else setTextB(data.content);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi tải URL');
    } finally {
      setLoadingUrl(null);
    }
  };

  const handleCompare = async () => {
    setError(null);
    setComparing(true);
    try {
      const res = await fetch('/api/compare-pair', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          textA,
          textB,
          nearMatchThreshold,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Lỗi so sánh');
      setResult(data);
      setSelA(null);
      setSelB(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi so sánh');
    } finally {
      setComparing(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Side A */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-800">Văn bản A (Bài gốc / Bài mới)</span>
            <span className="text-xs text-slate-500">
              {textA.trim() ? textA.trim().split(/\s+/).length : 0} từ
            </span>
          </div>
          <div className="flex gap-2">
            <input
              type="url"
              value={urlA}
              onChange={(e) => setUrlA(e.target.value)}
              placeholder="Hoặc dán URL bài A để lấy nội dung..."
              className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => handleLoadUrl('A')}
              disabled={loadingUrl === 'A' || !urlA.trim()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              {loadingUrl === 'A' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Globe className="w-3.5 h-3.5" />}
              Tải URL
            </button>
          </div>
          <textarea
            value={textA}
            onChange={(e) => setTextA(e.target.value)}
            rows={10}
            placeholder="Dán nội dung văn bản A tại đây (không giới hạn độ dài)..."
            className="w-full rounded-xl border border-slate-200 p-3 text-sm leading-relaxed focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>

        {/* Side B */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-800">Văn bản B (Bài đối chiếu)</span>
            <span className="text-xs text-slate-500">
              {textB.trim() ? textB.trim().split(/\s+/).length : 0} từ
            </span>
          </div>
          <div className="flex gap-2">
            <input
              type="url"
              value={urlB}
              onChange={(e) => setUrlB(e.target.value)}
              placeholder="Hoặc dán URL bài B để lấy nội dung..."
              className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => handleLoadUrl('B')}
              disabled={loadingUrl === 'B' || !urlB.trim()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              {loadingUrl === 'B' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Globe className="w-3.5 h-3.5" />}
              Tải URL
            </button>
          </div>
          <textarea
            value={textB}
            onChange={(e) => setTextB(e.target.value)}
            rows={10}
            placeholder="Dán nội dung văn bản B tại đây..."
            className="w-full rounded-xl border border-slate-200 p-3 text-sm leading-relaxed focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="flex justify-center">
        <button
          type="button"
          onClick={handleCompare}
          disabled={comparing}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
        >
          {comparing ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <ArrowLeftRight className="w-4 h-4" />
          )}
          So sánh đối chiếu 2 văn bản (100% Free)
        </button>
      </div>

      {result && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-800">Kết quả trên Văn bản A</span>
              <span className="text-sm font-bold text-rose-600">
                Trùng {result.similarityPercentA}% ({result.matchedWordsA}/{result.totalWordsA} từ)
              </span>
            </div>
            <div className="max-h-[500px] overflow-y-auto">
              <HighlightedText
                originalText={textA}
                segments={result.segmentsA}
                selectedSentenceIndex={selA}
                onSelectSentence={setSelA}
              />
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-800">Kết quả trên Văn bản B</span>
              <span className="text-sm font-bold text-rose-600">
                Trùng {result.similarityPercentB}% ({result.matchedWordsB}/{result.totalWordsB} từ)
              </span>
            </div>
            <div className="max-h-[500px] overflow-y-auto">
              <HighlightedText
                originalText={textB}
                segments={result.segmentsB}
                selectedSentenceIndex={selB}
                onSelectSentence={setSelB}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
