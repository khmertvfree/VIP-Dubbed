import { useState } from 'react';
import { Loader2, RotateCcw, Upload, Volume2 } from 'lucide-react';
import type { CharacterRoleId, VoiceLibraryItem } from '../types/studio';

interface VoiceLibraryViewProps {
  voices: VoiceLibraryItem[];
  selectedRole: CharacterRoleId | '';
  voiceEngine: 'voxcpm2' | 'gemini';
  onSelectVoiceForStudio: (role: VoiceLibraryItem) => void;
  onUploadCustomVoice: (roleId: CharacterRoleId, file: File, transcript: string) => Promise<void>;
  onResetCustomVoice: (roleId: CharacterRoleId) => Promise<void>;
  onAuditionVoice: (roleId: CharacterRoleId, testText: string) => Promise<string | null>;
}

export function VoiceLibraryView({
  voices,
  selectedRole,
  voiceEngine,
  onSelectVoiceForStudio,
  onUploadCustomVoice,
  onResetCustomVoice,
  onAuditionVoice,
}: VoiceLibraryViewProps) {
  const [testKhmerText, setTestKhmerText] = useState(
    'សួស្តី! យប់នេះទោះបីជាផ្លូវឆ្ងាយយ៉ាងណា ក៏ខ្ញុំនឹងការពារអ្នកជានិច្ច។'
  );
  const [auditioningId, setAuditioningId] = useState<CharacterRoleId | null>(null);
  const [auditionUrls, setAuditionUrls] = useState<Record<string, string>>({});
  const [uploadingId, setUploadingId] = useState<CharacterRoleId | null>(null);
  const [customTranscripts, setCustomTranscripts] = useState<Record<string, string>>({});

  const handleAudition = async (roleId: CharacterRoleId) => {
    setAuditioningId(roleId);
    try {
      const url = await onAuditionVoice(roleId, testKhmerText);
      if (url) {
        setAuditionUrls((prev) => ({ ...prev, [roleId]: url }));
      }
    } finally {
      setAuditioningId(null);
    }
  };

  const handleCustomUpload = async (roleId: CharacterRoleId, file: File | undefined) => {
    if (!file) return;
    setUploadingId(roleId);
    try {
      await onUploadCustomVoice(roleId, file, customTranscripts[roleId] ?? '');
    } finally {
      setUploadingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800/80 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-50">
            Cinema Character Voice Library
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            8 pre-cloned character archetypes ready for movie dubbing, auto-cast matching, or custom actor replacement.
          </p>
        </div>
        <div className="text-xs text-slate-400 font-mono">
          Active engine: {voiceEngine === 'voxcpm2' ? 'VoxCPM2 Zero-Shot Cloning (48 kHz)' : 'Gemini 3.8 TTS'}
        </div>
      </div>

      {/* Audition Script Bar */}
      <section className="rounded-xl border border-slate-800 bg-[#111827] p-5 space-y-2">
        <label htmlFor="audition-line" className="block text-xs font-medium text-slate-300">
          Khmer audition test line (used when clicking Test in Khmer on any character below)
        </label>
        <input
          id="audition-line"
          type="text"
          value={testKhmerText}
          onChange={(e) => setTestKhmerText(e.target.value)}
          placeholder="Enter a Khmer movie line to test character voices..."
          className="min-h-[42px] w-full rounded-lg border border-slate-800 bg-[#0B0F19] px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500/70 focus:outline-none"
        />
      </section>

      {/* 8-Voice Character Grid */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
        {voices.map((voice) => {
          const isSelected = selectedRole === voice.id;
          const isAuditioning = auditioningId === voice.id;
          const isUploading = uploadingId === voice.id;
          const auditionUrl = auditionUrls[voice.id];

          return (
            <article
              key={voice.id}
              className={`flex flex-col justify-between rounded-xl border bg-[#111827] p-5 transition-colors ${
                isSelected ? 'border-amber-500/80' : 'border-slate-800'
              }`}
            >
              <div className="space-y-3">
                <div>
                  <h2 className="text-base font-bold text-slate-50">{voice.khmerLabel}</h2>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {voice.englishLabel} · {voice.isCustom ? 'Custom actor clone' : 'Studio cloned · 48 kHz'}
                  </p>
                </div>

                <p className="text-xs leading-relaxed text-slate-300">{voice.description}</p>

                <div className="space-y-1.5 pt-1">
                  <span className="block text-[11px] font-medium text-slate-400">
                    Reference clone clip
                  </span>
                  <audio
                    key={voice.previewUrl}
                    src={voice.previewUrl}
                    controls
                    preload="none"
                    className="h-9 w-full"
                  />
                </div>

                {auditionUrl && (
                  <div className="space-y-1.5 border-t border-slate-800/80 pt-3">
                    <span className="block text-[11px] font-medium text-emerald-400">
                      Khmer audition output
                    </span>
                    <audio key={auditionUrl} src={auditionUrl} controls className="h-9 w-full" />
                  </div>
                )}
              </div>

              <div className="mt-5 space-y-2.5 border-t border-slate-800/80 pt-4">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleAudition(voice.id)}
                    disabled={isAuditioning}
                    className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-[#0B0F19] px-3 py-1.5 text-xs font-medium text-slate-100 transition-colors hover:border-amber-500/70 hover:text-amber-300 disabled:opacity-50 whitespace-nowrap"
                  >
                    {isAuditioning ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5 text-amber-400" />
                    )}
                    {isAuditioning ? 'Testing…' : 'Test Khmer'}
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectVoiceForStudio(voice)}
                    className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      isSelected
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                    }`}
                  >
                    {isSelected ? 'Selected' : 'Use Voice'}
                  </button>
                </div>

                <div className="space-y-2 pt-1">
                  <input
                    type="text"
                    value={customTranscripts[voice.id] ?? ''}
                    onChange={(e) =>
                      setCustomTranscripts((prev) => ({ ...prev, [voice.id]: e.target.value }))
                    }
                    placeholder="Optional actor transcript…"
                    className="min-h-[34px] w-full rounded-lg border border-slate-800 bg-[#0B0F19] px-2.5 py-1 text-[11px] text-slate-200 placeholder:text-slate-500 focus:border-amber-500/70 focus:outline-none"
                  />

                  <div className="flex items-center gap-2">
                    <label className="flex min-h-[36px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-800 bg-[#0B0F19] px-2.5 py-1.5 text-[11px] font-medium text-slate-300 transition-colors hover:border-slate-600 hover:text-slate-100">
                      {isUploading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      <span>{isUploading ? 'Saving…' : 'Clone Custom Actor'}</span>
                      <input
                        type="file"
                        accept=".wav,.mp3,.m4a,.ogg"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          void handleCustomUpload(voice.id, file);
                          e.target.value = '';
                        }}
                      />
                    </label>

                    {voice.isCustom && (
                      <button
                        type="button"
                        onClick={() => void onResetCustomVoice(voice.id)}
                        title="Reset to built-in studio voice"
                        className="inline-flex min-h-[36px] items-center justify-center rounded-lg border border-slate-800 bg-[#0B0F19] px-2.5 text-slate-400 hover:border-slate-600 hover:text-slate-100"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
