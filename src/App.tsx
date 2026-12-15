import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { ExportView } from './components/ExportView';
import { GuideView } from './components/GuideView';
import { ScriptView } from './components/ScriptView';
import { StudioWorkspace } from './components/StudioWorkspace';
import { TopBar } from './components/TopBar';
import { VoiceLibraryView } from './components/VoiceLibraryView';
import {
  SOURCE_LANGUAGES,
  TRANSLATION_TONES,
  VOICE_STYLE_PRESETS,
  type CharacterRoleId,
  type DetectedCharacter,
  type DialogueCue,
  type StudioState,
  type StudioTab,
  type VideoMetadata,
  type VoiceLibraryItem,
} from './types/studio';

interface Notice {
  type: 'error' | 'success';
  text: string;
}

const INITIAL_STATE: StudioState = {
  sessionId: null,
  sourceFilename: null,
  sourceVideoUrl: null,
  videoMetadata: null,

  sourceLanguage: SOURCE_LANGUAGES[0],
  translationTone: TRANSLATION_TONES[0],
  preserveDualSpeakers: false,

  transcript: '',
  khmerScript: '',

  detectedCharacters: [],
  dialogueCues: [],
  libraryVoices: [],
  selectedLibraryRole: '',

  voiceEngine: 'voxcpm2',
  voiceMode: 'single',
  voiceStyle: VOICE_STYLE_PRESETS[0],
  voiceName: 'Kore',
  secondaryVoiceName: 'Puck',
  secondaryStyle: 'Clear, expressive dialogue partner',
  referenceFile: null,
  referenceTranscript: '',
  voxcpmCfg: 2.0,
  voxcpmDenoise: false,

  voiceAudioUrl: null,
  voiceDuration: null,
  voiceSampleRate: null,
  voiceEngineUsed: null,
  voiceStyleUsed: null,

  watermark: 'Khmer Dubbed VIP',
  logoFile: null,
  logoPreviewUrl: null,
  originalAudioMix: 0,

  renderProgress: 0,
  renderStatus: 'idle',
  renderMessage: '',
  exportVideoUrl: null,
  downloadUrl: null,
};

export default function App() {
  const [activeTab, setActiveTab] = useState<StudioTab>('studio');
  const [state, setState] = useState<StudioState>(INITIAL_STATE);
  const [notice, setNotice] = useState<Notice | null>(null);

  const [isUploading, setIsUploading] = useState(false);
  const [isLoadingSample, setIsLoadingSample] = useState(false);
  const [isLoadingSampleScene, setIsLoadingSampleScene] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isAutoDetecting, setIsAutoDetecting] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [isGeneratingVoice, setIsGeneratingVoice] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const eventSourceRef = useRef<EventSource | null>(null);

  useEffect(() => {
    return () => {
      eventSourceRef.current?.close();
    };
  }, []);

  const patchState = useCallback((patch: Partial<StudioState>) => {
    setState((prev) => ({ ...prev, ...patch }));
  }, []);

  const showNotice = useCallback((type: Notice['type'], text: string) => {
    setNotice({ type, text });
  }, []);

  const fetchLibraryVoices = useCallback(async (sessionId: string | null) => {
    try {
      const qs = sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : '';
      const res = await fetch(`/api/library/voices${qs}`);
      if (!res.ok) return;
      const data = (await res.json()) as { voices?: VoiceLibraryItem[] };
      if (Array.isArray(data.voices)) {
        setState((prev) => ({ ...prev, libraryVoices: data.voices! }));
      }
    } catch {
      // ignore background library fetch failures
    }
  }, []);

  useEffect(() => {
    void fetchLibraryVoices(state.sessionId);
  }, [fetchLibraryVoices, state.sessionId]);

  const handleUploadVideo = async (file: File) => {
    setNotice(null);
    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append('video', file);
      if (state.sessionId) {
        formData.append('sessionId', state.sessionId);
      }
      const res = await fetch('/api/video/upload', {
        method: 'POST',
        body: formData,
      });
      const data = (await res.json()) as {
        sessionId?: string;
        filename?: string;
        videoUrl?: string;
        metadata?: VideoMetadata;
        error?: string;
      };
      if (!res.ok || !data.sessionId) {
        throw new Error(data.error || 'Video upload failed.');
      }
      patchState({
        sessionId: data.sessionId,
        sourceFilename: data.filename ?? file.name,
        sourceVideoUrl: data.videoUrl ?? null,
        videoMetadata: data.metadata ?? null,
        detectedCharacters: [],
        dialogueCues: [],
        voiceAudioUrl: null,
        exportVideoUrl: null,
        downloadUrl: null,
        renderStatus: 'idle',
        renderProgress: 0,
      });
      showNotice('success', `Loaded ${data.filename ?? file.name}`);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Video upload failed.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleLoadSample = async () => {
    setNotice(null);
    setIsLoadingSample(true);
    try {
      const res = await fetch('/api/video/sample', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: state.sessionId }),
      });
      const data = (await res.json()) as {
        sessionId?: string;
        filename?: string;
        videoUrl?: string;
        metadata?: VideoMetadata;
        error?: string;
      };
      if (!res.ok || !data.sessionId) {
        throw new Error(data.error || 'Failed to prepare sample clip.');
      }
      patchState({
        sessionId: data.sessionId,
        sourceFilename: data.filename ?? 'sample_reel.mp4',
        sourceVideoUrl: data.videoUrl ?? null,
        videoMetadata: data.metadata ?? null,
        detectedCharacters: [],
        dialogueCues: [],
        voiceAudioUrl: null,
        exportVideoUrl: null,
        downloadUrl: null,
        renderStatus: 'idle',
        renderProgress: 0,
      });
      showNotice('success', 'Sample clip loaded. Click Auto-Detect Cast & Voices or 1. Transcribe Video.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to prepare sample clip.');
    } finally {
      setIsLoadingSample(false);
    }
  };

  const handleLoadSampleScene = async () => {
    setNotice(null);
    setIsLoadingSampleScene(true);
    try {
      const res = await fetch('/api/video/sample-scene', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: state.sessionId }),
      });
      const data = (await res.json()) as {
        sessionId?: string;
        filename?: string;
        videoUrl?: string;
        metadata?: VideoMetadata;
        error?: string;
      };
      if (!res.ok || !data.sessionId) {
        throw new Error(data.error || 'Failed to prepare 3-voice movie scene.');
      }
      patchState({
        sessionId: data.sessionId,
        sourceFilename: data.filename ?? 'movie_scene_3_characters.mp4',
        sourceVideoUrl: data.videoUrl ?? null,
        videoMetadata: data.metadata ?? null,
        detectedCharacters: [],
        dialogueCues: [],
        voiceAudioUrl: null,
        exportVideoUrl: null,
        downloadUrl: null,
        renderStatus: 'idle',
        renderProgress: 0,
      });
      showNotice('success', '3-voice movie scene loaded. Click Auto-Detect Cast & Voices to map all 3 characters.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to prepare movie scene.');
    } finally {
      setIsLoadingSampleScene(false);
    }
  };

  const handleTranscribe = async () => {
    if (!state.sessionId) {
      showNotice('error', 'Import a video or load the sample clip first.');
      return;
    }
    setNotice(null);
    setIsTranscribing(true);
    try {
      const res = await fetch('/api/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: state.sessionId,
          sourceLanguage: state.sourceLanguage,
        }),
      });
      const data = (await res.json()) as {
        transcript?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Transcription failed.');
      }
      patchState({ transcript: data.transcript ?? '' });
      showNotice('success', 'Transcription complete. Ready to translate to Khmer.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Transcription failed.');
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleAutoDetectCast = async () => {
    if (!state.sessionId) {
      showNotice('error', 'Import a video or load the 3-voice movie scene first.');
      return;
    }
    setNotice(null);
    setIsAutoDetecting(true);
    try {
      const res = await fetch('/api/autodetect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: state.sessionId,
          sourceLanguage: state.sourceLanguage,
          tone: state.translationTone,
        }),
      });
      const data = (await res.json()) as {
        characters?: DetectedCharacter[];
        cues?: DialogueCue[];
        fullSourceTranscript?: string;
        fullKhmerScript?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Cast auto-detection failed.');
      }
      const chars = Array.isArray(data.characters) ? data.characters : [];
      const cues = Array.isArray(data.cues) ? data.cues : [];
      patchState({
        detectedCharacters: chars,
        dialogueCues: cues,
        transcript: data.fullSourceTranscript ?? '',
        khmerScript: data.fullKhmerScript ?? '',
      });
      showNotice(
        'success',
        `Detected ${chars.length} character(s) and ${cues.length} timed Khmer dialogue cues.`
      );
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Cast auto-detection failed.');
    } finally {
      setIsAutoDetecting(false);
    }
  };

  const handleUpdateCharacterRole = (speakerId: string, voiceRoleId: CharacterRoleId) => {
    setState((prev) => ({
      ...prev,
      detectedCharacters: prev.detectedCharacters.map((c) =>
        c.speakerId === speakerId ? { ...c, voiceRoleId } : c
      ),
      dialogueCues: prev.dialogueCues.map((cue) =>
        cue.speakerId === speakerId ? { ...cue, voiceRoleId } : cue
      ),
    }));
  };

  const handleUpdateCue = (cueId: string, patch: Partial<DialogueCue>) => {
    setState((prev) => ({
      ...prev,
      dialogueCues: prev.dialogueCues.map((cue) =>
        cue.id === cueId ? { ...cue, ...patch } : cue
      ),
    }));
  };

  const handleClearCues = () => {
    patchState({ detectedCharacters: [], dialogueCues: [] });
  };

  const handleTranslate = async () => {
    if (!state.transcript.trim()) {
      showNotice('error', 'Transcribe or paste source dialogue first.');
      return;
    }
    setNotice(null);
    setIsTranslating(true);
    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transcript: state.transcript,
          tone: state.translationTone,
          preserveDualSpeakers: state.preserveDualSpeakers || state.voiceMode === 'dual',
        }),
      });
      const data = (await res.json()) as {
        translation?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Translation failed.');
      }
      patchState({ khmerScript: data.translation ?? '' });
      showNotice('success', 'Khmer dubbing script is ready.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Translation failed.');
    } finally {
      setIsTranslating(false);
    }
  };

  const handleGenerateVoice = async () => {
    const hasCues = state.dialogueCues.length > 0;
    if (!hasCues && !state.khmerScript.trim()) {
      showNotice('error', 'Enter or translate a Khmer script before generating speech.');
      return;
    }
    setNotice(null);
    setIsGeneratingVoice(true);
    try {
      const activeSession = state.sessionId || `script_${Date.now()}`;

      if (hasCues) {
        const res = await fetch('/api/voice/generate-movie', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId: activeSession,
            cues: state.dialogueCues,
            engine: state.voiceEngine,
            cfgValue: state.voxcpmCfg,
            denoise: state.voxcpmDenoise,
          }),
        });
        const data = (await res.json()) as {
          audioUrl?: string;
          durationSeconds?: number;
          sampleRate?: number;
          engineUsed?: string;
          cueCount?: number;
          error?: string;
        };
        if (!res.ok || !data.audioUrl) {
          throw new Error(data.error || 'Multi-character voice generation failed.');
        }
        patchState({
          sessionId: activeSession,
          voiceAudioUrl: data.audioUrl,
          voiceDuration: data.durationSeconds ?? null,
          voiceSampleRate: data.sampleRate ?? 48000,
          voiceEngineUsed: data.engineUsed ?? state.voiceEngine,
          voiceStyleUsed: `${data.cueCount ?? state.dialogueCues.length} timed cast cues`,
        });
        showNotice(
          'success',
          `Multi-character Khmer movie voice track ready (${data.cueCount ?? state.dialogueCues.length} cues).`
        );
        return;
      }

      const formData = new FormData();
      formData.append('sessionId', activeSession);
      formData.append('text', state.khmerScript);
      formData.append('engine', state.voiceEngine);
      formData.append('voiceStyle', state.voiceStyle);
      formData.append('voiceName', state.voiceName);
      formData.append('mode', state.voiceMode);
      formData.append('secondaryVoiceName', state.secondaryVoiceName);
      formData.append('secondaryStyle', state.secondaryStyle);
      formData.append('cfgValue', String(state.voxcpmCfg));
      formData.append('denoise', String(state.voxcpmDenoise));
      if (state.selectedLibraryRole) {
        formData.append('libraryRoleId', state.selectedLibraryRole);
      }
      if (state.referenceTranscript.trim()) {
        formData.append('referenceTranscript', state.referenceTranscript.trim());
      }
      if (state.referenceFile) {
        formData.append('referenceAudio', state.referenceFile);
      }

      const res = await fetch('/api/voice/generate', {
        method: 'POST',
        body: formData,
      });
      const data = (await res.json()) as {
        audioUrl?: string;
        durationSeconds?: number;
        sampleRate?: number;
        engineUsed?: string;
        styleUsed?: string;
        error?: string;
      };
      if (!res.ok || !data.audioUrl) {
        throw new Error(data.error || 'Voice generation failed.');
      }
      patchState({
        sessionId: activeSession,
        voiceAudioUrl: data.audioUrl,
        voiceDuration: data.durationSeconds ?? null,
        voiceSampleRate: data.sampleRate ?? 48000,
        voiceEngineUsed: data.engineUsed ?? state.voiceEngine,
        voiceStyleUsed: data.styleUsed ?? null,
      });
      showNotice(
        'success',
        data.engineUsed === 'voxcpm2'
          ? 'VoxCPM2 voice track generated.'
          : 'Khmer voice track generated.'
      );
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Voice generation failed.');
    } finally {
      setIsGeneratingVoice(false);
    }
  };

  const handleSelectVoiceForStudio = (voice: VoiceLibraryItem) => {
    patchState({
      selectedLibraryRole: voice.id,
      voiceStyle: voice.voiceStyle,
      voiceName: voice.prebuiltVoice,
      referenceTranscript: voice.sampleTranscript,
      referenceFile: null,
      voiceMode: 'single',
    });
    setActiveTab('studio');
    showNotice('success', `Selected "${voice.khmerLabel}" (${voice.englishLabel}) for dubbing.`);
  };

  const handleUploadCustomVoice = async (
    roleId: CharacterRoleId,
    file: File,
    transcript: string
  ) => {
    setNotice(null);
    const activeSession = state.sessionId || `lib_${Date.now()}`;
    try {
      const formData = new FormData();
      formData.append('sessionId', activeSession);
      formData.append('roleId', roleId);
      formData.append('transcript', transcript);
      formData.append('referenceAudio', file);

      const res = await fetch('/api/library/custom', {
        method: 'POST',
        body: formData,
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save custom actor voice.');
      }
      if (!state.sessionId) {
        patchState({ sessionId: activeSession });
      }
      await fetchLibraryVoices(activeSession);
      showNotice('success', 'Custom actor voice saved for this character role.');
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error ? err.message : 'Failed to save custom actor voice.'
      );
    }
  };

  const handleResetCustomVoice = async (roleId: CharacterRoleId) => {
    if (!state.sessionId) return;
    setNotice(null);
    try {
      const res = await fetch(
        `/api/library/custom/${encodeURIComponent(state.sessionId)}/${encodeURIComponent(roleId)}`,
        { method: 'DELETE' }
      );
      if (!res.ok) {
        throw new Error('Failed to reset custom voice.');
      }
      await fetchLibraryVoices(state.sessionId);
      showNotice('success', 'Restored built-in studio character voice.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to reset voice.');
    }
  };

  const handleAuditionVoice = async (
    roleId: CharacterRoleId,
    testText: string
  ): Promise<string | null> => {
    setNotice(null);
    const activeSession = state.sessionId || `aud_${Date.now()}`;
    try {
      const res = await fetch('/api/library/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: activeSession,
          roleId,
          text: testText,
          engine: state.voiceEngine,
          cfgValue: state.voxcpmCfg,
          denoise: state.voxcpmDenoise,
        }),
      });
      const data = (await res.json()) as {
        sessionId?: string;
        audioUrl?: string;
        error?: string;
      };
      if (!res.ok || !data.audioUrl) {
        throw new Error(data.error || 'Voice audition failed.');
      }
      if (!state.sessionId && data.sessionId) {
        patchState({ sessionId: data.sessionId });
      }
      return data.audioUrl;
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Voice audition failed.');
      return null;
    }
  };

  const handleRenderMp4 = async () => {
    if (!state.sessionId || !state.sourceVideoUrl || !state.voiceAudioUrl) {
      showNotice('error', 'Load a video and generate the Khmer voice track before rendering.');
      return;
    }
    setNotice(null);
    eventSourceRef.current?.close();
    patchState({
      renderStatus: 'rendering',
      renderProgress: 1,
      renderMessage: 'Preparing FFmpeg pipeline…',
    });

    try {
      const formData = new FormData();
      formData.append('sessionId', state.sessionId);
      formData.append('watermark', state.watermark);
      formData.append('originalAudioMix', String(state.originalAudioMix));
      if (state.logoFile) {
        formData.append('logoFile', state.logoFile);
      }

      const res = await fetch('/api/render', {
        method: 'POST',
        body: formData,
      });
      const data = (await res.json()) as { jobId?: string; error?: string };
      if (!res.ok || !data.jobId) {
        throw new Error(data.error || 'Failed to start render.');
      }

      const es = new EventSource(`/api/render/progress/${data.jobId}`);
      eventSourceRef.current = es;

      es.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data) as {
            status: 'queued' | 'rendering' | 'done' | 'error';
            progress?: number;
            message?: string;
            error?: string;
            exportUrl?: string;
            downloadUrl?: string;
          };
          if (payload.status === 'done') {
            es.close();
            patchState({
              renderStatus: 'done',
              renderProgress: 100,
              renderMessage: 'Render complete — 100%',
              exportVideoUrl: payload.exportUrl ?? null,
              downloadUrl: payload.downloadUrl ?? null,
            });
            showNotice('success', 'Dubbed MP4 exported and ready for download.');
          } else if (payload.status === 'error') {
            es.close();
            patchState({
              renderStatus: 'error',
              renderMessage: 'Render failed',
            });
            showNotice('error', payload.error || 'FFmpeg render failed.');
          } else {
            patchState({
              renderStatus: 'rendering',
              renderProgress: payload.progress ?? 1,
              renderMessage: payload.message ?? 'Encoding MP4…',
            });
          }
        } catch {
          // Ignore malformed keepalive frames
        }
      };

      es.onerror = () => {
        es.close();
      };
    } catch (err) {
      patchState({
        renderStatus: 'error',
        renderMessage: 'Render failed',
      });
      showNotice('error', err instanceof Error ? err.message : 'Failed to start render.');
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0F19] text-slate-100">
      <input
        ref={fileInputRef}
        type="file"
        accept=".mp4,.mov,.mkv,.webm,video/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            handleUploadVideo(file);
            e.target.value = '';
          }
        }}
      />

      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onTriggerUpload={() => fileInputRef.current?.click()}
        isUploading={isUploading}
      />

      {notice && (
        <div className="mx-auto max-w-[1440px] px-6 pt-5">
          <div
            role="status"
            className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-xs font-medium ${
              notice.type === 'error'
                ? 'border-rose-900/70 bg-rose-950/50 text-rose-200'
                : 'border-emerald-900/70 bg-emerald-950/40 text-emerald-200'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {notice.type === 'error' ? (
                <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              )}
              <span>{notice.text}</span>
            </div>
            <button
              type="button"
              aria-label="Dismiss message"
              onClick={() => setNotice(null)}
              className="rounded p-1 text-slate-400 hover:text-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <main>
        {activeTab === 'studio' && (
          <StudioWorkspace
            state={state}
            onPatchState={patchState}
            onUploadVideo={handleUploadVideo}
            onLoadSample={handleLoadSample}
            onLoadSampleScene={handleLoadSampleScene}
            onTranscribe={handleTranscribe}
            onAutoDetectCast={handleAutoDetectCast}
            onTranslate={handleTranslate}
            onGenerateVoice={handleGenerateVoice}
            onRenderMp4={handleRenderMp4}
            onUpdateCharacterRole={handleUpdateCharacterRole}
            onUpdateCue={handleUpdateCue}
            onClearCues={handleClearCues}
            onOpenVoiceLibrary={() => setActiveTab('library')}
            onOpenScriptEditor={() => setActiveTab('script')}
            onOpenExportReview={() => setActiveTab('export')}
            isUploading={isUploading}
            isLoadingSample={isLoadingSample}
            isLoadingSampleScene={isLoadingSampleScene}
            isTranscribing={isTranscribing}
            isAutoDetecting={isAutoDetecting}
            isTranslating={isTranslating}
            isGeneratingVoice={isGeneratingVoice}
            onTriggerUploadInput={() => fileInputRef.current?.click()}
          />
        )}

        {activeTab === 'library' && (
          <VoiceLibraryView
            voices={state.libraryVoices}
            selectedRole={state.selectedLibraryRole}
            voiceEngine={state.voiceEngine}
            onSelectVoiceForStudio={handleSelectVoiceForStudio}
            onUploadCustomVoice={handleUploadCustomVoice}
            onResetCustomVoice={handleResetCustomVoice}
            onAuditionVoice={handleAuditionVoice}
          />
        )}

        {activeTab === 'script' && (
          <ScriptView
            state={state}
            onUpdateTranscript={(val) => patchState({ transcript: val })}
            onUpdateKhmerScript={(val) => patchState({ khmerScript: val })}
            onUpdateCharacterRole={handleUpdateCharacterRole}
            onUpdateCue={handleUpdateCue}
            onClearCues={handleClearCues}
            onTranslate={handleTranslate}
            onGenerateVoice={handleGenerateVoice}
            isTranslating={isTranslating}
            isGeneratingVoice={isGeneratingVoice}
          />
        )}

        {activeTab === 'export' && (
          <ExportView
            state={state}
            onRender={handleRenderMp4}
            onGoToStudio={() => setActiveTab('studio')}
          />
        )}

        {activeTab === 'guide' && <GuideView />}
      </main>
    </div>
  );
}
