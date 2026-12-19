import {useCallback, useEffect, useRef, useState} from 'react';
import {Upload} from 'lucide-react';
import {CompareView} from './components/CompareView';
import {InspectorPanel} from './components/InspectorPanel';
import {LocalKitView} from './components/LocalKitView';
import {Timeline} from './components/Timeline';
import {VideoStage} from './components/VideoStage';
import {createSamplePhotoFile, renderCleanedPhotoBlob} from './lib/inpaint';
import {createSampleVideoFile, processVideoInBrowser} from './lib/videoExport';
import type {
  ActiveWorkspaceTab,
  ExportQuality,
  InpaintMethod,
  MaskRegion,
  MediaType,
  ProcessingJob,
  VideoMeta,
} from './types';

function makeMaskId() {
  return `mask_${Math.random().toString(36).slice(2, 9)}`;
}

function detectMediaType(file: File): MediaType {
  if (file.type.startsWith('image/')) return 'image';
  if (/\.(jpg|jpeg|png|webp|bmp)$/i.test(file.name)) return 'image';
  return 'video';
}

function stripExt(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
}

export default function App() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const headerFileRef = useRef<HTMLInputElement | null>(null);
  const cleanedBlobUrlRef = useRef<string | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveWorkspaceTab>('editor');

  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<MediaType>('video');
  const [videoMeta, setVideoMeta] = useState<VideoMeta | null>(null);
  const [isLoadingSample, setIsLoadingSample] = useState(false);

  const [masks, setMasks] = useState<MaskRegion[]>([]);
  const [selectedMaskId, setSelectedMaskId] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [previewEnabled, setPreviewEnabled] = useState(true);
  const [splitCompare, setSplitCompare] = useState(false);

  const [method, setMethod] = useState<InpaintMethod>('telea');
  const [radius, setRadius] = useState(6); // Normal (Recommended)
  const [quality, setQuality] = useState<ExportQuality>('balanced');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [job, setJob] = useState<ProcessingJob | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (cleanedBlobUrlRef.current) URL.revokeObjectURL(cleanedBlobUrlRef.current);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (mediaUrl) URL.revokeObjectURL(mediaUrl);
    };
  }, [mediaUrl]);

  // Keyboard shortcuts: Space = Play/Pause (video only), Delete/Backspace = Delete selected box
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if (activeTab !== 'editor' || !mediaUrl) return;

      if (e.code === 'Space' && mediaType === 'video') {
        e.preventDefault();
        const v = videoRef.current;
        if (!v) return;
        if (v.paused) {
          void v.play();
          setIsPlaying(true);
        } else {
          v.pause();
          setIsPlaying(false);
        }
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedMaskId) {
        e.preventDefault();
        setMasks((prev) => prev.filter((m) => m.id !== selectedMaskId));
        setSelectedMaskId(null);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, mediaType, mediaUrl, selectedMaskId]);

  const loadMediaFile = useCallback((file: File, presetMasks?: MaskRegion[]) => {
    if (cleanedBlobUrlRef.current) {
      URL.revokeObjectURL(cleanedBlobUrlRef.current);
      cleanedBlobUrlRef.current = null;
    }
    const nextType = detectMediaType(file);
    const nextUrl = URL.createObjectURL(file);

    setMediaFile(file);
    setMediaType(nextType);
    setMediaUrl(nextUrl);
    setVideoMeta({
      name: file.name,
      mediaType: nextType,
      mimeType: file.type || (nextType === 'image' ? 'image/png' : 'video/webm'),
      width: 0,
      height: 0,
      duration: 0,
      fps: 30,
      sizeBytes: file.size,
    });
    setMasks(presetMasks ?? []);
    setSelectedMaskId(presetMasks?.[0]?.id ?? null);
    setCurrentTime(0);
    setIsPlaying(false);
    setJob(null);
    setErrorMsg(null);
    setActiveTab('editor');
  }, []);

  const handleLoadSamplePhoto = useCallback(async () => {
    setIsLoadingSample(true);
    setErrorMsg(null);
    try {
      const file = await createSamplePhotoFile();
      const presets: MaskRegion[] = [
        {
          id: makeMaskId(),
          label: 'Corner watermark',
          x: 944,
          y: 604,
          w: 294,
          h: 76,
          startSec: 0,
          endSec: 0,
          enabled: true,
        },
      ];
      loadMediaFile(file, presets);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not prepare sample photo.');
    } finally {
      setIsLoadingSample(false);
    }
  }, [loadMediaFile]);

  const handleLoadSampleVideo = useCallback(async () => {
    setIsLoadingSample(true);
    setErrorMsg(null);
    try {
      const file = await createSampleVideoFile();
      const presets: MaskRegion[] = [
        {
          id: makeMaskId(),
          label: 'Corner watermark',
          x: 952,
          y: 606,
          w: 284,
          h: 72,
          startSec: 0,
          endSec: 4,
          enabled: true,
        },
        {
          id: makeMaskId(),
          label: 'Timed logo',
          x: 42,
          y: 42,
          w: 236,
          h: 62,
          startSec: 1.0,
          endSec: 3.0,
          enabled: true,
        },
      ];
      loadMediaFile(file, presets);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not prepare sample video.');
    } finally {
      setIsLoadingSample(false);
    }
  }, [loadMediaFile]);

  const handleMetadataLoaded = useCallback(
    ({width, height, duration}: {width: number; height: number; duration: number}) => {
      setVideoMeta((prev) =>
        prev
          ? {
              ...prev,
              width,
              height,
              duration,
            }
          : null,
      );
      if (duration > 0) {
        setMasks((prev) =>
          prev.map((m) => ({
            ...m,
            endSec: Math.min(duration, m.endSec > 0 ? m.endSec : duration),
          })),
        );
      }
    },
    [],
  );

  const handleCreateMask = useCallback(
    (rect: {x: number; y: number; w: number; h: number}) => {
      const duration = mediaType === 'image' ? 0 : Number((videoMeta?.duration || 60).toFixed(1));
      const newMask: MaskRegion = {
        id: makeMaskId(),
        label: `Area ${masks.length + 1}`,
        x: rect.x,
        y: rect.y,
        w: rect.w,
        h: rect.h,
        startSec: 0,
        endSec: duration,
        enabled: true,
      };
      setMasks((prev) => [...prev, newMask]);
      setSelectedMaskId(newMask.id);
      setErrorMsg(null);
    },
    [masks.length, mediaType, videoMeta?.duration],
  );

  const handleUpdateMask = useCallback((id: string, patch: Partial<MaskRegion>) => {
    setMasks((prev) => prev.map((m) => (m.id === id ? {...m, ...patch} : m)));
  }, []);

  const handleDeleteMask = useCallback((id: string) => {
    setMasks((prev) => prev.filter((m) => m.id !== id));
    setSelectedMaskId((cur) => (cur === id ? null : cur));
  }, []);

  const handleSeek = useCallback((t: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = t;
    setCurrentTime(t);
  }, []);

  const handleTogglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      void v.play();
      setIsPlaying(true);
    } else {
      v.pause();
      setIsPlaying(false);
    }
  }, []);

  const handleStepFrame = useCallback((delta: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.pause();
    setIsPlaying(false);
    const next = Math.max(0, Math.min(v.duration || 0, v.currentTime + delta / 30));
    v.currentTime = next;
    setCurrentTime(next);
  }, []);

  const handleProcess = useCallback(async () => {
    if (!mediaFile || !mediaUrl) return;
    const activeMasks = masks.filter((m) => m.enabled && m.w >= 2 && m.h >= 2);
    if (activeMasks.length === 0) {
      setErrorMsg('Please drag a box over the logo first.');
      return;
    }

    setErrorMsg(null);
    setIsSubmitting(true);

    // --- Instant Photo Mode (100% browser-side full resolution) ---
    if (mediaType === 'image') {
      const imgEl = imageRef.current;
      if (!imgEl) {
        setIsSubmitting(false);
        setErrorMsg('Photo is still loading. Please try again.');
        return;
      }

      const started = performance.now();
      try {
        const {blob, ext} = await renderCleanedPhotoBlob(
          imgEl,
          activeMasks,
          method,
          radius,
          mediaFile.type,
        );
        if (cleanedBlobUrlRef.current) URL.revokeObjectURL(cleanedBlobUrlRef.current);
        const blobUrl = URL.createObjectURL(blob);
        cleanedBlobUrlRef.current = blobUrl;

        setJob({
          jobId: `photo_${Date.now()}`,
          mediaType: 'image',
          status: 'done',
          progress: 100,
          frame: 1,
          totalFrames: 1,
          speed: '',
          elapsedSec: (performance.now() - started) / 1000,
          originalSize: mediaFile.size,
          outputSize: blob.size,
          hasAudio: false,
          outputFilename: `cleaned_${stripExt(mediaFile.name)}${ext}`,
          previewUrl: blobUrl,
          downloadUrl: blobUrl,
          error: null,
        });
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to clean photo.');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    // --- Video Mode (100% browser-side Canvas + MediaRecorder, zero upload) ---
    if (videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
      setIsPlaying(false);
    }

    setJob({
      jobId: `video_${Date.now()}`,
      mediaType: 'video',
      status: 'processing',
      progress: 0,
      frame: 0,
      totalFrames: Math.max(1, Math.round((videoMeta?.duration || 1) * 30)),
      speed: '',
      elapsedSec: 0,
      originalSize: mediaFile.size,
      outputSize: 0,
      hasAudio: false,
      outputFilename: `cleaned_${stripExt(mediaFile.name)}.webm`,
      previewUrl: null,
      downloadUrl: null,
      error: null,
    });

    try {
      const result = await processVideoInBrowser({
        sourceUrl: mediaUrl,
        masks: activeMasks,
        method,
        radius,
        quality,
        onProgress: ({progress, frame, totalFrames, elapsedSec}) => {
          setJob((prev) =>
            prev
              ? {
                  ...prev,
                  progress,
                  frame,
                  totalFrames,
                  elapsedSec,
                }
              : prev,
          );
        },
      });

      if (cleanedBlobUrlRef.current) URL.revokeObjectURL(cleanedBlobUrlRef.current);
      const blobUrl = URL.createObjectURL(result.blob);
      cleanedBlobUrlRef.current = blobUrl;

      setJob({
        jobId: `video_${Date.now()}`,
        mediaType: 'video',
        status: 'done',
        progress: 100,
        frame: result.frameCount,
        totalFrames: result.frameCount,
        speed: '',
        elapsedSec: result.elapsedSec,
        originalSize: mediaFile.size,
        outputSize: result.blob.size,
        hasAudio: result.hasAudio,
        outputFilename: `cleaned_${stripExt(mediaFile.name)}.webm`,
        previewUrl: blobUrl,
        downloadUrl: blobUrl,
        error: null,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to process video in browser.';
      setErrorMsg(msg);
      setJob(null);
    } finally {
      setIsSubmitting(false);
    }
  }, [masks, mediaFile, mediaType, mediaUrl, method, quality, radius, videoMeta?.duration]);

  const selectedMask = masks.find((m) => m.id === selectedMaskId) || null;

  return (
    <div className="min-h-screen flex flex-col bg-[#0B0E14] text-[#F1F5F9]">
      {/* Strict 3-Zone Top Bar */}
      <header className="h-14 shrink-0 flex items-center justify-between gap-8 px-4 lg:px-6 border-b border-slate-800/80 bg-[#0E131B]">
        <button
          type="button"
          onClick={() => setActiveTab('editor')}
          className="text-base font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
        >
          ClearFrame
        </button>

        <nav className="flex items-center gap-6 text-sm font-medium">
          {(
            [
              {id: 'editor', label: 'Editor'},
              {id: 'compare', label: 'Compare'},
              {id: 'local', label: 'GitHub Pages'},
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`relative py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === tab.id ? 'text-slate-100' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
              {activeTab === tab.id && (
                <span className="absolute left-0 right-0 -bottom-[17px] h-0.5 bg-[#38BDF8]" />
              )}
            </button>
          ))}
        </nav>

        <div className="flex items-center shrink-0">
          <input
            ref={headerFileRef}
            type="file"
            accept="image/*,video/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) loadMediaFile(file);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => headerFileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#18202D] border border-slate-700/80 px-3.5 py-1.5 text-xs font-medium text-slate-100 transition-colors hover:border-slate-500 hover:bg-[#1E293B] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            Open File
          </button>
        </div>
      </header>

      {/* Main Workspace */}
      {activeTab === 'editor' && (
        <main className="flex-1 flex flex-col lg:flex-row min-h-0">
          <div className="flex-1 flex flex-col min-w-0 min-h-0">
            <VideoStage
              mediaUrl={mediaUrl}
              mediaType={mediaType}
              videoMeta={videoMeta}
              videoRef={videoRef}
              imageRef={imageRef}
              masks={masks}
              selectedMaskId={selectedMaskId}
              currentTime={currentTime}
              isPlaying={isPlaying}
              isMuted={isMuted}
              previewEnabled={previewEnabled}
              splitCompare={splitCompare}
              method={method}
              radius={radius}
              isLoadingSample={isLoadingSample}
              onSelectMask={setSelectedMaskId}
              onCreateMask={handleCreateMask}
              onUpdateMask={handleUpdateMask}
              onTimeChange={setCurrentTime}
              onTogglePlay={handleTogglePlay}
              onToggleMute={() => setIsMuted((m) => !m)}
              onTogglePreview={() => setPreviewEnabled((p) => !p)}
              onToggleSplitCompare={() => setSplitCompare((s) => !s)}
              onStepFrame={handleStepFrame}
              onEnded={() => setIsPlaying(false)}
              onMetadataLoaded={handleMetadataLoaded}
              onFileSelected={(file) => loadMediaFile(file)}
              onLoadSampleVideo={handleLoadSampleVideo}
              onLoadSamplePhoto={handleLoadSamplePhoto}
            />

            {mediaUrl && mediaType === 'video' && (
              <Timeline
                duration={videoMeta?.duration || 0}
                currentTime={currentTime}
                masks={masks}
                selectedMaskId={selectedMaskId}
                onSeek={handleSeek}
                onSelectMask={setSelectedMaskId}
                onUpdateMask={handleUpdateMask}
              />
            )}

            {!mediaUrl && (
              <div className="px-6 py-3 border-t border-slate-800/60 text-xs text-slate-500 font-mono flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
                <span>100% Free</span>
                <span aria-hidden="true">·</span>
                <span>Runs in Your Browser</span>
                <span aria-hidden="true">·</span>
                <span>Zero Server Uploads</span>
              </div>
            )}
          </div>

          <InspectorPanel
            videoMeta={videoMeta}
            masks={masks}
            selectedMask={selectedMask}
            currentTime={currentTime}
            method={method}
            radius={radius}
            quality={quality}
            job={job}
            isSubmitting={isSubmitting}
            errorMsg={errorMsg}
            onReplaceFile={(file) => loadMediaFile(file)}
            onSelectMask={setSelectedMaskId}
            onUpdateMask={handleUpdateMask}
            onDeleteMask={handleDeleteMask}
            onClearAllMasks={() => {
              setMasks([]);
              setSelectedMaskId(null);
            }}
            onMethodChange={setMethod}
            onRadiusChange={setRadius}
            onQualityChange={setQuality}
            onProcess={handleProcess}
            onOpenCompare={() => setActiveTab('compare')}
          />
        </main>
      )}

      {activeTab === 'compare' && (
        <CompareView
          originalUrl={mediaUrl}
          job={job}
          onGoToEditor={() => setActiveTab('editor')}
        />
      )}

      {activeTab === 'local' && <LocalKitView />}
    </div>
  );
}
