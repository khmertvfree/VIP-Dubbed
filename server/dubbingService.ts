import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { execFile, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import {
  ROLE_ID_SET,
  getLibraryPreset,
  resolveCharacterVoiceSample,
  type CharacterRoleId,
} from './voiceLibrary.ts';

const execFileAsync = promisify(execFile);

export const WORKSPACE_ROOT = path.resolve(os.tmpdir(), 'khmer-dubbed-vip');
fs.mkdirSync(WORKSPACE_ROOT, { recursive: true });

const SESSION_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;

export interface VideoMetadata {
  duration: number;
  width: number;
  height: number;
  hasAudio: boolean;
  videoCodec: string;
  audioCodec: string | null;
  sizeBytes: number;
}

export interface RenderJobState {
  id: string;
  sessionId: string;
  progress: number;
  status: 'queued' | 'rendering' | 'done' | 'error';
  message: string;
  error?: string;
}

export const renderJobs = new Map<string, RenderJobState>();

function getApiKey(): string {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) {
    throw new Error('GEMINI_API_KEY is not configured in Settings > Secrets.');
  }
  return key;
}

let cachedAi: GoogleGenAI | null = null;
let cachedTtsAi: GoogleGenAI | null = null;
let cachedKey: string | null = null;

function getAiClient(): GoogleGenAI {
  const key = getApiKey();
  if (!cachedAi || cachedKey !== key) {
    cachedKey = key;
    cachedAi = new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedTtsAi = new GoogleGenAI({
      apiKey: key,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAi;
}

function getTtsAiClient(): GoogleGenAI {
  getAiClient();
  if (!cachedTtsAi) {
    throw new Error('TTS client failed to initialize.');
  }
  return cachedTtsAi;
}

function isTransientApiError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const status = (err as { status?: number })?.status;
  if (status === 503 || status === 502 || status === 500 || status === 429) {
    return true;
  }
  return (
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('high demand') ||
    msg.includes('INTERNAL') ||
    msg.includes('ETIMEDOUT') ||
    msg.includes('ECONNRESET')
  );
}

async function withRetry<T>(
  operation: () => Promise<T>,
  attempts = 3,
  baseDelayMs = 1200
): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await operation();
    } catch (err) {
      lastError = err;
      if (!isTransientApiError(err) || i === attempts - 1) {
        throw err;
      }
      const jitter = Math.floor(Math.random() * 400);
      const waitMs = baseDelayMs * Math.pow(2, i) + jitter;
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
  }
  throw lastError;
}

export function createSessionId(): string {
  return crypto.randomBytes(12).toString('hex');
}

export function getSessionDir(sessionId: string): string {
  if (!SESSION_ID_RE.test(sessionId)) {
    throw new Error('Invalid session identifier.');
  }
  const resolved = path.resolve(WORKSPACE_ROOT, sessionId);
  if (!resolved.startsWith(WORKSPACE_ROOT + path.sep)) {
    throw new Error('Invalid session path.');
  }
  fs.mkdirSync(resolved, { recursive: true });
  return resolved;
}

export function resolveSessionFile(sessionId: string, fileName: string): string {
  const sessionDir = getSessionDir(sessionId);
  const safeName = path.basename(fileName).replace(/[^a-zA-Z0-9_.-]/g, '_');
  if (!safeName) {
    throw new Error('Invalid filename.');
  }
  const resolved = path.resolve(sessionDir, safeName);
  if (!resolved.startsWith(sessionDir + path.sep)) {
    throw new Error('Path escapes session directory.');
  }
  return resolved;
}

export function cleanupExpiredSessions(maxAgeMs = 2 * 60 * 60 * 1000): void {
  try {
    const now = Date.now();
    const entries = fs.readdirSync(WORKSPACE_ROOT, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const fullPath = path.resolve(WORKSPACE_ROOT, entry.name);
      if (!fullPath.startsWith(WORKSPACE_ROOT + path.sep)) continue;
      const stat = fs.statSync(fullPath);
      if (now - stat.mtimeMs > maxAgeMs) {
        fs.rmSync(fullPath, { recursive: true, force: true });
      }
    }
  } catch {
    // Non-fatal cleanup sweep
  }
}

export async function probeMedia(filePath: string): Promise<VideoMetadata> {
  const stat = fs.statSync(filePath);
  const { stdout } = await execFileAsync('ffprobe', [
    '-v',
    'error',
    '-print_format',
    'json',
    '-show_format',
    '-show_streams',
    filePath,
  ]);
  const parsed = JSON.parse(stdout) as {
    format?: { duration?: string };
    streams?: Array<{
      codec_type?: string;
      codec_name?: string;
      width?: number;
      height?: number;
    }>;
  };
  const streams = parsed.streams ?? [];
  const videoStream = streams.find((s) => s.codec_type === 'video');
  const audioStream = streams.find((s) => s.codec_type === 'audio');
  const duration = Math.max(Number(parsed.format?.duration ?? 0) || 0, 0.1);
  return {
    duration,
    width: videoStream?.width ?? 1280,
    height: videoStream?.height ?? 720,
    hasAudio: Boolean(audioStream),
    videoCodec: videoStream?.codec_name ?? 'unknown',
    audioCodec: audioStream?.codec_name ?? null,
    sizeBytes: stat.size,
  };
}

export async function extractAudioToMp3(videoPath: string, audioOutPath: string): Promise<number> {
  await execFileAsync('ffmpeg', [
    '-y',
    '-i',
    videoPath,
    '-vn',
    '-ac',
    '1',
    '-ar',
    '16000',
    '-b:a',
    '64k',
    audioOutPath,
  ]);
  return fs.statSync(audioOutPath).size;
}

export async function transcribeAudioFile(
  audioPath: string,
  sourceLanguageHint?: string
): Promise<string> {
  const stat = fs.statSync(audioPath);
  if (stat.size > 20 * 1024 * 1024) {
    throw new Error(
      'Extracted audio exceeds 20 MB. Please trim the video to a shorter clip before transcribing.'
    );
  }
  const base64Audio = fs.readFileSync(audioPath).toString('base64');
  const ai = getAiClient();
  const hint =
    sourceLanguageHint && sourceLanguageHint !== 'Auto-detect'
      ? `The primary spoken language is ${sourceLanguageHint}. `
      : '';
  const promptText =
    hint +
    'Transcribe all spoken dialogue accurately in the original language. If there are multiple distinct speakers, separate their turns clearly (e.g. "Speaker A: ..." and "Speaker B: ..."). Return only the transcript text.';

  const models = ['gemini-3.5-transcribe', 'gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
  let lastErr: unknown;
  for (const model of models) {
    try {
      const response = await withRetry(() =>
        ai.models.generateContent({
          model,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: 'audio/mp3',
                  data: base64Audio,
                },
              },
              { text: promptText },
            ],
          },
        })
      );
      return (response.text ?? '').trim();
    } catch (err) {
      lastErr = err;
      if (!isTransientApiError(err)) throw err;
    }
  }
  throw lastErr;
}

export async function translateToKhmer(
  transcript: string,
  tone = 'Natural cinema dubbing',
  preserveDualSpeakers = false
): Promise<string> {
  const ai = getAiClient();
  const speakerInstruction = preserveDualSpeakers
    ? 'Preserve any speaker labels at the start of lines (for example "Speaker A:" or "Speaker B:") so dual-speaker voice synthesis can match each turn.'
    : 'Preserve dialogue order cleanly line by line.';
  const prompt =
    `Translate the following dialogue into natural, fluent spoken Khmer (ភាសាខ្មែរ) suitable for ${tone}. ` +
    `Preserve meaning, character names, emotional nuance, and pacing. Do not summarize or add commentary. ` +
    `${speakerInstruction} Return only the Khmer dubbing script.\n\n${transcript}`;

  const candidates: Array<{ model: string; thinkingLevel: ThinkingLevel }> = [
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW },
    { model: 'gemini-3.5-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL },
  ];

  let lastErr: unknown;
  for (const candidate of candidates) {
    try {
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: candidate.model,
          contents: prompt,
          config: {
            thinkingConfig: { thinkingLevel: candidate.thinkingLevel },
          },
        })
      );
      const text = (response.text ?? '').trim();
      if (!text) {
        throw new Error('Translation model returned an empty response. Please try again.');
      }
      return text;
    } catch (err) {
      lastErr = err;
      if (!isTransientApiError(err)) throw err;
    }
  }
  throw lastErr;
}

export async function describeReferenceVoice(
  audioPath: string,
  mimeType: string,
  referenceTranscript?: string
): Promise<string> {
  const ai = getAiClient();
  const base64 = fs.readFileSync(audioPath).toString('base64');
  const transcriptNote = referenceTranscript
    ? `Reference transcript: "${referenceTranscript}". `
    : '';
  const promptText =
    transcriptNote +
    'Describe the vocal delivery characteristics of this speaker in 1 concise phrase (under 18 words) covering pitch, warmth, pace, and tone for voice direction (e.g. "Warm baritone voice, steady cinema narration pace, calm and clear"). Do not guess identity or age.';

  const candidates: Array<{ model: string; thinkingLevel: ThinkingLevel }> = [
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW },
    { model: 'gemini-3.5-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL },
  ];

  let lastErr: unknown;
  for (const candidate of candidates) {
    try {
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: candidate.model,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: base64,
                },
              },
              { text: promptText },
            ],
          },
          config: {
            thinkingConfig: { thinkingLevel: candidate.thinkingLevel },
          },
        })
      );
      return (response.text ?? '').trim();
    } catch (err) {
      lastErr = err;
      if (!isTransientApiError(err)) throw err;
    }
  }
  throw lastErr;
}

function splitScriptChunks(text: string, maxChars = 1100): string[] {
  const trimmed = text.trim();
  if (trimmed.length <= maxChars) return [trimmed];
  const sentences = trimmed.split(/(?<=[.!?\u17D4\n])\s+/);
  const chunks: string[] = [];
  let current = '';
  for (const s of sentences) {
    if (!s) continue;
    if ((current + ' ' + s).trim().length > maxChars && current) {
      chunks.push(current.trim());
      current = s;
    } else {
      current = current ? `${current} ${s}` : s;
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks.length > 0 ? chunks : [trimmed];
}

function concatWavBuffers(wavBuffers: Buffer[]): Buffer {
  if (wavBuffers.length === 1) return wavBuffers[0];
  const first = wavBuffers[0];
  if (first.length < 44) return Buffer.concat(wavBuffers);
  const header = Buffer.from(first.subarray(0, 44));
  const pcmParts = wavBuffers.map((b) => (b.length > 44 ? b.subarray(44) : b));
  const totalPcmBytes = pcmParts.reduce((acc, p) => acc + p.length, 0);
  header.writeUInt32LE(36 + totalPcmBytes, 4);
  header.writeUInt32LE(totalPcmBytes, 40);
  return Buffer.concat([header, ...pcmParts]);
}

export interface VoiceGenOptions {
  text: string;
  voiceStyle: string;
  voiceName: string;
  mode: 'single' | 'dual';
  secondaryVoiceName?: string;
  secondaryStyle?: string;
}

interface ParsedTurn {
  speaker: 'A' | 'B';
  line: string;
}

function parseDualTurns(text: string): ParsedTurn[] | null {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const turns: ParsedTurn[] = [];
  const labelRe = /^(Speaker\s*([AB12])|[^:\n]{1,24})\s*[:：]\s*(.+)$/i;
  let firstSpeakerName: string | null = null;

  for (const line of lines) {
    const match = line.match(labelRe);
    if (!match) {
      if (turns.length > 0) {
        turns[turns.length - 1].line += ' ' + line;
      }
      continue;
    }
    const rawSpeaker = match[1].trim();
    if (!firstSpeakerName) firstSpeakerName = rawSpeaker;
    const isSecond =
      /^(speaker\s*[b2]|person\s*2|b|2)$/i.test(rawSpeaker) ||
      (rawSpeaker !== firstSpeakerName && !/^(speaker\s*[a1]|person\s*1|a|1)$/i.test(rawSpeaker));
    turns.push({
      speaker: isSecond ? 'B' : 'A',
      line: match[3].trim(),
    });
  }
  const hasA = turns.some((t) => t.speaker === 'A');
  const hasB = turns.some((t) => t.speaker === 'B');
  return hasA && hasB ? turns : null;
}

export async function generateKhmerVoiceWav(
  outputPath: string,
  options: VoiceGenOptions
): Promise<{ sampleRate: number; modeUsed: 'single' | 'dual' }> {
  const ttsAi = getTtsAiClient();
  const validVoices = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr']);
  const primaryVoice = validVoices.has(options.voiceName) ? options.voiceName : 'Kore';
  const secondaryVoice =
    options.secondaryVoiceName && validVoices.has(options.secondaryVoiceName)
      ? options.secondaryVoiceName
      : primaryVoice === 'Puck'
        ? 'Kore'
        : 'Puck';

  if (options.mode === 'dual') {
    const turns = parseDualTurns(options.text);
    if (turns && turns.length >= 2) {
      const parts = turns.map((turn) => ({
        text: `${turn.speaker === 'A' ? 'Speaker A' : 'Speaker B'}: ${turn.line}`,
        speechMetadata: {
          speaker: turn.speaker === 'A' ? 'Speaker A' : 'Speaker B',
          style:
            turn.speaker === 'A'
              ? options.voiceStyle || 'Natural, expressive primary speaker'
              : options.secondaryStyle || 'Clear, distinct dialogue partner',
        },
      }));

      const response = await withRetry(() =>
        ttsAi.models.generateContent({
          model: 'gemini-3.8-flash-tts',
          contents: [{ role: 'user', parts }],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              multiSpeakerVoiceConfig: {
                speakerVoiceConfigs: [
                  {
                    speaker: 'Speaker A',
                    voiceConfig: { prebuiltVoiceConfig: { voiceName: primaryVoice } },
                  },
                  {
                    speaker: 'Speaker B',
                    voiceConfig: { prebuiltVoiceConfig: { voiceName: secondaryVoice } },
                  },
                ],
              },
            },
          },
        })
      );
      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        throw new Error('Gemini TTS returned no audio data for dual-speaker script.');
      }
      fs.writeFileSync(outputPath, Buffer.from(base64Audio, 'base64'));
      return { sampleRate: 24000, modeUsed: 'dual' };
    }
  }

  const chunks = splitScriptChunks(options.text);
  const wavBuffers: Buffer[] = [];

  for (const chunk of chunks) {
    const ttsModels = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'];
    let base64Audio: string | undefined;
    let lastErr: unknown;

    for (const model of ttsModels) {
      try {
        const response = await withRetry(() =>
          ttsAi.models.generateContent({
            model,
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: chunk,
                    speechMetadata: {
                      style: options.voiceStyle || 'Natural, clear spoken Khmer narration',
                    },
                  },
                ],
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: primaryVoice },
                },
              },
            },
          })
        );
        base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        if (base64Audio) break;
      } catch (err) {
        lastErr = err;
        if (!isTransientApiError(err)) throw err;
      }
    }

    if (!base64Audio) {
      if (lastErr) throw lastErr;
      throw new Error('Gemini TTS returned no audio data.');
    }
    wavBuffers.push(Buffer.from(base64Audio, 'base64'));
  }

  const combined = concatWavBuffers(wavBuffers);
  fs.writeFileSync(outputPath, combined);
  return { sampleRate: 24000, modeUsed: 'single' };
}

export interface VoxCpm2Options {
  sessionId: string;
  text: string;
  controlInstruction: string;
  referenceAudioPath?: string | null;
  referenceTranscript?: string;
  cfgValue?: number;
  denoise?: boolean;
}

function parseGradioSseOutput(sseText: string): { url?: string; path?: string } {
  const lines = sseText.split(/\r?\n/);
  let currentEvent = '';
  for (const line of lines) {
    if (line.startsWith('event:')) {
      currentEvent = line.slice(6).trim();
    } else if (line.startsWith('data:')) {
      const payload = line.slice(5).trim();
      if (currentEvent === 'error') {
        let msg = payload || 'VoxCPM2 generation failed.';
        try {
          const parsedErr = JSON.parse(payload) as { message?: string };
          if (parsedErr?.message) msg = parsedErr.message;
        } catch {
          // keep raw payload
        }
        throw new Error(`VoxCPM2 error: ${msg}`);
      }
      if (currentEvent === 'complete') {
        const parsed = JSON.parse(payload) as Array<{ url?: string; path?: string }>;
        const item = parsed?.[0];
        if (!item || (!item.url && !item.path)) {
          throw new Error('VoxCPM2 returned no audio output.');
        }
        return item;
      }
    }
  }
  throw new Error('VoxCPM2 stream ended without an audio result.');
}

export async function generateVoxCpm2VoiceWav(
  outputPath: string,
  options: VoxCpm2Options
): Promise<{ sampleRate: number }> {
  const rawBase = process.env.VOXCPM2_SPACE_URL?.trim() || 'https://openbmb-voxcpm-demo.hf.space';
  const parsedUrl = new URL(rawBase);
  if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
    throw new Error('Invalid VOXCPM2_SPACE_URL protocol.');
  }
  const spaceUrl = rawBase.replace(/\/+$/, '');

  let gradioRefPath: string | null = null;
  if (options.referenceAudioPath && fs.existsSync(options.referenceAudioPath)) {
    const cleanRefWav = resolveSessionFile(options.sessionId, 'reference_clean.wav');
    await execFileAsync('ffmpeg', [
      '-y',
      '-i',
      options.referenceAudioPath,
      '-ac',
      '1',
      '-ar',
      '48000',
      '-c:a',
      'pcm_s16le',
      cleanRefWav,
    ]);

    const uploadForm = new FormData();
    uploadForm.append(
      'files',
      new Blob([fs.readFileSync(cleanRefWav)], { type: 'audio/wav' }),
      'reference_voice.wav'
    );

    const upRes = await withRetry(async () => {
      const r = await fetch(`${spaceUrl}/gradio_api/upload`, {
        method: 'POST',
        body: uploadForm,
      });
      if (!r.ok) {
        throw new Error(`VoxCPM2 upload failed (${r.status}).`);
      }
      return r;
    });
    const uploadedPaths = (await upRes.json()) as string[];
    if (!Array.isArray(uploadedPaths) || !uploadedPaths[0]) {
      throw new Error('VoxCPM2 upload did not return a file reference.');
    }
    gradioRefPath = uploadedPaths[0];
  }

  const chunks = splitScriptChunks(options.text, 650);
  const wavBuffers: Buffer[] = [];
  const cfg = Number.isFinite(options.cfgValue)
    ? Math.min(Math.max(Number(options.cfgValue), 1.0), 4.0)
    : 2.0;
  const cleanRefText = options.referenceTranscript?.trim() || '';
  const usePromptText = Boolean(gradioRefPath && cleanRefText);

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const callRes = await withRetry(async () => {
      const r = await fetch(`${spaceUrl}/gradio_api/call/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          data: [
            chunk,
            options.controlInstruction?.trim() || '',
            gradioRefPath ? { path: gradioRefPath, meta: { _type: 'gradio.FileData' } } : null,
            usePromptText,
            usePromptText ? cleanRefText : '',
            cfg,
            false,
            Boolean(options.denoise),
          ],
        }),
      });
      if (!r.ok) {
        throw new Error(`VoxCPM2 request failed (${r.status}).`);
      }
      return r;
    });

    const callJson = (await callRes.json()) as { event_id?: string };
    if (!callJson.event_id) {
      throw new Error('VoxCPM2 did not return an event ID.');
    }

    const sseRes = await fetch(`${spaceUrl}/gradio_api/call/generate/${callJson.event_id}`);
    if (!sseRes.ok) {
      throw new Error(`VoxCPM2 stream failed (${sseRes.status}).`);
    }
    const sseText = await sseRes.text();
    const audioMeta = parseGradioSseOutput(sseText);

    const fileUrl = audioMeta.url
      ? audioMeta.url
      : `${spaceUrl}/gradio_api/file=${encodeURIComponent(audioMeta.path || '')}`;
    if (!fileUrl.startsWith(spaceUrl + '/')) {
      throw new Error('Unexpected VoxCPM2 audio download host.');
    }

    const audioRes = await fetch(fileUrl);
    if (!audioRes.ok) {
      throw new Error(`Failed to download VoxCPM2 audio (${audioRes.status}).`);
    }
    const rawBuf = Buffer.from(await audioRes.arrayBuffer());
    const tmpIn = resolveSessionFile(options.sessionId, `vox_chunk_${i}.audio`);
    const tmpWav = resolveSessionFile(options.sessionId, `vox_chunk_${i}.wav`);
    fs.writeFileSync(tmpIn, rawBuf);
    await execFileAsync('ffmpeg', [
      '-y',
      '-i',
      tmpIn,
      '-ac',
      '1',
      '-ar',
      '48000',
      '-c:a',
      'pcm_s16le',
      tmpWav,
    ]);
    wavBuffers.push(fs.readFileSync(tmpWav));
    fs.rmSync(tmpIn, { force: true });
    fs.rmSync(tmpWav, { force: true });
  }

  const combined = concatWavBuffers(wavBuffers);
  fs.writeFileSync(outputPath, combined);
  return { sampleRate: 48000 };
}

function escapeDrawtext(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/:/g, '\\:')
    .replace(/'/g, "\\'")
    .replace(/%/g, '\\%');
}

function findDrawtextFont(): string | null {
  const candidates = [
    '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

export async function startRenderJob(params: {
  sessionId: string;
  videoPath: string;
  voicePath: string;
  outputPath: string;
  watermark: string;
  logoPath: string | null;
  originalAudioMix: number; // 0 to 0.4
}): Promise<RenderJobState> {
  const meta = await probeMedia(params.videoPath);
  const totalSeconds = Math.max(meta.duration, 0.1);
  const jobId = crypto.randomBytes(10).toString('hex');

  const job: RenderJobState = {
    id: jobId,
    sessionId: params.sessionId,
    progress: 0,
    status: 'rendering',
    message: 'Starting FFmpeg encode...',
  };
  renderJobs.set(jobId, job);

  const args: string[] = ['-y', '-i', params.videoPath, '-i', params.voicePath];
  const filters: string[] = [];
  let currentVideo = '[0:v]';

  if (params.logoPath && fs.existsSync(params.logoPath)) {
    args.push('-i', params.logoPath);
    filters.push('[2:v]scale=w=min(140\\,iw):h=-1[logo]');
    filters.push('[0:v][logo]overlay=W-w-24:H-h-24[v0]');
    currentVideo = '[v0]';
  }

  const cleanWatermark = params.watermark.trim();
  if (cleanWatermark) {
    const safeText = escapeDrawtext(cleanWatermark);
    const fontPath = findDrawtextFont();
    const fontOpt = fontPath ? `fontfile=${fontPath}:` : '';
    const draw = `drawtext=${fontOpt}text='${safeText}':fontcolor=white:fontsize=26:box=1:boxcolor=black@0.55:boxborderw=10:x=24:y=H-th-24`;
    filters.push(`${currentVideo}${draw}[vout]`);
    currentVideo = '[vout]';
  }

  let audioMap = '1:a';
  if (meta.hasAudio && params.originalAudioMix > 0.01) {
    const duck = Math.min(Math.max(params.originalAudioMix, 0.02), 0.4).toFixed(2);
    filters.push(`[0:a]volume=${duck}[orig]`);
    filters.push(`[1:a]volume=1.0[dub]`);
    filters.push('[orig][dub]amix=inputs=2:duration=longest:dropout_transition=2[aout]');
    audioMap = '[aout]';
  }

  if (filters.length > 0) {
    args.push('-filter_complex', filters.join(';'));
  }

  args.push(
    '-map',
    currentVideo === '[0:v]' ? '0:v' : currentVideo,
    '-map',
    audioMap,
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '23',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-movflags',
    '+faststart',
    '-shortest',
    '-progress',
    'pipe:1',
    '-nostats',
    params.outputPath
  );

  const proc = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] });
  let stderrTail = '';

  proc.stdout.setEncoding('utf8');
  proc.stdout.on('data', (chunk: string) => {
    for (const line of chunk.split(/\r?\n/)) {
      if (line.startsWith('out_time_ms=')) {
        const ms = Number(line.split('=')[1]);
        if (!Number.isNaN(ms)) {
          const secs = ms / 1_000_000;
          const pct = Math.min(99, Math.max(1, Math.round((secs / totalSeconds) * 100)));
          job.progress = pct;
          job.message = `Encoding MP4… ${pct}%`;
        }
      } else if (line.startsWith('progress=end')) {
        job.progress = 100;
        job.message = 'Finalizing container…';
      }
    }
  });

  proc.stderr.setEncoding('utf8');
  proc.stderr.on('data', (chunk: string) => {
    stderrTail = (stderrTail + chunk).slice(-3500);
  });

  proc.on('close', (code) => {
    if (code === 0 && fs.existsSync(params.outputPath)) {
      job.progress = 100;
      job.status = 'done';
      job.message = 'Export complete';
    } else {
      job.status = 'error';
      job.message = 'FFmpeg render failed';
      job.error = stderrTail || `FFmpeg exited with code ${code}`;
    }
  });

  proc.on('error', (err) => {
    job.status = 'error';
    job.message = 'FFmpeg process error';
    job.error = err.message;
  });

  return job;
}

export async function generateSampleVideo(sessionId: string): Promise<{
  videoPath: string;
  metadata: VideoMetadata;
}> {
  const videoPath = resolveSessionFile(sessionId, 'source_sample_cinema.mp4');
  const speechWavPath = resolveSessionFile(sessionId, 'sample_speech.wav');

  // Try generating real spoken sample dialogue with Gemini TTS so transcription is authentic
  let hasRealSpeech = false;
  if (process.env.GEMINI_API_KEY?.trim()) {
    try {
      const ttsAi = getTtsAiClient();
      const response = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: 'Welcome to Phnom Penh at sunset. Every story comes alive when it speaks your language.',
                speechMetadata: { style: 'Warm, cinematic documentary narrator' },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Charon' } },
          },
        },
      });
      const b64 = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (b64) {
        fs.writeFileSync(speechWavPath, Buffer.from(b64, 'base64'));
        hasRealSpeech = true;
      }
    } catch {
      hasRealSpeech = false;
    }
  }

  const fontPath = findDrawtextFont();
  const fontOpt = fontPath ? `fontfile=${fontPath}:` : '';
  const vf = [
    'color=c=#0f172a:s=1280x720:d=15',
    `drawbox=x=80:y=80:w=1120:h=560:color=#1e293b@0.8:t=2`,
    `drawtext=${fontOpt}text='KHMER DUBBED VIP · SAMPLE REEL':fontcolor=#f59e0b:fontsize=36:x=(w-text_w)/2:y=290`,
    `drawtext=${fontOpt}text='Original English Narration · 1280x720':fontcolor=#cbd5e1:fontsize=22:x=(w-text_w)/2:y=355`,
  ].join(',');

  if (hasRealSpeech && fs.existsSync(speechWavPath)) {
    await execFileAsync('ffmpeg', [
      '-y',
      '-f',
      'lavfi',
      '-i',
      vf,
      '-i',
      speechWavPath,
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-shortest',
      videoPath,
    ]);
  } else {
    await execFileAsync('ffmpeg', [
      '-y',
      '-f',
      'lavfi',
      '-i',
      vf,
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=440:duration=6',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-shortest',
      videoPath,
    ]);
  }

  const metadata = await probeMedia(videoPath);
  return { videoPath, metadata };
}

export interface DetectedCharacter {
  speakerId: string;
  displayName: string;
  voiceRoleId: CharacterRoleId;
  reason: string;
}

export interface DialogueCue {
  id: string;
  startSec: number;
  endSec: number;
  speakerId: string;
  voiceRoleId: CharacterRoleId;
  emotion: string;
  sourceText: string;
  khmerText: string;
}

export interface AutoDetectResult {
  characters: DetectedCharacter[];
  cues: DialogueCue[];
  transcript: string;
  khmerScript: string;
}

export async function autoDetectCastAndCues(
  sessionId: string,
  videoPath: string,
  sourceLanguageHint?: string,
  tone = 'Natural cinema dubbing'
): Promise<AutoDetectResult> {
  const ai = getAiClient();
  const proxyPath = resolveSessionFile(sessionId, 'proxy_analysis.mp4');

  // Create a compact 2fps video + 16kHz audio proxy (<=14MB) so Gemini can see characters and hear voices
  try {
    await execFileAsync('ffmpeg', [
      '-y',
      '-i',
      videoPath,
      '-vf',
      "scale='min(640,iw)':-2,fps=2",
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '32',
      '-ac',
      '1',
      '-ar',
      '16000',
      '-b:a',
      '48k',
      '-fs',
      '14000000',
      proxyPath,
    ]);
  } catch {
    // Fallback to audio-only MP3 if video filter fails
    const audioFallback = resolveSessionFile(sessionId, 'source_audio.mp3');
    await extractAudioToMp3(videoPath, audioFallback);
  }

  const useVideoProxy = fs.existsSync(proxyPath) && fs.statSync(proxyPath).size > 1000;
  const mediaPath = useVideoProxy ? proxyPath : resolveSessionFile(sessionId, 'source_audio.mp3');
  const mimeType = useVideoProxy ? 'video/mp4' : 'audio/mp3';
  const base64Media = fs.readFileSync(mediaPath).toString('base64');

  const langHint =
    sourceLanguageHint && sourceLanguageHint !== 'Auto-detect'
      ? `Primary spoken language is ${sourceLanguageHint}. `
      : '';

  const prompt =
    langHint +
    'Analyze the characters visible in the video and their voices in the audio track. ' +
    '1) Identify each distinct speaking character and assign the best matching voiceRoleId from ONLY these 8 IDs: ' +
    '"male_lead" (តួរឯកប្រុស - main adult male hero), "female_lead" (តួរឯកស្រី - main adult female lead), ' +
    '"male_supporting" (តួរឯករងប្រុស - secondary adult male), "female_supporting" (តួរឯករងស្រី - secondary adult female), ' +
    '"elderly_male" (សំលេងមនុស្សចាស់ប្រុស - older/elderly man), "elderly_female" (សំលេងមនុស្សចាស់ស្រី - older/elderly woman), ' +
    '"boy_child" (សំលេងក្មេងប្រុស - young boy), "girl_child" (សំលេងក្មេងស្រី - young girl). ' +
    '2) List every spoken dialogue line in chronological order with exact startSec and endSec timestamps, speakerId, voiceRoleId, short emotion tag, accurate sourceText, and fluent natural spoken Khmer (ភាសាខ្មែរ) khmerText suitable for ' +
    tone +
    '. Keep Khmer lines natural and matched to the scene pacing.';

  const schema = {
    type: Type.OBJECT,
    properties: {
      characters: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            speakerId: { type: Type.STRING },
            displayName: { type: Type.STRING },
            voiceRoleId: { type: Type.STRING },
            reason: { type: Type.STRING },
          },
          required: ['speakerId', 'displayName', 'voiceRoleId', 'reason'],
        },
      },
      cues: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            startSec: { type: Type.NUMBER },
            endSec: { type: Type.NUMBER },
            speakerId: { type: Type.STRING },
            voiceRoleId: { type: Type.STRING },
            emotion: { type: Type.STRING },
            sourceText: { type: Type.STRING },
            khmerText: { type: Type.STRING },
          },
          required: [
            'startSec',
            'endSec',
            'speakerId',
            'voiceRoleId',
            'emotion',
            'sourceText',
            'khmerText',
          ],
        },
      },
    },
    required: ['characters', 'cues'],
  };

  const candidates: Array<{ model: string; thinkingLevel: ThinkingLevel }> = [
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW },
    { model: 'gemini-3.5-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL },
  ];

  let rawJson = '';
  let lastErr: unknown;
  for (const candidate of candidates) {
    try {
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: candidate.model,
          contents: {
            parts: [
              { inlineData: { mimeType, data: base64Media } },
              { text: prompt },
            ],
          },
          config: {
            responseMimeType: 'application/json',
            responseSchema: schema,
            thinkingConfig: { thinkingLevel: candidate.thinkingLevel },
          },
        })
      );
      rawJson = (response.text ?? '').trim();
      if (rawJson) break;
    } catch (err) {
      lastErr = err;
      if (!isTransientApiError(err)) throw err;
    }
  }

  if (!rawJson) {
    if (lastErr) throw lastErr;
    throw new Error('Could not detect dialogue and characters from video.');
  }

  const parsed = JSON.parse(rawJson) as {
    characters?: Array<{
      speakerId: string;
      displayName: string;
      voiceRoleId: string;
      reason: string;
    }>;
    cues?: Array<{
      startSec: number;
      endSec: number;
      speakerId: string;
      voiceRoleId: string;
      emotion: string;
      sourceText: string;
      khmerText: string;
    }>;
  };

  const normalizeRole = (role: string): CharacterRoleId =>
    ROLE_ID_SET.has(role) ? (role as CharacterRoleId) : 'male_lead';

  const characters: DetectedCharacter[] = (parsed.characters ?? []).map((c) => ({
    speakerId: c.speakerId || 'Speaker 1',
    displayName: c.displayName || c.speakerId || 'Character',
    voiceRoleId: normalizeRole(c.voiceRoleId),
    reason: c.reason || '',
  }));

  const cues: DialogueCue[] = (parsed.cues ?? [])
    .filter((c) => c.sourceText?.trim() || c.khmerText?.trim())
    .map((c, idx) => {
      const start = Math.max(0, Number(c.startSec) || 0);
      const end = Math.max(start + 0.5, Number(c.endSec) || start + 2);
      return {
        id: `cue_${idx + 1}`,
        startSec: Number(start.toFixed(2)),
        endSec: Number(end.toFixed(2)),
        speakerId: c.speakerId || 'Speaker 1',
        voiceRoleId: normalizeRole(c.voiceRoleId),
        emotion: c.emotion || 'Natural',
        sourceText: (c.sourceText || '').trim(),
        khmerText: (c.khmerText || '').trim(),
      };
    });

  const transcript = cues
    .map((c) => `${getLibraryPreset(c.voiceRoleId).khmerLabel} (${c.speakerId}): ${c.sourceText}`)
    .join('\n');
  const khmerScript = cues
    .map((c) => `${getLibraryPreset(c.voiceRoleId).khmerLabel}: ${c.khmerText}`)
    .join('\n');

  return { characters, cues, transcript, khmerScript };
}

async function uploadVoxCpmReferenceOnce(
  spaceUrl: string,
  wavPath: string
): Promise<string> {
  const uploadForm = new FormData();
  uploadForm.append(
    'files',
    new Blob([fs.readFileSync(wavPath)], { type: 'audio/wav' }),
    path.basename(wavPath)
  );
  const upRes = await withRetry(async () => {
    const r = await fetch(`${spaceUrl}/gradio_api/upload`, {
      method: 'POST',
      body: uploadForm,
    });
    if (!r.ok) throw new Error(`VoxCPM2 upload failed (${r.status}).`);
    return r;
  });
  const uploadedPaths = (await upRes.json()) as string[];
  if (!Array.isArray(uploadedPaths) || !uploadedPaths[0]) {
    throw new Error('VoxCPM2 upload did not return a file reference.');
  }
  return uploadedPaths[0];
}

export async function generateMultiCharacterMovieTrack(params: {
  sessionId: string;
  outputPath: string;
  cues: DialogueCue[];
  engine: 'voxcpm2' | 'gemini';
  cfgValue?: number;
  denoise?: boolean;
}): Promise<{ sampleRate: number; cueCount: number }> {
  const validCues = params.cues.filter((c) => c.khmerText.trim().length > 0);
  if (validCues.length === 0) {
    throw new Error('No Khmer dialogue cues provided.');
  }

  const rawBase = process.env.VOXCPM2_SPACE_URL?.trim() || 'https://openbmb-voxcpm-demo.hf.space';
  const spaceUrl = rawBase.replace(/\/+$/, '');
  const cfg = Number.isFinite(params.cfgValue)
    ? Math.min(Math.max(Number(params.cfgValue), 1.0), 4.0)
    : 2.0;

  const uploadedRoleCache = new Map<string, string>();
  const cueWavPaths: Array<{ path: string; delayMs: number }> = [];

  for (let i = 0; i < validCues.length; i++) {
    const cue = validCues[i];
    const resolvedSample = resolveCharacterVoiceSample(cue.voiceRoleId, params.sessionId);
    const cueRawWav = resolveSessionFile(params.sessionId, `movie_cue_${i}.wav`);
    const cueFittedWav = resolveSessionFile(params.sessionId, `movie_cue_fit_${i}.wav`);

    const stylePrompt = cue.emotion
      ? `${resolvedSample.preset.voiceStyle}; ${cue.emotion}`
      : resolvedSample.preset.voiceStyle;

    if (params.engine === 'voxcpm2') {
      let gradioRefPath: string | null = null;
      if (fs.existsSync(resolvedSample.filePath)) {
        const cacheKey = `${cue.voiceRoleId}_${resolvedSample.isCustom ? 'custom' : 'builtin'}`;
        gradioRefPath = uploadedRoleCache.get(cacheKey) ?? null;
        if (!gradioRefPath) {
          gradioRefPath = await uploadVoxCpmReferenceOnce(spaceUrl, resolvedSample.filePath);
          uploadedRoleCache.set(cacheKey, gradioRefPath);
        }
      }

      const usePrompt = Boolean(gradioRefPath && resolvedSample.transcript);
      const callRes = await withRetry(async () => {
        const r = await fetch(`${spaceUrl}/gradio_api/call/generate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            data: [
              cue.khmerText.trim(),
              stylePrompt,
              gradioRefPath ? { path: gradioRefPath, meta: { _type: 'gradio.FileData' } } : null,
              usePrompt,
              usePrompt ? resolvedSample.transcript : '',
              cfg,
              false,
              Boolean(params.denoise),
            ],
          }),
        });
        if (!r.ok) throw new Error(`VoxCPM2 request failed (${r.status}).`);
        return r;
      });
      const callJson = (await callRes.json()) as { event_id?: string };
      if (!callJson.event_id) throw new Error('VoxCPM2 did not return an event ID.');
      const sseRes = await fetch(`${spaceUrl}/gradio_api/call/generate/${callJson.event_id}`);
      if (!sseRes.ok) throw new Error(`VoxCPM2 stream failed (${sseRes.status}).`);
      const audioMeta = parseGradioSseOutput(await sseRes.text());
      const fileUrl = audioMeta.url
        ? audioMeta.url
        : `${spaceUrl}/gradio_api/file=${encodeURIComponent(audioMeta.path || '')}`;
      if (!fileUrl.startsWith(spaceUrl + '/')) {
        throw new Error('Unexpected VoxCPM2 audio download host.');
      }
      const audioRes = await fetch(fileUrl);
      if (!audioRes.ok) throw new Error(`Failed to download cue audio (${audioRes.status}).`);
      const tmpIn = resolveSessionFile(params.sessionId, `movie_cue_in_${i}.audio`);
      fs.writeFileSync(tmpIn, Buffer.from(await audioRes.arrayBuffer()));
      await execFileAsync('ffmpeg', [
        '-y',
        '-i',
        tmpIn,
        '-ac',
        '1',
        '-ar',
        '48000',
        '-c:a',
        'pcm_s16le',
        cueRawWav,
      ]);
      fs.rmSync(tmpIn, { force: true });
    } else {
      await generateKhmerVoiceWav(cueRawWav, {
        text: cue.khmerText.trim(),
        voiceStyle: stylePrompt,
        voiceName: resolvedSample.preset.prebuiltVoice,
        mode: 'single',
      });
      await execFileAsync('ffmpeg', [
        '-y',
        '-i',
        cueRawWav,
        '-ac',
        '1',
        '-ar',
        '48000',
        '-c:a',
        'pcm_s16le',
        cueFittedWav,
      ]);
      fs.renameSync(cueFittedWav, cueRawWav);
    }

    // Gently fit cue speed if it exceeds the window before the next cue
    const nextStart = validCues[i + 1]?.startSec ?? cue.endSec + 2;
    const availableWindow = Math.max(nextStart - cue.startSec - 0.1, 0.8);
    const clipMeta = await probeMedia(cueRawWav);
    if (clipMeta.duration > availableWindow * 1.08) {
      const tempo = Math.min(Math.max(clipMeta.duration / availableWindow, 1.0), 1.3);
      await execFileAsync('ffmpeg', [
        '-y',
        '-i',
        cueRawWav,
        '-filter:a',
        `atempo=${tempo.toFixed(3)}`,
        '-ac',
        '1',
        '-ar',
        '48000',
        '-c:a',
        'pcm_s16le',
        cueFittedWav,
      ]);
      fs.rmSync(cueRawWav, { force: true });
    } else {
      fs.renameSync(cueRawWav, cueFittedWav);
    }

    cueWavPaths.push({
      path: cueFittedWav,
      delayMs: Math.max(0, Math.round(cue.startSec * 1000)),
    });
  }

  if (cueWavPaths.length === 1) {
    if (cueWavPaths[0].delayMs > 0) {
      await execFileAsync('ffmpeg', [
        '-y',
        '-i',
        cueWavPaths[0].path,
        '-af',
        `adelay=${cueWavPaths[0].delayMs}|${cueWavPaths[0].delayMs}`,
        '-ac',
        '1',
        '-ar',
        '48000',
        '-c:a',
        'pcm_s16le',
        params.outputPath,
      ]);
    } else {
      fs.copyFileSync(cueWavPaths[0].path, params.outputPath);
    }
  } else {
    const args: string[] = ['-y'];
    const filters: string[] = [];
    const mixInputs: string[] = [];

    for (let i = 0; i < cueWavPaths.length; i++) {
      args.push('-i', cueWavPaths[i].path);
      if (cueWavPaths[i].delayMs > 0) {
        filters.push(`[${i}:a]adelay=${cueWavPaths[i].delayMs}|${cueWavPaths[i].delayMs}[d${i}]`);
        mixInputs.push(`[d${i}]`);
      } else {
        mixInputs.push(`[${i}:a]`);
      }
    }
    filters.push(
      `${mixInputs.join('')}amix=inputs=${cueWavPaths.length}:duration=longest:normalize=0[aout]`
    );
    args.push(
      '-filter_complex',
      filters.join(';'),
      '-map',
      '[aout]',
      '-ac',
      '1',
      '-ar',
      '48000',
      '-c:a',
      'pcm_s16le',
      params.outputPath
    );
    await execFileAsync('ffmpeg', args);
  }

  for (const item of cueWavPaths) {
    fs.rmSync(item.path, { force: true });
  }

  return { sampleRate: 48000, cueCount: cueWavPaths.length };
}

export async function generateSampleMovieScene(sessionId: string): Promise<{
  videoPath: string;
  metadata: VideoMetadata;
}> {
  const videoPath = resolveSessionFile(sessionId, 'source_movie_scene.mp4');
  const maleClip = resolveCharacterVoiceSample('male_lead', null).filePath;
  const femaleClip = resolveCharacterVoiceSample('female_lead', null).filePath;
  const boyClip = resolveCharacterVoiceSample('boy_child', null).filePath;

  const fontPath = findDrawtextFont();
  const fontOpt = fontPath ? `fontfile=${fontPath}:` : '';

  const mMeta = await probeMedia(maleClip);
  const fMeta = await probeMedia(femaleClip);
  const bMeta = await probeMedia(boyClip);

  const t1End = mMeta.duration;
  const t2Start = t1End + 0.35;
  const t2End = t2Start + fMeta.duration;
  const t3Start = t2End + 0.35;
  const totalDur = t3Start + bMeta.duration + 0.4;

  const d2Ms = Math.round(t2Start * 1000);
  const d3Ms = Math.round(t3Start * 1000);

  const vf = [
    `color=c=#0b1120:s=1280x720:d=${totalDur.toFixed(2)}`,
    `drawbox=x=72:y=72:w=1136:h=576:color=#1e293b@0.85:t=2`,
    `drawtext=${fontOpt}text='KHMER DUBBED VIP · MULTI-CHARACTER MOVIE SCENE':fontcolor=#f59e0b:fontsize=30:x=(w-text_w)/2:y=150`,
    `drawtext=${fontOpt}text='Character 1 · Male Lead Speaking':fontcolor=#e2e8f0:fontsize=34:x=(w-text_w)/2:y=340:enable='between(t,0,${t1End.toFixed(2)})'`,
    `drawtext=${fontOpt}text='Character 2 · Female Lead Speaking':fontcolor=#f9a8d4:fontsize=34:x=(w-text_w)/2:y=340:enable='between(t,${t2Start.toFixed(2)},${t2End.toFixed(2)})'`,
    `drawtext=${fontOpt}text='Character 3 · Young Boy Speaking':fontcolor=#93c5fd:fontsize=34:x=(w-text_w)/2:y=340:enable='between(t,${t3Start.toFixed(2)},${totalDur.toFixed(2)})'`,
  ].join(',');

  await execFileAsync('ffmpeg', [
    '-y',
    '-f',
    'lavfi',
    '-i',
    vf,
    '-i',
    maleClip,
    '-i',
    femaleClip,
    '-i',
    boyClip,
    '-filter_complex',
    `[2:a]adelay=${d2Ms}|${d2Ms}[a2];[3:a]adelay=${d3Ms}|${d3Ms}[a3];[1:a][a2][a3]amix=inputs=3:duration=longest:normalize=0[aout]`,
    '-map',
    '0:v',
    '-map',
    '[aout]',
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-shortest',
    videoPath,
  ]);

  const metadata = await probeMedia(videoPath);
  return { videoPath, metadata };
}

