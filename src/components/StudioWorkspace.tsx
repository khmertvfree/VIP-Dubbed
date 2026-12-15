import { useState, type DragEvent } from 'react';
import {
  Clapperboard,
  Download,
  Film,
  ImagePlus,
  Languages,
  Loader2,
  Mic,
  ScanSearch,
  Sparkles,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import {
  CINEMA_ROLE_OPTIONS,
  PREBUILT_VOICES,
  SOURCE_LANGUAGES,
  TRANSLATION_TONES,
  VOICE_STYLE_PRESETS,
  formatBytes,
  formatDuration,
  type CharacterRoleId,
  type DialogueCue,
  type StudioState,
} from '../types/studio';

interface StudioWorkspaceProps {
  state: StudioState;
  onPatchState: (patch: Partial<StudioState>) => void;
  onUploadVideo: (file: File) => void;
  onLoadSample: () => void;
  onLoadSampleScene: () => void;
  onTranscribe: () => void;
  onAutoDetectCast: () => void;
  onTranslate: () => void;
  onGenerateVoice: () => void;
  onRenderMp4: () => void;
  onUpdateCharacterRole: (speakerId: string, voiceRoleId: CharacterRoleId) => void;
  onUpdateCue: (cueId: string, patch: Partial<DialogueCue>) => void;
  onClearCues: () => void;
  onOpenVoiceLibrary: () => void;
  onOpenScriptEditor: () => void;
  onOpenExportReview: () => void;
  isUploading: boolean;
  isLoadingSample: boolean;
  isLoadingSampleScene: boolean;
  isTranscribing: boolean;
  isAutoDetecting: boolean;
  isTranslating: boolean;
  isGeneratingVoice: boolean;
  onTriggerUploadInput: () => void;
}

export function StudioWorkspace({
  state,
  onPatchState,
  onUploadVideo,
  onLoadSample,
  onLoadSampleScene,
  onTranscribe,
  onAutoDetectCast,
  onTranslate,
  onGenerateVoice,
  onRenderMp4,
  onUpdateCharacterRole,
  onUpdateCue,
  onClearCues,
  onOpenVoiceLibrary,
  onOpenScriptEditor,
  onOpenExportReview,
  isUploading,
  isLoadingSample,
  isLoadingSampleScene,
  isTranscribing,
  isAutoDetecting,
  isTranslating,
  isGeneratingVoice,
  onTriggerUploadInput,
}: StudioWorkspaceProps) {
  const [isDragging, setIsDragging] = useState(false);

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onUploadVideo(file);
  };

  const handleLogoChange = (file: File | null) => {
    if (state.logoPreviewUrl) {
      URL.revokeObjectURL(state.logoPreviewUrl);
    }
    if (!file) {
      onPatchState({ logoFile: null, logoPreviewUrl: null });
      return;
    }
    onPatchState({
      logoFile: file,
      logoPreviewUrl: URL.createObjectURL(file),
    });
  };

  const isRendering = state.renderStatus === 'rendering';

  return (
    <div className="mx-auto max-w-[1440px] px-6 py-7">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* LEFT COLUMN: Video Monitor & 4-Step Dubbing Pipeline */}
        <div className="space-y-6 lg:col-span-7">
          {/* Video Monitor Surface */}
          <section className="rounded-xl border border-slate-800 bg-[#111827] p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-base font-semibold text-slate-50">Source Video Monitor</h1>
                {state.videoMetadata ? (
                  <p className="mt-0.5 text-xs text-slate-400 font-mono tabular-nums">
                    {state.sourceFilename} · {state.videoMetadata.width}×{state.videoMetadata.height} ·{' '}
                    {formatDuration(state.videoMetadata.duration)} · {state.videoMetadata.videoCodec.toUpperCase()} ·{' '}
                    {formatBytes(state.videoMetadata.sizeBytes)}
                  </p>
                ) : (
                  <p className="mt-0.5 text-xs text-slate-400">
                    MP4, MOV, MKV, or WEBM up to 250 MB
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onLoadSampleScene}
                  disabled={isLoadingSampleScene || isLoadingSample || isUploading}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0B0F19] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-amber-500/70 hover:text-amber-300 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {isLoadingSampleScene ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
                  ) : (
                    <Clapperboard className="h-3.5 w-3.5 text-amber-400" />
                  )}
                  {isLoadingSampleScene ? 'Preparing Scene…' : 'Movie Scene (3 Voices)'}
                </button>

                {!state.sourceVideoUrl && (
                  <button
                    type="button"
                    onClick={onLoadSample}
                    disabled={isLoadingSample || isLoadingSampleScene || isUploading}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0B0F19] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {isLoadingSample ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
                    ) : (
                      <Film className="h-3.5 w-3.5 text-amber-400" />
                    )}
                    {isLoadingSample ? 'Preparing Sample…' : 'Load Sample Clip'}
                  </button>
                )}
                {state.sourceVideoUrl && (
                  <button
                    type="button"
                    onClick={onTriggerUploadInput}
                    disabled={isUploading}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0B0F19] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Replace Video
                  </button>
                )}
              </div>
            </div>

            {state.sourceVideoUrl ? (
              <video
                key={state.sourceVideoUrl}
                src={state.sourceVideoUrl}
                controls
                className="aspect-video w-full rounded-lg bg-black object-contain"
              />
            ) : (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`flex aspect-video flex-col items-center justify-center rounded-lg border border-dashed transition-colors p-6 text-center ${
                  isDragging
                    ? 'border-amber-400 bg-amber-500/5'
                    : 'border-slate-700/80 bg-[#0B0F19]'
                }`}
              >
                <Upload className="mb-3 h-8 w-8 text-slate-500" />
                <p className="text-sm font-medium text-slate-200">
                  Drop a video file here to start dubbing
                </p>
                <p className="mt-1 max-w-md text-xs text-slate-400">
                  Auto-detect cast characters, translate into spoken Khmer, clone 8 cinema voices, and export a watermarked MP4.
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={onTriggerUploadInput}
                    disabled={isUploading}
                    className="min-h-[40px] rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {isUploading ? 'Uploading…' : 'Select Video File'}
                  </button>
                  <button
                    type="button"
                    onClick={onLoadSampleScene}
                    disabled={isLoadingSampleScene || isLoadingSample || isUploading}
                    className="min-h-[40px] rounded-lg border border-slate-700 bg-[#111827] px-4 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-amber-500/70 hover:text-amber-300 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {isLoadingSampleScene ? 'Preparing Scene…' : 'Try 3-Voice Movie Scene'}
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* 4-Step Pipeline Surface (Hairline-separated rows, no nested boxes) */}
          <section className="rounded-xl border border-slate-800 bg-[#111827] p-5 space-y-6">
            {/* Step 1: Transcribe & Auto-Detect */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-100">
                    01. Transcribe & Auto-Detect Cast
                  </h2>
                  <p className="text-xs text-slate-400">
                    Extract lines or auto-detect characters & match voices from video.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Source language"
                    value={state.sourceLanguage}
                    onChange={(e) => onPatchState({ sourceLanguage: e.target.value })}
                    className="min-h-[40px] rounded-lg border border-slate-700 bg-[#0B0F19] px-3 py-2 text-xs text-slate-200 focus:border-amber-500 focus:outline-none"
                  >
                    {SOURCE_LANGUAGES.map((lang) => (
                      <option key={lang} value={lang}>
                        {lang}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={onAutoDetectCast}
                    disabled={isAutoDetecting || isTranscribing || !state.sessionId}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-45 whitespace-nowrap shrink-0"
                  >
                    {isAutoDetecting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ScanSearch className="h-3.5 w-3.5" />
                    )}
                    {isAutoDetecting ? 'Detecting Cast…' : 'Auto-Detect Cast & Voices'}
                  </button>

                  <button
                    type="button"
                    onClick={onTranscribe}
                    disabled={isTranscribing || isAutoDetecting || !state.sessionId}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-700 bg-[#0B0F19] px-3.5 py-2 text-xs font-semibold text-slate-100 transition-colors hover:border-amber-500/70 hover:text-amber-300 disabled:opacity-45 whitespace-nowrap shrink-0"
                  >
                    {isTranscribing ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
                    ) : (
                      <Mic className="h-3.5 w-3.5 text-amber-400" />
                    )}
                    {isTranscribing ? 'Transcribing…' : '1. Transcribe Video'}
                  </button>
                </div>
              </div>

              <textarea
                value={state.transcript}
                onChange={(e) => onPatchState({ transcript: e.target.value })}
                rows={4}
                placeholder="Source transcript will appear here after step 1, or paste dialogue directly..."
                className="w-full resize-y rounded-lg border border-slate-800 bg-[#0B0F19] p-3.5 text-sm leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-amber-500/70 focus:outline-none"
              />
            </div>

            {/* Step 2: Translate & Cast Timeline */}
            <div className="border-t border-slate-800/90 pt-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-100">
                    02. Translate to Spoken Khmer
                  </h2>
                  <p className="text-xs text-slate-400">
                    Adapts dialogue into natural ភាសាខ្មែរ while preserving tone and order.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <select
                    aria-label="Translation tone"
                    value={state.translationTone}
                    onChange={(e) => onPatchState({ translationTone: e.target.value })}
                    className="min-h-[40px] rounded-lg border border-slate-700 bg-[#0B0F19] px-3 py-2 text-xs text-slate-200 focus:border-amber-500 focus:outline-none"
                  >
                    {TRANSLATION_TONES.map((tone) => (
                      <option key={tone} value={tone}>
                        {tone}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={onTranslate}
                    disabled={isTranslating || !state.transcript.trim()}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-700 bg-[#0B0F19] px-4 py-2 text-xs font-semibold text-slate-100 transition-colors hover:border-amber-500/70 hover:text-amber-300 disabled:opacity-45 whitespace-nowrap shrink-0"
                  >
                    {isTranslating ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
                    ) : (
                      <Languages className="h-3.5 w-3.5 text-amber-400" />
                    )}
                    {isTranslating ? 'Translating…' : '2. Translate to Khmer'}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-slate-400">
                <label className="inline-flex cursor-pointer items-center gap-2 select-none">
                  <input
                    type="checkbox"
                    checked={state.preserveDualSpeakers}
                    onChange={(e) => onPatchState({ preserveDualSpeakers: e.target.checked })}
                    className="h-4 w-4 rounded border-slate-700 bg-[#0B0F19] accent-amber-500"
                  />
                  <span>Preserve Speaker A / Speaker B dialogue turns</span>
                </label>
                <button
                  type="button"
                  onClick={onOpenScriptEditor}
                  className="text-amber-400 hover:text-amber-300 font-medium whitespace-nowrap"
                >
                  Open Full Script Editor
                </button>
              </div>

              {state.dialogueCues.length > 0 ? (
                <div className="space-y-4">
                  {/* Detected Cast Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-emerald-400">
                      Auto-detected {state.detectedCharacters.length} characters ·{' '}
                      {state.dialogueCues.length} timed dialogue cues
                    </span>
                    <button
                      type="button"
                      onClick={onClearCues}
                      className="text-xs font-medium text-slate-400 hover:text-slate-200 underline underline-offset-4"
                    >
                      Switch to Single Script
                    </button>
                  </div>

                  {/* Character Role Assignment Rows */}
                  {state.detectedCharacters.length > 0 && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {state.detectedCharacters.map((char) => (
                        <div
                          key={char.speakerId}
                          className="rounded-lg border border-slate-800 bg-[#0B0F19] p-3 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-100 truncate">
                              {char.displayName}
                            </span>
                            <span className="text-[11px] font-mono text-slate-400">
                              {char.speakerId}
                            </span>
                          </div>
                          {char.reason && (
                            <p className="text-[11px] text-slate-400 line-clamp-2">
                              {char.reason}
                            </p>
                          )}
                          <select
                            aria-label={`Assign voice for ${char.displayName}`}
                            value={char.voiceRoleId}
                            onChange={(e) =>
                              onUpdateCharacterRole(
                                char.speakerId,
                                e.target.value as CharacterRoleId
                              )
                            }
                            className="min-h-[36px] w-full rounded-md border border-slate-700 bg-[#111827] px-2.5 py-1 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
                          >
                            {CINEMA_ROLE_OPTIONS.map((opt) => (
                              <option key={opt.id} value={opt.id}>
                                {opt.khmerLabel} ({opt.englishLabel})
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Timed Dialogue Cues Table */}
                  <div className="divide-y divide-slate-800/90 rounded-lg border border-slate-800 bg-[#0B0F19]">
                    {state.dialogueCues.map((cue) => (
                      <div key={cue.id} className="p-3.5 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-xs tabular-nums text-amber-400">
                            {formatDuration(cue.startSec)} – {formatDuration(cue.endSec)}
                          </span>
                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              aria-label={`Voice role for cue ${cue.id}`}
                              value={cue.voiceRoleId}
                              onChange={(e) =>
                                onUpdateCue(cue.id, {
                                  voiceRoleId: e.target.value as CharacterRoleId,
                                })
                              }
                              className="min-h-[32px] rounded-md border border-slate-700 bg-[#111827] px-2 py-1 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
                            >
                              {CINEMA_ROLE_OPTIONS.map((opt) => (
                                <option key={opt.id} value={opt.id}>
                                  {opt.khmerLabel} ({opt.englishLabel})
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              aria-label={`Emotion for cue ${cue.id}`}
                              value={cue.emotion}
                              onChange={(e) =>
                                onUpdateCue(cue.id, { emotion: e.target.value })
                              }
                              placeholder="Emotion"
                              className="min-h-[32px] w-32 rounded-md border border-slate-800 bg-[#111827] px-2 py-1 text-xs text-slate-300 placeholder:text-slate-500 focus:border-amber-500/70 focus:outline-none"
                            />
                          </div>
                        </div>
                        {cue.sourceText && (
                          <p className="text-xs text-slate-400">{cue.sourceText}</p>
                        )}
                        <input
                          type="text"
                          aria-label={`Khmer script for cue ${cue.id}`}
                          value={cue.khmerText}
                          onChange={(e) =>
                            onUpdateCue(cue.id, { khmerText: e.target.value })
                          }
                          className="min-h-[38px] w-full rounded-md border border-slate-800 bg-[#111827] px-3 py-1.5 text-sm text-slate-50 focus:border-amber-500/70 focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  <textarea
                    value={state.khmerScript}
                    onChange={(e) => onPatchState({ khmerScript: e.target.value })}
                    rows={5}
                    placeholder="Editable Khmer dubbing script (ភាសាខ្មែរ)..."
                    className="w-full resize-y rounded-lg border border-slate-800 bg-[#0B0F19] p-3.5 text-[15px] leading-relaxed text-slate-50 placeholder:text-slate-500 focus:border-amber-500/70 focus:outline-none"
                  />
                  <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
                    <span>Editable before voice synthesis</span>
                    <span>{state.khmerScript.trim().length} characters</span>
                  </div>
                </>
              )}
            </div>

            {/* Step 3: Voice Synthesis */}
            <div className="border-t border-slate-800/90 pt-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-100">
                    03. Synthesize Khmer Voice Track
                  </h2>
                  <p className="text-xs text-slate-400">
                    {state.dialogueCues.length > 0
                      ? `Mixes ${state.dialogueCues.length} timed character lines using your Cinema Voice Library.`
                      : state.voiceEngine === 'voxcpm2'
                        ? 'Generates 48 kHz WAV audio with VoxCPM2 voice cloning and style control.'
                        : 'Generates 24 kHz WAV narration with Gemini 3.8 TTS.'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onGenerateVoice}
                  disabled={
                    isGeneratingVoice ||
                    (state.dialogueCues.length === 0 && !state.khmerScript.trim())
                  }
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-700 bg-[#0B0F19] px-4 py-2 text-xs font-semibold text-slate-100 transition-colors hover:border-amber-500/70 hover:text-amber-300 disabled:opacity-45 whitespace-nowrap shrink-0"
                >
                  {isGeneratingVoice ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5 text-amber-400" />
                  )}
                  {isGeneratingVoice
                    ? 'Generating Voice…'
                    : state.dialogueCues.length > 0
                      ? '3. Generate Movie Cast Voice'
                      : '3. Generate Khmer Voice'}
                </button>
              </div>

              {state.voiceAudioUrl && (
                <div className="rounded-lg border border-slate-800 bg-[#0B0F19] p-3.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 font-mono tabular-nums">
                    <span className="text-emerald-400 font-sans font-medium">
                      Voice track ready
                    </span>
                    <span>
                      {state.voiceDuration ? formatDuration(state.voiceDuration) : '—'} ·{' '}
                      {state.voiceSampleRate ? `${state.voiceSampleRate / 1000} kHz WAV` : 'WAV'} ·{' '}
                      {state.dialogueCues.length > 0
                        ? state.voiceEngineUsed === 'gemini'
                          ? 'Gemini Multi-Cast'
                          : 'VoxCPM2 Multi-Cast'
                        : state.voiceEngineUsed === 'voxcpm2'
                          ? state.referenceFile
                            ? 'VoxCPM2 Cloned'
                            : state.selectedLibraryRole
                              ? `Library: ${
                                  CINEMA_ROLE_OPTIONS.find(
                                    (r) => r.id === state.selectedLibraryRole
                                  )?.khmerLabel ?? state.selectedLibraryRole
                                }`
                              : 'VoxCPM2 Design'
                          : state.voiceMode === 'dual'
                            ? 'Dual speaker'
                            : state.voiceName}
                    </span>
                  </div>
                  <audio
                    key={state.voiceAudioUrl}
                    src={state.voiceAudioUrl}
                    controls
                    className="h-10 w-full"
                  />
                </div>
              )}
            </div>

            {/* Step 4: Render MP4 */}
            <div className="border-t border-slate-800/90 pt-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-100">
                    04. Render Dubbed MP4 Master
                  </h2>
                  <p className="text-xs text-slate-400">
                    Muxes video, Khmer voice, logo, and watermark into H.264 MP4.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onRenderMp4}
                  disabled={isRendering || !state.sourceVideoUrl || !state.voiceAudioUrl}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-amber-500 px-5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-45 whitespace-nowrap shrink-0"
                >
                  {isRendering ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  {isRendering ? `Rendering ${state.renderProgress}%` : '4. Render Dubbed MP4'}
                </button>
              </div>

              {(isRendering || state.renderStatus === 'done') && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className={state.renderStatus === 'done' ? 'text-emerald-400 font-medium' : 'text-slate-300'}>
                      {state.renderMessage}
                    </span>
                    <span className="font-mono tabular-nums text-amber-400">
                      {state.renderProgress}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full transition-[width] duration-200 ${
                        state.renderStatus === 'done' ? 'bg-emerald-500' : 'bg-amber-500'
                      }`}
                      style={{ width: `${state.renderProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {state.exportVideoUrl && (
                <div className="space-y-3 pt-1">
                  <video
                    key={state.exportVideoUrl}
                    src={state.exportVideoUrl}
                    controls
                    className="aspect-video w-full rounded-lg bg-black object-contain"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={onOpenExportReview}
                      className="text-xs font-medium text-slate-300 hover:text-slate-100 underline underline-offset-4"
                    >
                      Compare Side-by-Side
                    </button>
                    {state.downloadUrl && (
                      <a
                        href={state.downloadUrl}
                        download="khmer_dubbed.mp4"
                        className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400 whitespace-nowrap shrink-0"
                      >
                        <Download className="h-4 w-4" />
                        Download khmer_dubbed.mp4
                      </a>
                    )}
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN: Speaker Voice Profile & Branding Controls */}
        <div className="space-y-6 lg:col-span-5">
          {/* Voice Design Panel */}
          <section className="rounded-xl border border-slate-800 bg-[#111827] p-5 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-50">Speaker Voice Profile</h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Use VoxCPM2 for zero-shot voice cloning, or Gemini TTS for dual-speaker dubbing.
                </p>
              </div>
            </div>

            {/* Engine Segmented Toggle */}
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#0B0F19] p-1 border border-slate-800">
              <button
                type="button"
                onClick={() => onPatchState({ voiceEngine: 'voxcpm2', voiceMode: 'single' })}
                className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  state.voiceEngine === 'voxcpm2'
                    ? 'bg-slate-800 text-amber-400 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                VoxCPM2 Clone
              </button>
              <button
                type="button"
                onClick={() => onPatchState({ voiceEngine: 'gemini' })}
                className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  state.voiceEngine === 'gemini'
                    ? 'bg-slate-800 text-amber-400 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Gemini 3.8 TTS
              </button>
            </div>

            {/* Mode Segmented Toggle (Gemini supports Single or Dual-Speaker) */}
            {state.voiceEngine === 'gemini' && (
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#0B0F19] p-1 border border-slate-800">
                <button
                  type="button"
                  onClick={() => onPatchState({ voiceMode: 'single' })}
                  className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    state.voiceMode === 'single'
                      ? 'bg-slate-800 text-amber-400 font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Single Narrator
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onPatchState({ voiceMode: 'dual', preserveDualSpeakers: true })
                  }
                  className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    state.voiceMode === 'dual'
                      ? 'bg-slate-800 text-amber-400 font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Dual-Speaker Dialogue
                </button>
              </div>
            )}

            {/* Cinema Voice Library Preset */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="cinema-library-role"
                  className="block text-xs font-medium text-slate-300"
                >
                  Cinema Voice Library (8 pre-cloned roles)
                </label>
                <button
                  type="button"
                  onClick={onOpenVoiceLibrary}
                  className="text-xs font-medium text-amber-400 hover:text-amber-300 whitespace-nowrap"
                >
                  Browse 8 Voices
                </button>
              </div>
              <select
                id="cinema-library-role"
                value={state.selectedLibraryRole}
                onChange={(e) => {
                  const roleId = e.target.value as CharacterRoleId | '';
                  if (!roleId) {
                    onPatchState({ selectedLibraryRole: '' });
                    return;
                  }
                  const found = state.libraryVoices.find((v) => v.id === roleId);
                  onPatchState({
                    selectedLibraryRole: roleId,
                    referenceFile: null,
                    ...(found
                      ? {
                          voiceStyle: found.voiceStyle,
                          voiceName: found.prebuiltVoice,
                          referenceTranscript: found.sampleTranscript,
                        }
                      : {}),
                  });
                }}
                className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-[#0B0F19] px-3 py-2 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
              >
                <option value="">Custom / Manual Voice Profile</option>
                {CINEMA_ROLE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.khmerLabel} ({opt.englishLabel})
                  </option>
                ))}
              </select>
            </div>

            {/* Synthetic Voice Style */}
            <div className="space-y-2">
              <label
                htmlFor="voice-preset"
                className="block text-xs font-medium text-slate-300"
              >
                {state.voiceEngine === 'voxcpm2'
                  ? 'Voice design / control instruction'
                  : 'Synthetic voice style preset'}
              </label>
              <select
                id="voice-preset"
                value={
                  VOICE_STYLE_PRESETS.includes(
                    state.voiceStyle as (typeof VOICE_STYLE_PRESETS)[number]
                  )
                    ? state.voiceStyle
                    : 'custom'
                }
                onChange={(e) => {
                  if (e.target.value !== 'custom') {
                    onPatchState({ voiceStyle: e.target.value });
                  }
                }}
                className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-[#0B0F19] px-3 py-2 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
              >
                {VOICE_STYLE_PRESETS.map((preset) => (
                  <option key={preset} value={preset}>
                    {preset}
                  </option>
                ))}
                <option value="custom">Custom delivery direction</option>
              </select>

              <input
                type="text"
                aria-label="Custom voice delivery direction"
                value={state.voiceStyle}
                onChange={(e) => onPatchState({ voiceStyle: e.target.value })}
                placeholder="Describe pitch, pacing, and emotion..."
                className="min-h-[40px] w-full rounded-lg border border-slate-800 bg-[#0B0F19] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500/70 focus:outline-none"
              />
            </div>

            {/* VoxCPM2 Guidance & Denoise Controls */}
            {state.voiceEngine === 'voxcpm2' && (
              <div className="space-y-3 border-t border-slate-800/90 pt-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="cfg-slider" className="font-medium text-slate-300">
                      VoxCPM2 CFG guidance scale
                    </label>
                    <span className="font-mono tabular-nums text-amber-400">
                      {state.voxcpmCfg.toFixed(1)}
                    </span>
                  </div>
                  <input
                    id="cfg-slider"
                    type="range"
                    min={1.0}
                    max={3.5}
                    step={0.1}
                    value={state.voxcpmCfg}
                    onChange={(e) =>
                      onPatchState({ voxcpmCfg: Number(e.target.value) })
                    }
                    className="w-full accent-amber-500 cursor-pointer"
                  />
                </div>

                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300 select-none">
                  <input
                    type="checkbox"
                    checked={state.voxcpmDenoise}
                    onChange={(e) =>
                      onPatchState({ voxcpmDenoise: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-slate-700 bg-[#0B0F19] accent-amber-500"
                  />
                  <span>Denoise reference voice before cloning</span>
                </label>
              </div>
            )}

            {/* Primary Voice Timbre (Gemini TTS only) */}
            {state.voiceEngine === 'gemini' && (
              <div className="space-y-2">
                <label
                  htmlFor="primary-timbre"
                  className="block text-xs font-medium text-slate-300"
                >
                  {state.voiceMode === 'dual' ? 'Speaker A timbre' : 'Voice timbre'}
                </label>
                <select
                  id="primary-timbre"
                  value={state.voiceName}
                  onChange={(e) => onPatchState({ voiceName: e.target.value })}
                  className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-[#0B0F19] px-3 py-2 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
                >
                  {PREBUILT_VOICES.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Secondary Speaker Config when Gemini Dual Mode */}
            {state.voiceEngine === 'gemini' && state.voiceMode === 'dual' && (
              <div className="border-t border-slate-800/90 pt-4 space-y-3">
                <div className="space-y-2">
                  <label
                    htmlFor="secondary-timbre"
                    className="block text-xs font-medium text-slate-300"
                  >
                    Speaker B timbre
                  </label>
                  <select
                    id="secondary-timbre"
                    value={state.secondaryVoiceName}
                    onChange={(e) => onPatchState({ secondaryVoiceName: e.target.value })}
                    className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-[#0B0F19] px-3 py-2 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
                  >
                    {PREBUILT_VOICES.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor="secondary-style"
                    className="block text-xs font-medium text-slate-300"
                  >
                    Speaker B delivery direction
                  </label>
                  <input
                    id="secondary-style"
                    type="text"
                    value={state.secondaryStyle}
                    onChange={(e) => onPatchState({ secondaryStyle: e.target.value })}
                    placeholder="e.g. Conversational, gentle and clear"
                    className="min-h-[40px] w-full rounded-lg border border-slate-800 bg-[#0B0F19] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500/70 focus:outline-none"
                  />
                </div>
              </div>
            )}

            {/* Reference Voice Upload (Zero-shot Cloning on VoxCPM2 / Style Guidance on Gemini) */}
            <div className="border-t border-slate-800/90 pt-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300">
                  {state.voiceEngine === 'voxcpm2'
                    ? 'Clone voice reference audio (WAV / MP3 / M4A)'
                    : 'Optional reference voice sample (WAV / MP3 / M4A)'}
                </span>
                {state.referenceFile && (
                  <button
                    type="button"
                    onClick={() => onPatchState({ referenceFile: null })}
                    className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200"
                  >
                    <X className="h-3.5 w-3.5" />
                    Clear
                  </button>
                )}
              </div>

              <label className="flex min-h-[44px] cursor-pointer items-center justify-between rounded-lg border border-dashed border-slate-700 bg-[#0B0F19] px-3.5 py-2 text-xs text-slate-300 transition-colors hover:border-slate-500">
                <span className="truncate">
                  {state.referenceFile
                    ? state.referenceFile.name
                    : 'Choose reference voice clip (5–15s recommended)…'}
                </span>
                <span className="ml-3 font-medium text-amber-400 shrink-0">Browse</span>
                <input
                  type="file"
                  accept=".wav,.mp3,.m4a,.ogg"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0] ?? null;
                    onPatchState({
                      referenceFile: file,
                      ...(file
                        ? {
                            voiceEngine: 'voxcpm2',
                            voiceMode: 'single',
                            selectedLibraryRole: '',
                          }
                        : {}),
                    });
                  }}
                />
              </label>

              <textarea
                rows={2}
                value={state.referenceTranscript}
                onChange={(e) => onPatchState({ referenceTranscript: e.target.value })}
                placeholder="Reference voice transcript (optional — enables prompt-guided cloning in VoxCPM2)..."
                className="w-full resize-none rounded-lg border border-slate-800 bg-[#0B0F19] p-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500/70 focus:outline-none"
              />
              <p className="text-[11px] leading-relaxed text-slate-400">
                Only upload a voice you own or have explicit permission to clone.
              </p>
            </div>
          </section>

          {/* Watermark, Logo & Audio Mix Panel */}
          <section className="rounded-xl border border-slate-800 bg-[#111827] p-5 space-y-5">
            <div>
              <h2 className="text-base font-semibold text-slate-50">Export Branding & Audio Mix</h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Burned into the exported MP4 during FFmpeg encoding.
              </p>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="watermark-input"
                className="block text-xs font-medium text-slate-300"
              >
                Watermark text (bottom-left)
              </label>
              <input
                id="watermark-input"
                type="text"
                value={state.watermark}
                onChange={(e) => onPatchState({ watermark: e.target.value })}
                placeholder="Leave blank for no text watermark"
                className="min-h-[40px] w-full rounded-lg border border-slate-800 bg-[#0B0F19] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500/70 focus:outline-none"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300">
                  Channel logo overlay (bottom-right PNG)
                </span>
                {state.logoFile && (
                  <button
                    type="button"
                    onClick={() => handleLogoChange(null)}
                    className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200"
                  >
                    <X className="h-3.5 w-3.5" />
                    Remove
                  </button>
                )}
              </div>

              <label className="flex min-h-[44px] cursor-pointer items-center justify-between rounded-lg border border-dashed border-slate-700 bg-[#0B0F19] px-3.5 py-2 text-xs text-slate-300 transition-colors hover:border-slate-500">
                <span className="flex items-center gap-2 truncate">
                  {state.logoPreviewUrl ? (
                    <img
                      src={state.logoPreviewUrl}
                      alt="Channel logo preview"
                      className="h-6 w-6 rounded object-contain bg-slate-900"
                    />
                  ) : (
                    <ImagePlus className="h-4 w-4 text-slate-500 shrink-0" />
                  )}
                  <span className="truncate">
                    {state.logoFile ? state.logoFile.name : 'Upload PNG or WEBP logo…'}
                  </span>
                </span>
                <span className="ml-3 font-medium text-amber-400 shrink-0">Browse</span>
                <input
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp"
                  className="hidden"
                  onChange={(e) => handleLogoChange(e.target.files?.[0] ?? null)}
                />
              </label>
            </div>

            <div className="border-t border-slate-800/90 pt-4 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="ambience-slider" className="font-medium text-slate-300">
                  Original audio ambience mix
                </label>
                <span className="font-mono tabular-nums text-amber-400">
                  {Math.round(state.originalAudioMix * 100)}%
                </span>
              </div>
              <input
                id="ambience-slider"
                type="range"
                min={0}
                max={0.35}
                step={0.05}
                value={state.originalAudioMix}
                onChange={(e) =>
                  onPatchState({ originalAudioMix: Number(e.target.value) })
                }
                className="w-full accent-amber-500 cursor-pointer"
              />
              <p className="text-[11px] text-slate-400">
                0% fully replaces original audio; 10–20% preserves subtle background music or ambience.
              </p>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
