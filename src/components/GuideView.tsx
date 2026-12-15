export function GuideView() {
  return (
    <div className="mx-auto max-w-[1040px] px-6 py-8 space-y-8">
      <div className="border-b border-slate-800/80 pb-5">
        <h1 className="text-2xl font-bold tracking-tight text-slate-50">
          Khmer Dubbed VIP Workflow Guide
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Practical production notes for transcribing, translating, voice designing, and mastering MP4 exports.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <section className="rounded-xl border border-slate-800 bg-[#111827] p-6 space-y-3">
          <h2 className="text-base font-semibold text-slate-100">01. Import and Audio Extraction</h2>
          <p className="text-sm leading-relaxed text-slate-300">
            Upload MP4, MOV, MKV, or WEBM files up to 250 MB. When you start transcription, FFmpeg
            extracts a compact 16 kHz mono MP3 audio track on the server so speech recognition runs
            cleanly without transferring raw video frames.
          </p>
          <p className="text-xs text-slate-400">
            Tip: Use Load Sample Clip in the Dubbing Studio to test the full pipeline immediately.
          </p>
        </section>

        <section className="rounded-xl border border-slate-800 bg-[#111827] p-6 space-y-3">
          <h2 className="text-base font-semibold text-slate-100">02. Natural Khmer Translation</h2>
          <p className="text-sm leading-relaxed text-slate-300">
            The translation pass converts dialogue into spoken Khmer (ភាសាខ្មែរ) matching your
            selected tone. Always review the editable Khmer script to adjust character names,
            honorifics, and sentence pacing before generating audio.
          </p>
        </section>

        <section className="rounded-xl border border-slate-800 bg-[#111827] p-6 space-y-3">
          <h2 className="text-base font-semibold text-slate-100">03. VoxCPM2 Voice Cloning and Dual Speakers</h2>
          <p className="text-sm leading-relaxed text-slate-300">
            Select <strong className="text-slate-100">VoxCPM2 Clone</strong> to generate 48 kHz audio
            or upload a 5–15 second WAV/MP3/M4A reference clip for zero-shot voice cloning (add the
            reference transcript for prompt-guided cloning). Switch to{' '}
            <strong className="text-slate-100">Gemini 3.8 TTS</strong> for dual-speaker dialogue
            using <code className="font-mono text-amber-300">Speaker A:</code> and{' '}
            <code className="font-mono text-amber-300">Speaker B:</code>. Only upload voices you own
            or have explicit permission to clone.
          </p>
        </section>

        <section className="rounded-xl border border-slate-800 bg-[#111827] p-6 space-y-3">
          <h2 className="text-base font-semibold text-slate-100">04. Watermark, Mixing, and MP4 Render</h2>
          <p className="text-sm leading-relaxed text-slate-300">
            FFmpeg encodes an H.264 + AAC MP4 with optional bottom-left text watermark and
            bottom-right PNG logo overlay. Use the Original Audio Ambience slider to keep subtle
            background music or sound effects underneath your Khmer dubbing track.
          </p>
        </section>
      </div>

      <section className="rounded-xl border border-slate-800 bg-[#111827] p-6 space-y-2">
        <h2 className="text-sm font-semibold text-slate-100">Scope & Production Notes</h2>
        <p className="text-sm leading-relaxed text-slate-400">
          This studio generates a continuous single-speaker or alternating dual-speaker Khmer voice
          track aligned to your video duration. For feature-length films requiring frame-accurate
          lip-sync or multi-scene timecode splitting, process scenes in 2–5 minute segments for best
          pacing.
        </p>
      </section>
    </div>
  );
}
