import { Download, Film, RefreshCw } from 'lucide-react';
import type { StudioState } from '../types/studio';
import { formatBytes, formatDuration } from '../types/studio';

interface ExportViewProps {
  state: StudioState;
  onRender: () => void;
  onGoToStudio: () => void;
}

export function ExportView({ state, onRender, onGoToStudio }: ExportViewProps) {
  const canRender = Boolean(state.sourceVideoUrl && state.voiceAudioUrl);
  const isRendering = state.renderStatus === 'rendering';

  return (
    <div className="mx-auto max-w-[1440px] px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800/80 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-50">
            Render and Export Review
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Compare the original video against your dubbed Khmer MP4 and download the finished master.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {canRender && (
            <button
              type="button"
              onClick={onRender}
              disabled={isRendering}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-700 bg-[#111827] px-4 py-2 text-xs font-semibold text-slate-100 transition-colors hover:border-slate-600 hover:bg-slate-800 disabled:opacity-45 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-4 w-4 ${isRendering ? 'animate-spin text-amber-400' : ''}`} />
              {isRendering ? `Rendering ${state.renderProgress}%` : state.exportVideoUrl ? 'Re-render MP4' : 'Render Dubbed MP4'}
            </button>
          )}

          {state.downloadUrl && (
            <a
              href={state.downloadUrl}
              download="khmer_dubbed.mp4"
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4" />
              Download Dubbed MP4
            </a>
          )}
        </div>
      </div>

      {isRendering && (
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-5">
          <div className="mb-2 flex items-center justify-between text-xs font-medium text-slate-300">
            <span>{state.renderMessage || 'Encoding MP4 with FFmpeg…'}</span>
            <span className="font-mono tabular-nums text-amber-400">{state.renderProgress}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full bg-amber-500 transition-[width] duration-200"
              style={{ width: `${state.renderProgress}%` }}
            />
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-800 bg-[#111827] p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-100">Original Source Video</h2>
            {state.videoMetadata && (
              <span className="text-xs text-slate-400 font-mono tabular-nums">
                {state.videoMetadata.width}×{state.videoMetadata.height} · {formatDuration(state.videoMetadata.duration)}
              </span>
            )}
          </div>
          {state.sourceVideoUrl ? (
            <video
              key={state.sourceVideoUrl}
              src={state.sourceVideoUrl}
              controls
              className="aspect-video w-full rounded-lg bg-black object-contain"
            />
          ) : (
            <div className="flex aspect-video flex-col items-center justify-center rounded-lg border border-dashed border-slate-800 bg-[#0B0F19] p-6 text-center">
              <Film className="mb-2 h-7 w-7 text-slate-600" />
              <p className="text-sm text-slate-400">No source video loaded yet.</p>
              <button
                type="button"
                onClick={onGoToStudio}
                className="mt-3 min-h-[38px] rounded-lg border border-slate-700 px-3.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                Open Dubbing Studio
              </button>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-800 bg-[#111827] p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-100">Dubbed Khmer Output</h2>
            <span className="text-xs text-slate-400 font-mono tabular-nums">
              {state.exportVideoUrl ? 'H.264 · AAC 192 kbps' : 'Pending render'}
            </span>
          </div>
          {state.exportVideoUrl ? (
            <video
              key={state.exportVideoUrl}
              src={state.exportVideoUrl}
              controls
              className="aspect-video w-full rounded-lg bg-black object-contain"
            />
          ) : (
            <div className="flex aspect-video flex-col items-center justify-center rounded-lg border border-dashed border-slate-800 bg-[#0B0F19] p-6 text-center">
              <Film className="mb-2 h-7 w-7 text-slate-600" />
              <p className="text-sm text-slate-400">
                {canRender
                  ? 'Khmer voice track is ready. Click Render Dubbed MP4 above.'
                  : 'Complete audio generation in the Dubbing Studio first.'}
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Export Specifications Summary */}
      <section className="rounded-xl border border-slate-800 bg-[#111827] p-5">
        <h2 className="mb-4 text-sm font-semibold text-slate-100">Export Configuration</h2>
        <div className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
          <div>
            <p className="text-xs text-slate-400">Source File</p>
            <p className="mt-1 truncate font-medium text-slate-100">
              {state.sourceFilename ?? 'None'}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Watermark Overlay</p>
            <p className="mt-1 truncate font-medium text-slate-100">
              {state.watermark.trim() || 'Disabled'}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Logo Overlay</p>
            <p className="mt-1 truncate font-medium text-slate-100">
              {state.logoFile ? state.logoFile.name : 'None'}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Original Audio Ambience</p>
            <p className="mt-1 font-mono font-medium tabular-nums text-slate-100">
              {Math.round(state.originalAudioMix * 100)}%
              {state.videoMetadata ? ` · ${formatBytes(state.videoMetadata.sizeBytes)}` : ''}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
