'use client';

import React from 'react';
import type { SentenceSegment } from '@/lib/types';

interface HighlightedTextProps {
  originalText: string;
  segments: SentenceSegment[];
  selectedSentenceIndex: number | null;
  onSelectSentence: (index: number | null) => void;
  onlyDuplicates?: boolean;
  highlightSourceId?: string | null;
}

export function HighlightedText({
  originalText,
  segments,
  selectedSentenceIndex,
  onSelectSentence,
  onlyDuplicates = false,
  highlightSourceId = null,
}: HighlightedTextProps) {
  if (onlyDuplicates) {
    const dupSegments = segments.filter((s) => {
      if (s.status !== 'exact' && s.status !== 'near') return false;
      if (highlightSourceId) {
        return s.matches.some((m) => m.sourceId === highlightSourceId);
      }
      return true;
    });

    if (dupSegments.length === 0) {
      return (
        <div className="p-6 text-center text-sm text-slate-500">
          Không có câu nào bị trùng lặp theo bộ lọc hiện tại.
        </div>
      );
    }

    return (
      <div className="space-y-3 p-4">
        {dupSegments.map((seg) => {
          const isSelected = selectedSentenceIndex === seg.index;
          const isExact = seg.status === 'exact';
          return (
            <button
              key={seg.index}
              type="button"
              onClick={() => onSelectSentence(isSelected ? null : seg.index)}
              className={`w-full text-left rounded-lg border p-3 transition-all ${
                isSelected
                  ? 'ring-2 ring-indigo-500 border-indigo-400 bg-indigo-50/40'
                  : isExact
                    ? 'border-rose-200 bg-rose-50/70 hover:bg-rose-100/70'
                    : 'border-amber-200 bg-amber-50/70 hover:bg-amber-100/70'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                    isExact ? 'bg-rose-600 text-white' : 'bg-amber-500 text-white'
                  }`}
                >
                  {isExact ? 'Trùng 100%' : `Gần đúng ${Math.round(seg.score * 100)}%`}
                </span>
                <span className="text-xs text-slate-500">
                  {seg.wordCount} từ • {seg.matches.length} nguồn khớp
                </span>
              </div>
              <p className="text-sm leading-relaxed text-slate-800">{seg.text}</p>
            </button>
          );
        })}
      </div>
    );
  }

  // Render full original text preserving exact whitespace and newlines
  const nodes: React.ReactNode[] = [];
  let cursor = 0;

  for (const seg of segments) {
    if (seg.startOffset > cursor) {
      nodes.push(
        <span key={`gap-${cursor}`}>{originalText.slice(cursor, seg.startOffset)}</span>
      );
    }

    const slice = originalText.slice(seg.startOffset, seg.endOffset);
    const matchesFilter =
      !highlightSourceId || seg.matches.some((m) => m.sourceId === highlightSourceId);

    const isDup = (seg.status === 'exact' || seg.status === 'near') && matchesFilter;
    const isSelected = selectedSentenceIndex === seg.index;

    if (!isDup) {
      if (seg.status === 'unique') {
        nodes.push(
          <span
            key={`seg-${seg.index}`}
            role="button"
            tabIndex={0}
            onClick={() => onSelectSentence(isSelected ? null : seg.index)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectSentence(isSelected ? null : seg.index);
              }
            }}
            title="Câu độc nhất — Bấm để đối chiếu nhanh trên Google, Bing, Yandex, DuckDuckGo & Cốc Cốc"
            className={`cursor-pointer rounded-sm transition-colors text-slate-800 hover:bg-slate-100 ${
              isSelected ? 'bg-indigo-50 ring-2 ring-indigo-500 ring-offset-1 px-0.5' : ''
            }`}
          >
            {slice}
          </span>
        );
      } else {
        nodes.push(
          <span key={`seg-${seg.index}`} className="text-slate-500">
            {slice}
          </span>
        );
      }
    } else {
      const isExact = seg.status === 'exact';
      const baseClasses = isExact
        ? 'bg-rose-100/90 text-rose-950 border-b-2 border-rose-500 hover:bg-rose-200/80'
        : 'bg-amber-100/90 text-amber-950 border-b-2 border-amber-500 hover:bg-amber-200/80';

      nodes.push(
        <span
          key={`seg-${seg.index}`}
          role="button"
          tabIndex={0}
          onClick={() => onSelectSentence(isSelected ? null : seg.index)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelectSentence(isSelected ? null : seg.index);
            }
          }}
          title={`${isExact ? 'Trùng chính xác' : `Trùng ~${Math.round(seg.score * 100)}%`} (${seg.matches.length} nguồn) — Bấm để xem trích đoạn đối chứng`}
          className={`cursor-pointer rounded-sm px-0.5 py-0.5 transition-colors ${baseClasses} ${
            isSelected ? 'ring-2 ring-indigo-600 ring-offset-1' : ''
          }`}
        >
          {slice}
        </span>
      );
    }

    cursor = seg.endOffset;
  }

  if (cursor < originalText.length) {
    nodes.push(<span key="tail">{originalText.slice(cursor)}</span>);
  }

  return (
    <div className="p-5 text-[15px] leading-7 whitespace-pre-wrap break-words text-slate-800">
      {nodes}
    </div>
  );
}
