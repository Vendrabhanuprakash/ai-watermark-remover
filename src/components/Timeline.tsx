import React, {useRef} from 'react';
import {clamp, formatTimecode} from '../lib/format';
import type {MaskRegion} from '../types';

interface TimelineProps {
  duration: number;
  currentTime: number;
  masks: MaskRegion[];
  selectedMaskId: string | null;
  onSeek: (t: number) => void;
  onSelectMask: (id: string) => void;
  onUpdateMask: (id: string, patch: Partial<MaskRegion>) => void;
}

export function Timeline({
  duration,
  currentTime,
  masks,
  selectedMaskId,
  onSeek,
  onSelectMask,
  onUpdateMask,
}: TimelineProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const safeDuration = Math.max(0.1, duration || 0.1);

  const clientXToTime = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    return clamp((clientX - rect.left) / rect.width, 0, 1) * safeDuration;
  };

  const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    onSeek(clientXToTime(e.clientX));
  };

  const handleTrackPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.buttons !== 1) return;
    onSeek(clientXToTime(e.clientX));
  };

  const startRangeDrag = (
    e: React.PointerEvent<HTMLDivElement>,
    mask: MaskRegion,
    edge: 'start' | 'end' | 'body',
  ) => {
    e.stopPropagation();
    onSelectMask(mask.id);
    const startClientX = e.clientX;
    const origStart = mask.startSec;
    const origEnd = mask.endSec;
    const width = trackRef.current?.getBoundingClientRect().width || 1;

    const onMove = (ev: PointerEvent) => {
      const dt = ((ev.clientX - startClientX) / width) * safeDuration;
      if (edge === 'start') {
        onUpdateMask(mask.id, {
          startSec: Number(clamp(origStart + dt, 0, origEnd - 0.1).toFixed(1)),
        });
      } else if (edge === 'end') {
        onUpdateMask(mask.id, {
          endSec: Number(clamp(origEnd + dt, origStart + 0.1, safeDuration).toFixed(1)),
        });
      } else {
        const span = origEnd - origStart;
        const nextStart = clamp(origStart + dt, 0, Math.max(0, safeDuration - span));
        onUpdateMask(mask.id, {
          startSec: Number(nextStart.toFixed(1)),
          endSec: Number((nextStart + span).toFixed(1)),
        });
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const playheadPct = clamp((currentTime / safeDuration) * 100, 0, 100);
  const ticks = [0, 0.25, 0.5, 0.75, 1];

  return (
    <div className="px-4 lg:px-6 py-3 bg-[#0E131B] border-t border-slate-800/80 select-none">
      {/* Ruler */}
      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 mb-1.5">
        {ticks.map((frac) => (
          <span key={frac}>{formatTimecode(safeDuration * frac)}</span>
        ))}
      </div>

      {/* Main Scrubbing Track & Mask Range Bars */}
      <div
        ref={trackRef}
        onPointerDown={handleTrackPointerDown}
        onPointerMove={handleTrackPointerMove}
        className="relative rounded-md bg-[#161D29] border border-slate-800/90 py-2 px-0 cursor-ew-resize overflow-hidden"
        style={{minHeight: masks.length > 0 ? Math.max(54, masks.length * 26 + 18) : 46}}
      >
        {/* Subtle vertical guide lines */}
        {ticks.slice(1, -1).map((frac) => (
          <div
            key={frac}
            style={{left: `${frac * 100}%`}}
            className="absolute top-0 bottom-0 w-px bg-slate-800/70 pointer-events-none"
          />
        ))}

        {/* Mask timing tracks */}
        {masks.length === 0 ? (
          <div className="flex h-full min-h-[30px] items-center justify-center text-xs text-slate-500 pointer-events-none">
            Drag a box on the video above to create a timed watermark mask
          </div>
        ) : (
          <div className="flex flex-col gap-1.5 relative z-10">
            {masks.map((m, idx) => {
              const leftPct = clamp((m.startSec / safeDuration) * 100, 0, 100);
              const rightPct = clamp((m.endSec / safeDuration) * 100, leftPct, 100);
              const widthPct = Math.max(2, rightPct - leftPct);
              const isSelected = m.id === selectedMaskId;

              return (
                <div key={m.id} className="relative h-5 w-full">
                  <div
                    onPointerDown={(e) => startRangeDrag(e, m, 'body')}
                    style={{left: `${leftPct}%`, width: `${widthPct}%`}}
                    className={`absolute top-0 bottom-0 rounded flex items-center justify-between px-2 text-[11px] font-mono cursor-grab active:cursor-grabbing transition-colors ${
                      !m.enabled
                        ? 'bg-slate-700/30 text-slate-500 border border-slate-700/50'
                        : isSelected
                          ? 'bg-[#38BDF8]/30 text-[#E0F2FE] border border-[#38BDF8]'
                          : 'bg-[#38BDF8]/15 text-[#BAE6FD] border border-[#38BDF8]/40 hover:bg-[#38BDF8]/25'
                    }`}
                  >
                    <div
                      onPointerDown={(e) => startRangeDrag(e, m, 'start')}
                      title="Trim start time"
                      className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize rounded-l hover:bg-[#38BDF8]"
                    />
                    <span className="truncate mx-1.5 pointer-events-none">
                      {idx + 1}. {m.label}
                    </span>
                    <div
                      onPointerDown={(e) => startRangeDrag(e, m, 'end')}
                      title="Trim end time"
                      className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize rounded-r hover:bg-[#38BDF8]"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Playhead */}
        <div
          style={{left: `${playheadPct}%`}}
          className="absolute top-0 bottom-0 w-0.5 bg-[#38BDF8] pointer-events-none z-20"
        >
          <div className="w-2.5 h-2.5 -ml-[4px] bg-[#38BDF8] rotate-45 -mt-1.5 rounded-[1px]" />
        </div>
      </div>
    </div>
  );
}
