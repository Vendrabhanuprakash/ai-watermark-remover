import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  Columns2,
  Eye,
  Image as ImageIcon,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {clamp, formatTimecode} from '../lib/format';
import {applyMaskInpaint} from '../lib/inpaint';
import type {InpaintMethod, MaskRegion, MediaType, VideoMeta} from '../types';

interface VideoStageProps {
  mediaUrl: string | null;
  mediaType: MediaType;
  videoMeta: VideoMeta | null;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  imageRef: React.RefObject<HTMLImageElement | null>;
  masks: MaskRegion[];
  selectedMaskId: string | null;
  currentTime: number;
  isPlaying: boolean;
  isMuted: boolean;
  previewEnabled: boolean;
  splitCompare: boolean;
  method: InpaintMethod;
  radius: number;
  isLoadingSample: boolean;
  onSelectMask: (id: string | null) => void;
  onCreateMask: (rect: {x: number; y: number; w: number; h: number}) => void;
  onUpdateMask: (id: string, patch: Partial<MaskRegion>) => void;
  onTimeChange: (t: number) => void;
  onTogglePlay: () => void;
  onToggleMute: () => void;
  onTogglePreview: () => void;
  onToggleSplitCompare: () => void;
  onStepFrame: (delta: number) => void;
  onEnded: () => void;
  onMetadataLoaded: (meta: {width: number; height: number; duration: number}) => void;
  onFileSelected: (file: File) => void;
  onLoadSampleVideo: () => void;
  onLoadSamplePhoto: () => void;
}

type DragMode =
  | {type: 'draw'; startX: number; startY: number; curX: number; curY: number}
  | {type: 'move'; id: string; startX: number; startY: number; orig: MaskRegion}
  | {
      type: 'resize';
      id: string;
      handle: 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
      startX: number;
      startY: number;
      orig: MaskRegion;
    }
  | {type: 'split'};

const HANDLES: Array<{key: 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'; cursor: string}> = [
  {key: 'nw', cursor: 'nwse-resize'},
  {key: 'n', cursor: 'ns-resize'},
  {key: 'ne', cursor: 'nesw-resize'},
  {key: 'e', cursor: 'ew-resize'},
  {key: 'se', cursor: 'nwse-resize'},
  {key: 's', cursor: 'ns-resize'},
  {key: 'sw', cursor: 'nesw-resize'},
  {key: 'w', cursor: 'ew-resize'},
];

function getHandlePos(
  m: MaskRegion,
  key: 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w',
): {x: number; y: number} {
  const cx = m.x + m.w / 2;
  const cy = m.y + m.h / 2;
  switch (key) {
    case 'nw':
      return {x: m.x, y: m.y};
    case 'n':
      return {x: cx, y: m.y};
    case 'ne':
      return {x: m.x + m.w, y: m.y};
    case 'e':
      return {x: m.x + m.w, y: cy};
    case 'se':
      return {x: m.x + m.w, y: m.y + m.h};
    case 's':
      return {x: cx, y: m.y + m.h};
    case 'sw':
      return {x: m.x, y: m.y + m.h};
    case 'w':
      return {x: m.x, y: cy};
  }
}

export function VideoStage({
  mediaUrl,
  mediaType,
  videoMeta,
  videoRef,
  imageRef,
  masks,
  selectedMaskId,
  currentTime,
  isPlaying,
  isMuted,
  previewEnabled,
  splitCompare,
  method,
  radius,
  isLoadingSample,
  onSelectMask,
  onCreateMask,
  onUpdateMask,
  onTimeChange,
  onTogglePlay,
  onToggleMute,
  onTogglePreview,
  onToggleSplitCompare,
  onStepFrame,
  onEnded,
  onMetadataLoaded,
  onFileSelected,
  onLoadSampleVideo,
  onLoadSamplePhoto,
}: VideoStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const offscreenRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragRef = useRef<DragMode | null>(null);

  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [drawDraft, setDrawDraft] = useState<{x: number; y: number; w: number; h: number} | null>(
    null,
  );
  const [splitPos, setSplitPos] = useState(0.5);
  const [hoverCursor, setHoverCursor] = useState<string>('crosshair');

  const isImage = mediaType === 'image';

  const renderCanvasFrame = useCallback(() => {
    const canvas = canvasRef.current;
    const source = isImage ? imageRef.current : videoRef.current;
    if (!source || !canvas) return;

    const vw = source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
    const vh = source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
    if (vw <= 0 || vh <= 0) return;

    if (canvas.width !== vw || canvas.height !== vh) {
      canvas.width = vw;
      canvas.height = vh;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const t = source instanceof HTMLVideoElement ? source.currentTime : 0;

    if (previewEnabled && splitCompare) {
      ctx.drawImage(source, 0, 0, vw, vh);

      let off = offscreenRef.current;
      if (!off) {
        off = document.createElement('canvas');
        offscreenRef.current = off;
      }
      if (off.width !== vw || off.height !== vh) {
        off.width = vw;
        off.height = vh;
      }
      const octx = off.getContext('2d');
      if (octx) {
        octx.drawImage(source, 0, 0, vw, vh);
        applyMaskInpaint(octx, source, masks, t, method, radius, isImage);
        const sx = Math.round(clamp(splitPos, 0.02, 0.98) * vw);
        ctx.save();
        ctx.beginPath();
        ctx.rect(sx, 0, vw - sx, vh);
        ctx.clip();
        ctx.drawImage(off, 0, 0);
        ctx.restore();

        const lw = Math.max(2, vw / 640);
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx, vh);
        ctx.stroke();

        const fontSize = Math.max(12, Math.round(vw / 75));
        ctx.font = `600 ${fontSize}px "JetBrains Mono", monospace`;
        ctx.fillStyle = 'rgba(11, 14, 20, 0.72)';
        const pad = Math.round(fontSize * 0.6);
        const leftLabel = 'Original';
        const rightLabel = 'Cleaned';
        const lwText = ctx.measureText(leftLabel).width;
        const rwText = ctx.measureText(rightLabel).width;
        ctx.fillRect(14, 14, lwText + pad * 2, fontSize + pad * 1.4);
        ctx.fillRect(vw - rwText - pad * 2 - 14, 14, rwText + pad * 2, fontSize + pad * 1.4);
        ctx.fillStyle = '#E2E8F0';
        ctx.fillText(leftLabel, 14 + pad, 14 + fontSize + pad * 0.15);
        ctx.fillStyle = '#7DD3FC';
        ctx.fillText(rightLabel, vw - rwText - pad - 14, 14 + fontSize + pad * 0.15);
      }
    } else {
      ctx.drawImage(source, 0, 0, vw, vh);
      if (previewEnabled) {
        applyMaskInpaint(ctx, source, masks, t, method, radius, isImage);
      }
    }

    // Draw interactive bounding boxes
    const strokeUnit = Math.max(1.5, vw / 520);
    masks.forEach((m, index) => {
      if (!m.enabled) return;
      const isSelected = m.id === selectedMaskId;
      const isActiveAtTime = isImage || (t >= m.startSec - 0.02 && t <= m.endSec + 0.02);

      ctx.save();
      if (!isActiveAtTime) {
        ctx.setLineDash([strokeUnit * 4, strokeUnit * 3]);
        ctx.strokeStyle = isSelected ? 'rgba(56, 189, 248, 0.55)' : 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = strokeUnit;
        ctx.strokeRect(m.x, m.y, m.w, m.h);
      } else {
        if (!previewEnabled) {
          ctx.fillStyle = isSelected ? 'rgba(56, 189, 248, 0.2)' : 'rgba(56, 189, 248, 0.1)';
          ctx.fillRect(m.x, m.y, m.w, m.h);
        } else if (isSelected) {
          ctx.setLineDash([strokeUnit * 4, strokeUnit * 3]);
        }
        ctx.strokeStyle = isSelected ? '#38BDF8' : 'rgba(125, 211, 252, 0.65)';
        ctx.lineWidth = isSelected ? strokeUnit * 1.4 : strokeUnit;
        ctx.strokeRect(m.x, m.y, m.w, m.h);
      }

      if (!previewEnabled || isSelected) {
        const fontSize = Math.max(11, Math.round(vw / 88));
        ctx.setLineDash([]);
        ctx.font = `500 ${fontSize}px "JetBrains Mono", monospace`;
        const text = `${index + 1} · ${Math.round(m.w)}×${Math.round(m.h)}`;
        const tw = ctx.measureText(text).width;
        const th = fontSize + 8;
        const lx = clamp(m.x, 4, vw - tw - 16);
        const ly = m.y > th + 6 ? m.y - th - 4 : m.y + 4;
        ctx.fillStyle = isSelected ? '#38BDF8' : 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(lx, ly, tw + 12, th);
        ctx.fillStyle = isSelected ? '#082F49' : '#E2E8F0';
        ctx.fillText(text, lx + 6, ly + fontSize + 1);
      }

      if (isSelected) {
        ctx.setLineDash([]);
        const hs = Math.max(6, Math.round(vw / 140));
        HANDLES.forEach(({key}) => {
          const p = getHandlePos(m, key);
          ctx.fillStyle = '#0B0E14';
          ctx.fillRect(p.x - hs / 2, p.y - hs / 2, hs, hs);
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = Math.max(1.5, strokeUnit * 0.9);
          ctx.strokeRect(p.x - hs / 2, p.y - hs / 2, hs, hs);
        });
      }
      ctx.restore();
    });

    if (drawDraft && drawDraft.w > 2 && drawDraft.h > 2) {
      ctx.save();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = strokeUnit * 1.5;
      ctx.fillRect(drawDraft.x, drawDraft.y, drawDraft.w, drawDraft.h);
      ctx.strokeRect(drawDraft.x, drawDraft.y, drawDraft.w, drawDraft.h);
      ctx.restore();
    }
  }, [drawDraft, imageRef, isImage, masks, method, previewEnabled, radius, selectedMaskId, splitCompare, splitPos, videoRef]);

  useEffect(() => {
    renderCanvasFrame();
    if (!isPlaying || isImage) return;

    let rafId = 0;
    const tick = () => {
      const video = videoRef.current;
      if (video) onTimeChange(video.currentTime);
      renderCanvasFrame();
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isImage, isPlaying, onTimeChange, renderCanvasFrame, videoRef]);

  useEffect(() => {
    renderCanvasFrame();
  }, [
    currentTime,
    masks,
    method,
    radius,
    previewEnabled,
    splitCompare,
    splitPos,
    selectedMaskId,
    drawDraft,
    mediaUrl,
    renderCanvasFrame,
  ]);

  const toMediaCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return {x: 0, y: 0};
    const rect = canvas.getBoundingClientRect();
    return {
      x: clamp(((e.clientX - rect.left) / rect.width) * canvas.width, 0, canvas.width),
      y: clamp(((e.clientY - rect.top) / rect.height) * canvas.height, 0, canvas.height),
    };
  };

  const findHit = (
    px: number,
    py: number,
  ):
    | {kind: 'split'}
    | {kind: 'resize'; mask: MaskRegion; handle: 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'; cursor: string}
    | {kind: 'move'; mask: MaskRegion}
    | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const hitRadius = Math.max(12, canvas.width / 70);

    if (previewEnabled && splitCompare) {
      const sx = clamp(splitPos, 0.02, 0.98) * canvas.width;
      if (Math.abs(px - sx) <= hitRadius) {
        return {kind: 'split'};
      }
    }

    const selected = masks.find((m) => m.id === selectedMaskId && m.enabled);
    if (selected) {
      for (const h of HANDLES) {
        const hp = getHandlePos(selected, h.key);
        if (Math.abs(px - hp.x) <= hitRadius && Math.abs(py - hp.y) <= hitRadius) {
          return {kind: 'resize', mask: selected, handle: h.key, cursor: h.cursor};
        }
      }
    }

    for (let i = masks.length - 1; i >= 0; i--) {
      const m = masks[i];
      if (!m.enabled) continue;
      if (px >= m.x && px <= m.x + m.w && py >= m.y && py <= m.y + m.h) {
        return {kind: 'move', mask: m};
      }
    }

    return null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!mediaUrl || !canvasRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = toMediaCoords(e);
    const hit = findHit(p.x, p.y);

    if (hit?.kind === 'split') {
      dragRef.current = {type: 'split'};
      return;
    }

    if (hit?.kind === 'resize') {
      dragRef.current = {
        type: 'resize',
        id: hit.mask.id,
        handle: hit.handle,
        startX: p.x,
        startY: p.y,
        orig: {...hit.mask},
      };
      return;
    }

    if (hit?.kind === 'move') {
      onSelectMask(hit.mask.id);
      dragRef.current = {
        type: 'move',
        id: hit.mask.id,
        startX: p.x,
        startY: p.y,
        orig: {...hit.mask},
      };
      return;
    }

    dragRef.current = {type: 'draw', startX: p.x, startY: p.y, curX: p.x, curY: p.y};
    setDrawDraft({x: p.x, y: p.y, w: 0, h: 0});
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const p = toMediaCoords(e);
    const drag = dragRef.current;

    if (!drag) {
      const hit = findHit(p.x, p.y);
      if (hit?.kind === 'split') setHoverCursor('ew-resize');
      else if (hit?.kind === 'resize') setHoverCursor(hit.cursor);
      else if (hit?.kind === 'move') setHoverCursor('move');
      else setHoverCursor('crosshair');
      return;
    }

    if (drag.type === 'split') {
      setSplitPos(clamp(p.x / canvas.width, 0.04, 0.96));
      return;
    }

    if (drag.type === 'draw') {
      drag.curX = p.x;
      drag.curY = p.y;
      setDrawDraft({
        x: Math.min(drag.startX, p.x),
        y: Math.min(drag.startY, p.y),
        w: Math.abs(p.x - drag.startX),
        h: Math.abs(p.y - drag.startY),
      });
      return;
    }

    if (drag.type === 'move') {
      const dx = p.x - drag.startX;
      const dy = p.y - drag.startY;
      onUpdateMask(drag.id, {
        x: Math.round(clamp(drag.orig.x + dx, 1, canvas.width - drag.orig.w - 1)),
        y: Math.round(clamp(drag.orig.y + dy, 1, canvas.height - drag.orig.h - 1)),
      });
      return;
    }

    if (drag.type === 'resize') {
      const {orig, handle} = drag;
      let left = orig.x;
      let top = orig.y;
      let right = orig.x + orig.w;
      let bottom = orig.y + orig.h;
      const minSize = 12;

      if (handle.includes('w')) left = clamp(p.x, 1, right - minSize);
      if (handle.includes('e')) right = clamp(p.x, left + minSize, canvas.width - 1);
      if (handle.includes('n')) top = clamp(p.y, 1, bottom - minSize);
      if (handle.includes('s')) bottom = clamp(p.y, top + minSize, canvas.height - 1);

      onUpdateMask(drag.id, {
        x: Math.round(left),
        y: Math.round(top),
        w: Math.round(right - left),
        h: Math.round(bottom - top),
      });
    }
  };

  const handlePointerUp = () => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (drag?.type === 'draw') {
      const x = Math.round(Math.min(drag.startX, drag.curX));
      const y = Math.round(Math.min(drag.startY, drag.curY));
      const w = Math.round(Math.abs(drag.curX - drag.startX));
      const h = Math.round(Math.abs(drag.curY - drag.startY));
      setDrawDraft(null);
      if (w >= 8 && h >= 8) {
        onCreateMask({x, y, w, h});
      }
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file && (file.type.startsWith('video/') || file.type.startsWith('image/'))) {
      onFileSelected(file);
    }
  };

  if (!mediaUrl) {
    return (
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDraggingFile(true);
        }}
        onDragLeave={() => setIsDraggingFile(false)}
        onDrop={handleDrop}
        className={`flex-1 flex flex-col items-center justify-center px-6 py-12 min-h-[460px] transition-colors ${
          isDraggingFile ? 'bg-[#38BDF8]/10' : 'bg-[#0B0E14]'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,video/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onFileSelected(file);
            e.target.value = '';
          }}
        />

        <div
          className={`w-full max-w-xl rounded-xl border border-dashed px-8 py-14 text-center transition-colors ${
            isDraggingFile ? 'border-[#38BDF8] bg-[#11161F]' : 'border-slate-700/80 bg-[#11161F]/70'
          }`}
        >
          <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-lg bg-[#18202D] text-[#38BDF8]">
            <ImageIcon className="h-6 w-6" />
          </div>

          <h1 className="text-2xl font-semibold tracking-tight text-slate-100">
            Drop a photo or video to hide logos
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-400 max-w-md mx-auto">
            1. Upload any photo or video &nbsp;→&nbsp; 2. Drag a box over the logo &nbsp;→&nbsp; 3.
            Click Remove Logo. Everything runs in your browser—no uploads required.
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#38BDF8] px-5 py-2.5 text-sm font-semibold text-[#082F49] transition-colors hover:bg-[#7DD3FC] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="h-4 w-4" />
              Choose Photo or Video
            </button>
            <button
              type="button"
              disabled={isLoadingSample}
              onClick={onLoadSamplePhoto}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#18202D] px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-slate-500 hover:bg-[#1E293B] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Try Sample Photo
            </button>
            <button
              type="button"
              disabled={isLoadingSample}
              onClick={onLoadSampleVideo}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#18202D] px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-slate-500 hover:bg-[#1E293B] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isLoadingSample ? 'Preparing...' : 'Try Sample Video'}
            </button>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-xs text-slate-500 font-mono">
            <span>JPG / PNG / WebP / BMP</span>
            <span aria-hidden="true">·</span>
            <span>MP4 / MOV / WebM / MKV</span>
            <span aria-hidden="true">·</span>
            <span>Zero Watermark Added</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-[#0B0E14]">
      {/* Main Canvas Stage */}
      <div className="relative flex-1 flex items-center justify-center p-4 lg:p-6 min-h-[340px] overflow-hidden">
        <div className="relative max-w-full max-h-full inline-flex items-center justify-center rounded-lg overflow-hidden bg-black border border-slate-800/80 shadow-2xl">
          {isImage ? (
            <img
              ref={imageRef}
              src={mediaUrl}
              alt={videoMeta?.name || 'Uploaded photo'}
              className="block max-w-full max-h-[64vh] w-auto h-auto pointer-events-none select-none"
              onLoad={(e) => {
                const img = e.currentTarget;
                onMetadataLoaded({
                  width: img.naturalWidth,
                  height: img.naturalHeight,
                  duration: 0,
                });
                renderCanvasFrame();
              }}
            />
          ) : (
            <video
              ref={videoRef}
              src={mediaUrl}
              muted={isMuted}
              playsInline
              preload="auto"
              className="block max-w-full max-h-[54vh] w-auto h-auto pointer-events-none select-none"
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                onMetadataLoaded({
                  width: v.videoWidth,
                  height: v.videoHeight,
                  duration: v.duration,
                });
                renderCanvasFrame();
              }}
              onSeeked={() => renderCanvasFrame()}
              onLoadedData={() => renderCanvasFrame()}
              onEnded={() => {
                onTimeChange(videoRef.current?.duration || 0);
                onEnded();
              }}
            />
          )}

          <canvas
            ref={canvasRef}
            style={{cursor: hoverCursor}}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="absolute inset-0 w-full h-full touch-none"
          />
        </div>
      </div>

      {/* Transport & Preview Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 lg:px-6 py-2.5 border-t border-slate-800/80 bg-[#11161F]">
        {isImage ? (
          <div className="text-xs text-slate-400">
            Drag a box over any logo or text on the photo.
          </div>
        ) : (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onStepFrame(-1)}
              aria-label="Previous frame"
              title="Previous frame"
              className="flex h-8 w-8 items-center justify-center rounded-md text-slate-300 transition-colors hover:bg-slate-800 hover:text-white cursor-pointer"
            >
              <SkipBack className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="flex h-8 w-8 items-center justify-center rounded-md bg-slate-800 text-slate-100 transition-colors hover:bg-slate-700 cursor-pointer"
            >
              {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
            </button>
            <button
              type="button"
              onClick={() => onStepFrame(1)}
              aria-label="Next frame"
              title="Next frame"
              className="flex h-8 w-8 items-center justify-center rounded-md text-slate-300 transition-colors hover:bg-slate-800 hover:text-white cursor-pointer"
            >
              <SkipForward className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={isMuted ? 'Unmute' : 'Mute'}
              className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
            >
              {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>

            <div className="ml-2 font-mono text-xs tabular-nums text-slate-300 whitespace-nowrap">
              <span>{formatTimecode(currentTime)}</span>
              <span className="mx-1.5 text-slate-600">/</span>
              <span className="text-slate-500">{formatTimecode(videoMeta?.duration || 0)}</span>
            </div>
          </div>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onTogglePreview}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              previewEnabled
                ? 'bg-[#38BDF8]/15 text-[#7DD3FC] border border-[#38BDF8]/40'
                : 'bg-[#18202D] text-slate-300 border border-slate-700/80 hover:border-slate-600'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            Live Preview
          </button>

          <button
            type="button"
            disabled={!previewEnabled}
            onClick={onToggleSplitCompare}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              previewEnabled && splitCompare
                ? 'bg-[#38BDF8]/15 text-[#7DD3FC] border border-[#38BDF8]/40'
                : 'bg-[#18202D] text-slate-300 border border-slate-700/80 hover:border-slate-600'
            }`}
          >
            <Columns2 className="h-3.5 w-3.5" />
            Before / After
          </button>
        </div>
      </div>
    </div>
  );
}
