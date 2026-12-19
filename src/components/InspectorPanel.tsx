import React from 'react';
import {
  CheckCircle2,
  Columns2,
  Download,
  Eye,
  EyeOff,
  Loader2,
  Trash2,
  Upload,
} from 'lucide-react';
import {formatBytes, formatTimecode} from '../lib/format';
import type {ExportQuality, InpaintMethod, MaskRegion, ProcessingJob, VideoMeta} from '../types';

interface InspectorPanelProps {
  videoMeta: VideoMeta | null;
  masks: MaskRegion[];
  selectedMask: MaskRegion | null;
  currentTime: number;
  method: InpaintMethod;
  radius: number;
  quality: ExportQuality;
  job: ProcessingJob | null;
  isSubmitting: boolean;
  errorMsg: string | null;
  onReplaceFile: (file: File) => void;
  onSelectMask: (id: string) => void;
  onUpdateMask: (id: string, patch: Partial<MaskRegion>) => void;
  onDeleteMask: (id: string) => void;
  onClearAllMasks: () => void;
  onMethodChange: (method: InpaintMethod) => void;
  onRadiusChange: (radius: number) => void;
  onQualityChange: (quality: ExportQuality) => void;
  onProcess: () => void;
  onOpenCompare: () => void;
}

const METHODS: Array<{id: InpaintMethod; label: string; hint: string}> = [
  {id: 'telea', label: 'Erase (Best)', hint: 'Blends the logo away to match the background.'},
  {id: 'ns', label: 'Soft Erase', hint: 'Same as Erase, with softer edges so it looks natural.'},
  {id: 'blur', label: 'Blur', hint: 'Covers the logo or text with a blurry box.'},
];

const STRENGTHS: Array<{value: number; label: string; hint: string}> = [
  {value: 4, label: 'Light', hint: 'Small text'},
  {value: 6, label: 'Normal', hint: 'Recommended'},
  {value: 10, label: 'Strong', hint: 'Thick logo'},
];

export function InspectorPanel({
  videoMeta,
  masks,
  selectedMask,
  currentTime,
  method,
  radius,
  quality,
  job,
  isSubmitting,
  errorMsg,
  onReplaceFile,
  onSelectMask,
  onUpdateMask,
  onDeleteMask,
  onClearAllMasks,
  onMethodChange,
  onRadiusChange,
  onQualityChange,
  onProcess,
  onOpenCompare,
}: InspectorPanelProps) {
  const fileRef = React.useRef<HTMLInputElement | null>(null);
  const isImage = videoMeta?.mediaType === 'image';
  const enabledCount = masks.filter((m) => m.enabled && m.w >= 2 && m.h >= 2).length;
  const isBusy =
    isSubmitting || job?.status === 'queued' || job?.status === 'probing' || job?.status === 'processing';
  const maxW = videoMeta?.width || 4096;
  const maxH = videoMeta?.height || 4096;
  const maxDuration = Math.max(0.1, videoMeta?.duration || 3600);

  return (
    <aside className="w-full lg:w-[340px] shrink-0 bg-[#11161F] border-t lg:border-t-0 lg:border-l border-slate-800/80 flex flex-col">
      <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-6">
        {/* Source file info */}
        <section>
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-xs font-semibold text-slate-300">
              {videoMeta ? (isImage ? 'Photo' : 'Video') : 'Photo or Video'}
            </h2>
            <input
              ref={fileRef}
              type="file"
              accept="image/*,video/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onReplaceFile(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#38BDF8] hover:text-[#7DD3FC] transition-colors cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              {videoMeta ? 'Replace' : 'Upload'}
            </button>
          </div>
          {videoMeta ? (
            <div className="text-xs text-slate-400">
              <p className="text-slate-200 font-medium truncate">{videoMeta.name}</p>
              <p className="mt-1 font-mono tabular-nums text-slate-500">
                {videoMeta.width}×{videoMeta.height}
                {!isImage && (
                  <>
                    <span className="mx-1.5">·</span>
                    {formatTimecode(videoMeta.duration)}
                  </>
                )}
                <span className="mx-1.5">·</span>
                {formatBytes(videoMeta.sizeBytes)}
              </p>
            </div>
          ) : (
            <p className="text-xs text-slate-500">JPG, PNG, WebP, MP4, MOV, or WebM.</p>
          )}
        </section>

        <div className="h-px bg-slate-800/80" />

        {/* Mask Regions List */}
        <section>
          <div className="flex items-center justify-between mb-2.5">
            <h2 className="text-xs font-semibold text-slate-300">
              Selected Area
              {masks.length > 0 && (
                <span className="ml-1.5 font-mono text-slate-500">{masks.length}</span>
              )}
            </h2>
            {masks.length > 0 && (
              <button
                type="button"
                onClick={onClearAllMasks}
                className="text-xs text-slate-500 hover:text-rose-400 transition-colors cursor-pointer"
              >
                Clear box
              </button>
            )}
          </div>

          {masks.length === 0 ? (
            <p className="text-xs text-slate-500 leading-relaxed">
              Drag a box over the logo or text on the {isImage ? 'photo' : 'video'}. You can select
              more than one area.
            </p>
          ) : (
            <div className="flex flex-col gap-1.5">
              {masks.map((m, idx) => {
                const isSelected = selectedMask?.id === m.id;
                return (
                  <div
                    key={m.id}
                    onClick={() => onSelectMask(m.id)}
                    className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs transition-colors cursor-pointer border ${
                      isSelected
                        ? 'bg-[#18202D] border-[#38BDF8]/60 text-slate-100'
                        : 'bg-[#0B0E14]/60 border-slate-800/80 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-medium truncate">
                        {idx + 1}. {m.label}
                      </p>
                      <p className="font-mono text-[11px] tabular-nums text-slate-500 mt-0.5">
                        {!isImage && (
                          <>
                            {formatTimecode(m.startSec)} – {formatTimecode(m.endSec)}
                            <span className="mx-1">·</span>
                          </>
                        )}
                        {Math.round(m.w)} × {Math.round(m.h)} px
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={m.enabled ? 'Hide box' : 'Show box'}
                        onClick={(e) => {
                          e.stopPropagation();
                          onUpdateMask(m.id, {enabled: !m.enabled});
                        }}
                        className="p-1.5 rounded text-slate-400 hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
                      >
                        {m.enabled ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                      </button>
                      <button
                        type="button"
                        aria-label="Delete box"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteMask(m.id);
                        }}
                        className="p-1.5 rounded text-slate-400 hover:bg-rose-500/15 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Selected Mask Fine Coordinates (& Start/End only for videos) */}
        {selectedMask && (
          <>
            <div className="h-px bg-slate-800/80" />
            <section className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-slate-300">Box Size &amp; Position</h2>
                <span className="text-[11px] font-mono text-slate-500">px</span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {(['x', 'y', 'w', 'h'] as const).map((field) => (
                  <label key={field} className="block">
                    <span className="block text-[11px] text-slate-500 mb-1 uppercase">
                      {field === 'w' ? 'Width' : field === 'h' ? 'Height' : `${field} offset`}
                    </span>
                    <input
                      type="number"
                      min={field === 'w' || field === 'h' ? 2 : 0}
                      max={field === 'x' || field === 'w' ? maxW : maxH}
                      value={Math.round(selectedMask[field])}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (!Number.isFinite(val)) return;
                        onUpdateMask(selectedMask.id, {[field]: Math.max(0, Math.round(val))});
                      }}
                      className="w-full rounded-md border border-slate-700/80 bg-[#0B0E14] px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-100 focus:border-[#38BDF8] focus:outline-none"
                    />
                  </label>
                ))}
              </div>

              {!isImage && (
                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] text-slate-500">Start Time (s)</span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateMask(selectedMask.id, {
                            startSec: Number(Math.min(currentTime, selectedMask.endSec - 0.1).toFixed(1)),
                          })
                        }
                        className="text-[10px] font-medium text-[#38BDF8] hover:text-[#7DD3FC] cursor-pointer"
                      >
                        Set now
                      </button>
                    </div>
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      max={maxDuration}
                      value={selectedMask.startSec}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (!Number.isFinite(val)) return;
                        onUpdateMask(selectedMask.id, {
                          startSec: Number(Math.max(0, Math.min(val, selectedMask.endSec - 0.1)).toFixed(1)),
                        });
                      }}
                      className="w-full rounded-md border border-slate-700/80 bg-[#0B0E14] px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-100 focus:border-[#38BDF8] focus:outline-none"
                    />
                  </label>

                  <label className="block">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] text-slate-500">End Time (s)</span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateMask(selectedMask.id, {
                            endSec: Number(Math.max(currentTime, selectedMask.startSec + 0.1).toFixed(1)),
                          })
                        }
                        className="text-[10px] font-medium text-[#38BDF8] hover:text-[#7DD3FC] cursor-pointer"
                      >
                        Set now
                      </button>
                    </div>
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      max={maxDuration}
                      value={selectedMask.endSec}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (!Number.isFinite(val)) return;
                        onUpdateMask(selectedMask.id, {
                          endSec: Number(
                            Math.min(maxDuration, Math.max(val, selectedMask.startSec + 0.1)).toFixed(1),
                          ),
                        });
                      }}
                      className="w-full rounded-md border border-slate-700/80 bg-[#0B0E14] px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-100 focus:border-[#38BDF8] focus:outline-none"
                    />
                  </label>
                </div>
              )}
            </section>
          </>
        )}

        <div className="h-px bg-slate-800/80" />

        {/* How to Hide the Logo & Blend Strength */}
        <section className="flex flex-col gap-4">
          <div>
            <h2 className="text-xs font-semibold text-slate-300 mb-2">How to Hide the Logo</h2>
            <div className="flex flex-col gap-1.5">
              {METHODS.map((opt) => {
                const active = method === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onMethodChange(opt.id)}
                    className={`w-full text-left rounded-lg px-3 py-2 border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#38BDF8]/12 border-[#38BDF8]/60 text-slate-100'
                        : 'bg-[#0B0E14]/50 border-slate-800/80 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="text-xs font-medium">{opt.label}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{opt.hint}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-slate-300 mb-2">Blend Strength</div>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0B0E14] border border-slate-800/90">
              {STRENGTHS.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  title={s.hint}
                  onClick={() => onRadiusChange(s.value)}
                  className={`rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    radius === s.value
                      ? 'bg-[#18202D] text-slate-100'
                      : 'text-slate-500 hover:text-slate-300'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {!isImage && (
            <div>
              <div className="text-xs font-medium text-slate-300 mb-2">Video Quality (WebM)</div>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0B0E14] border border-slate-800/90">
                {(['high', 'balanced', 'compact'] as const).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => onQualityChange(q)}
                    className={`rounded-md py-1.5 text-xs font-medium capitalize transition-colors cursor-pointer whitespace-nowrap ${
                      quality === q
                        ? 'bg-[#18202D] text-slate-100'
                        : 'text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Pinned Export Footer inside Inspector */}
      <div className="p-4 lg:px-5 border-t border-slate-800/80 bg-[#0E131B] flex flex-col gap-3">
        {errorMsg && <p className="text-xs text-rose-400 leading-relaxed">{errorMsg}</p>}

        {isBusy && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs font-mono tabular-nums">
              <span className="inline-flex items-center gap-1.5 text-[#7DD3FC]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {isImage
                  ? 'Cleaning photo...'
                  : job?.status === 'probing'
                    ? 'Reading video...'
                    : 'Cleaning video...'}
              </span>
              {!isImage && <span className="text-slate-300">{job?.progress ?? 0}%</span>}
            </div>
            {!isImage && (
              <>
                <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-[#38BDF8] transition-all duration-150"
                    style={{width: `${Math.max(4, job?.progress ?? 0)}%`}}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500">
                  <span>
                    {job?.totalFrames
                      ? `Frame ${job.frame} / ${job.totalFrames}`
                      : 'Keep this tab open while recording'}
                  </span>
                  {job?.speed && <span>{job.speed}</span>}
                </div>
              </>
            )}
          </div>
        )}

        {job?.status === 'done' && job.downloadUrl && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Done!
              </span>
              <span className="font-mono tabular-nums text-slate-400">
                {formatBytes(job.outputSize)}
                {job.mediaType === 'video' && job.hasAudio ? ' · Audio kept' : ''}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <a
                href={job.downloadUrl}
                download={job.outputFilename}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold text-[#052E16] transition-colors hover:bg-emerald-400 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                {job.mediaType === 'image' ? 'Download Photo' : 'Download Video'}
              </a>
              <button
                type="button"
                onClick={onOpenCompare}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-[#18202D] px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-slate-500 whitespace-nowrap cursor-pointer"
              >
                <Columns2 className="h-3.5 w-3.5" />
                Compare
              </button>
            </div>
          </div>
        )}

        <button
          type="button"
          disabled={!videoMeta || enabledCount === 0 || isBusy}
          onClick={onProcess}
          className="w-full rounded-lg bg-[#38BDF8] px-4 py-2.5 text-sm font-semibold text-[#082F49] transition-colors hover:bg-[#7DD3FC] disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
        >
          {isBusy
            ? isImage
              ? 'Cleaning Photo...'
              : 'Cleaning Video...'
            : job?.status === 'done'
              ? isImage
                ? 'Clean Photo Again'
                : 'Clean Video Again'
              : 'Remove Logo'}
        </button>
      </div>
    </aside>
  );
}
