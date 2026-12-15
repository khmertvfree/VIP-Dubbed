import { useState } from 'react';
import { Check, Copy, Languages, Volume2 } from 'lucide-react';
import {
  CINEMA_ROLE_OPTIONS,
  formatDuration,
  type CharacterRoleId,
  type DialogueCue,
  type StudioState,
} from '../types/studio';

interface ScriptViewProps {
  state: StudioState;
  onUpdateTranscript: (val: string) => void;
  onUpdateKhmerScript: (val: string) => void;
  onUpdateCharacterRole: (speakerId: string, voiceRoleId: CharacterRoleId) => void;
  onUpdateCue: (cueId: string, patch: Partial<DialogueCue>) => void;
  onClearCues: () => void;
  onTranslate: () => void;
  onGenerateVoice: () => void;
  isTranslating: boolean;
  isGeneratingVoice: boolean;
}

export function ScriptView({
  state,
  onUpdateTranscript,
  onUpdateKhmerScript,
  onUpdateCharacterRole,
  onUpdateCue,
  onClearCues,
  onTranslate,
  onGenerateVoice,
  isTranslating,
  isGeneratingVoice,
}: ScriptViewProps) {
  const [copiedSource, setCopiedSource] = useState(false);
  const [copiedKhmer, setCopiedKhmer] = useState(false);

  const copyText = async (text: string, which: 'source' | 'khmer') => {
    if (!text.trim()) return;
    await navigator.clipboard.writeText(text);
    if (which === 'source') {
      setCopiedSource(true);
      setTimeout(() => setCopiedSource(false), 1800);
    } else {
      setCopiedKhmer(true);
      setTimeout(() => setCopiedKhmer(false), 1800);
    }
  };

  const insertDualTemplate = () => {
    const template =
      'Speaker A: សួស្តី! ថ្ងៃនេះយើងនឹងទៅទស្សនាតំបន់ភ្នំដ៏ស្រស់ស្អាត។\nSpeaker B: ពិតជាអស្ចារ្យណាស់ តោះចេញដំណើរឥឡូវនេះ។';
    onUpdateKhmerScript(state.khmerScript.trim() ? `${state.khmerScript.trim()}\n${template}` : template);
  };

  const sourceWordCount = state.transcript.trim() ? state.transcript.trim().split(/\s+/).length : 0;
  const khmerCharCount = state.khmerScript.trim().length;

  return (
    <div className="mx-auto max-w-[1440px] px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800/80 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-50">
            Transcript, Cast Assignment & Khmer Script
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Refine character voice roles, timestamps, and spoken Khmer phrasing before synthesizing the voice track.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onTranslate}
            disabled={isTranslating || !state.transcript.trim()}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-700 bg-[#111827] px-4 py-2 text-xs font-semibold text-slate-100 transition-colors hover:border-slate-600 hover:bg-slate-800 disabled:opacity-45 whitespace-nowrap shrink-0"
          >
            <Languages className="h-4 w-4 text-amber-400" />
            {isTranslating ? 'Translating…' : 'Translate to Khmer'}
          </button>

          <button
            type="button"
            onClick={onGenerateVoice}
            disabled={
              isGeneratingVoice ||
              (state.dialogueCues.length === 0 && !state.khmerScript.trim())
            }
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-45 whitespace-nowrap shrink-0"
          >
            <Volume2 className="h-4 w-4" />
            {isGeneratingVoice
              ? 'Generating Voice…'
              : state.dialogueCues.length > 0
                ? 'Generate Movie Cast Voice'
                : 'Generate Khmer Voice'}
          </button>
        </div>
      </div>

      {state.dialogueCues.length > 0 && (
        <section className="rounded-xl border border-slate-800 bg-[#111827] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Auto-Detected Cast & Timed Dialogue Cues
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                {state.detectedCharacters.length} detected speakers · {state.dialogueCues.length} timed lines
              </p>
            </div>
            <button
              type="button"
              onClick={onClearCues}
              className="text-xs font-medium text-slate-400 hover:text-slate-200 underline underline-offset-4"
            >
              Clear Cast Timeline
            </button>
          </div>

          {state.detectedCharacters.length > 0 && (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {state.detectedCharacters.map((char) => (
                <div
                  key={char.speakerId}
                  className="rounded-lg border border-slate-800 bg-[#0B0F19] p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-100">
                      {char.displayName}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">
                      {char.speakerId}
                    </span>
                  </div>
                  {char.reason && (
                    <p className="text-[11px] text-slate-400">{char.reason}</p>
                  )}
                  <select
                    aria-label={`Assign library role for ${char.displayName}`}
                    value={char.voiceRoleId}
                    onChange={(e) =>
                      onUpdateCharacterRole(char.speakerId, e.target.value as CharacterRoleId)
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

          <div className="divide-y divide-slate-800/90 rounded-lg border border-slate-800 bg-[#0B0F19]">
            {state.dialogueCues.map((cue) => (
              <div
                key={cue.id}
                className="grid grid-cols-1 gap-3 p-4 lg:grid-cols-12 lg:items-center"
              >
                <div className="lg:col-span-2 font-mono text-xs tabular-nums text-amber-400">
                  {formatDuration(cue.startSec)} – {formatDuration(cue.endSec)}
                </div>

                <div className="flex flex-wrap items-center gap-2 lg:col-span-4">
                  <select
                    aria-label={`Voice role for cue ${cue.id}`}
                    value={cue.voiceRoleId}
                    onChange={(e) =>
                      onUpdateCue(cue.id, {
                        voiceRoleId: e.target.value as CharacterRoleId,
                      })
                    }
                    className="min-h-[36px] flex-1 rounded-md border border-slate-700 bg-[#111827] px-2.5 py-1 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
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
                    onChange={(e) => onUpdateCue(cue.id, { emotion: e.target.value })}
                    placeholder="Emotion"
                    className="min-h-[36px] w-28 rounded-md border border-slate-800 bg-[#111827] px-2.5 py-1 text-xs text-slate-300 focus:border-amber-500/70 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5 lg:col-span-6">
                  {cue.sourceText && (
                    <p className="text-xs text-slate-400">{cue.sourceText}</p>
                  )}
                  <input
                    type="text"
                    aria-label={`Khmer line for cue ${cue.id}`}
                    value={cue.khmerText}
                    onChange={(e) => onUpdateCue(cue.id, { khmerText: e.target.value })}
                    className="min-h-[38px] w-full rounded-md border border-slate-800 bg-[#111827] px-3 py-1.5 text-sm text-slate-50 focus:border-amber-500/70 focus:outline-none"
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Source Transcript Panel */}
        <section className="flex flex-col rounded-xl border border-slate-800 bg-[#111827] p-5">
          <div className="mb-3 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">Source Transcript</h2>
              <p className="mt-0.5 text-xs text-slate-400 tabular-nums">
                {sourceWordCount} words · {state.sourceLanguage}
              </p>
            </div>
            <button
              type="button"
              onClick={() => copyText(state.transcript, 'source')}
              disabled={!state.transcript.trim()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0B0F19] px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-slate-700 hover:text-slate-100 disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              {copiedSource ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedSource ? 'Copied' : 'Copy'}
            </button>
          </div>

          <textarea
            value={state.transcript}
            onChange={(e) => onUpdateTranscript(e.target.value)}
            placeholder="Transcribe an uploaded video in the Dubbing Studio or paste dialogue here to translate into Khmer..."
            className="min-h-[340px] w-full flex-1 resize-y rounded-lg border border-slate-800 bg-[#0B0F19] p-4 text-sm leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-amber-500/70 focus:outline-none"
          />
        </section>

        {/* Khmer Translation Script Panel */}
        <section className="flex flex-col rounded-xl border border-slate-800 bg-[#111827] p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">Khmer Dubbing Script</h2>
              <p className="mt-0.5 text-xs text-slate-400 tabular-nums">
                {khmerCharCount} characters · {state.voiceMode === 'dual' ? 'Dual-speaker format' : 'Single narrator'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={insertDualTemplate}
                className="inline-flex min-h-[36px] items-center rounded-lg border border-slate-800 bg-[#0B0F19] px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-slate-700 hover:text-slate-100 whitespace-nowrap shrink-0"
              >
                Insert Dialogue Example
              </button>
              <button
                type="button"
                onClick={() => copyText(state.khmerScript, 'khmer')}
                disabled={!state.khmerScript.trim()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0B0F19] px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-slate-700 hover:text-slate-100 disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                {copiedKhmer ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedKhmer ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          <textarea
            value={state.khmerScript}
            onChange={(e) => onUpdateKhmerScript(e.target.value)}
            placeholder="Your Khmer translation (ភាសាខ្មែរ) will appear here. Edit freely for natural dubbing cadence..."
            className="min-h-[340px] w-full flex-1 resize-y rounded-lg border border-slate-800 bg-[#0B0F19] p-4 text-[15px] leading-relaxed text-slate-50 placeholder:text-slate-500 focus:border-amber-500/70 focus:outline-none"
          />
        </section>
      </div>
    </div>
  );
}
