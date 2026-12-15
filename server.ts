import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { promisify } from 'node:util';
import multer from 'multer';
import {
  autoDetectCastAndCues,
  cleanupExpiredSessions,
  createSessionId,
  describeReferenceVoice,
  extractAudioToMp3,
  generateKhmerVoiceWav,
  generateMultiCharacterMovieTrack,
  generateSampleMovieScene,
  generateSampleVideo,
  generateVoxCpm2VoiceWav,
  getSessionDir,
  probeMedia,
  renderJobs,
  resolveSessionFile,
  startRenderJob,
  transcribeAudioFile,
  translateToKhmer,
  type DialogueCue,
} from './server/dubbingService.ts';
import {
  CINEMA_VOICE_LIBRARY,
  ROLE_ID_SET,
  getCustomVoiceDir,
  resolveCharacterVoiceSample,
  type CharacterRoleId,
} from './server/voiceLibrary.ts';

const execFileAsync = promisify(execFile);

const PORT = Number(process.env.PORT) || 3000;
const app = express();
app.use(express.json({ limit: '4mb' }));

const ALLOWED_VIDEO_EXT = new Set(['.mp4', '.mov', '.mkv', '.webm']);
const ALLOWED_AUDIO_EXT = new Set(['.wav', '.mp3', '.m4a', '.ogg', '.webm']);
const ALLOWED_IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp']);

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      const tempDir = getSessionDir('uploads_staging');
      cb(null, tempDir);
    },
    filename: (_req, file, cb) => {
      const safe = path.basename(file.originalname).replace(/[^a-zA-Z0-9_.-]/g, '_');
      cb(null, `${Date.now()}_${safe}`);
    },
  }),
  limits: {
    fileSize: 250 * 1024 * 1024,
  },
});

function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY') || raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED')) {
    return {
      status: 400,
      message: 'Please configure a valid Gemini API key in Settings > Secrets and retry.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Rate limit reached on Gemini API. Wait a moment or check your tier in Settings > Secrets.',
    };
  }
  if (raw.includes('503') || raw.includes('UNAVAILABLE') || raw.includes('high demand')) {
    return {
      status: 503,
      message: 'The AI model is temporarily experiencing high demand. Automatic retries completed — please wait a few seconds and try again.',
    };
  }
  return { status: 500, message: raw };
}

function findSessionSourceVideo(sessionId: string): string | null {
  const dir = getSessionDir(sessionId);
  const files = fs.readdirSync(dir);
  const match = files.find((f) => f.startsWith('source_video'));
  return match ? resolveSessionFile(sessionId, match) : null;
}

// 1. Upload source video
app.post('/api/video/upload', upload.single('video'), async (req: Request, res: Response) => {
  cleanupExpiredSessions();
  try {
    if (!req.file) {
      res.status(400).json({ error: 'No video file provided.' });
      return;
    }
    const ext = path.extname(req.file.originalname).toLowerCase();
    if (!ALLOWED_VIDEO_EXT.has(ext)) {
      fs.rmSync(req.file.path, { force: true });
      res.status(400).json({ error: 'Unsupported video format. Please upload MP4, MOV, MKV, or WEBM.' });
      return;
    }

    const requestedSession =
      typeof req.body?.sessionId === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(req.body.sessionId)
        ? req.body.sessionId
        : createSessionId();

    const destPath = resolveSessionFile(requestedSession, `source_video${ext}`);
    // Remove previous source videos in this session
    const dir = getSessionDir(requestedSession);
    for (const f of fs.readdirSync(dir)) {
      if (f.startsWith('source_video')) {
        fs.rmSync(resolveSessionFile(requestedSession, f), { force: true });
      }
    }
    fs.renameSync(req.file.path, destPath);

    const metadata = await probeMedia(destPath);
    res.json({
      sessionId: requestedSession,
      filename: path.basename(req.file.originalname),
      videoUrl: `/api/media/${requestedSession}/source?t=${Date.now()}`,
      metadata,
    });
  } catch (err) {
    if (req.file?.path && fs.existsSync(req.file.path)) {
      fs.rmSync(req.file.path, { force: true });
    }
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 2. Generate a ready-to-test sample video clip
app.post('/api/video/sample', async (req: Request, res: Response) => {
  cleanupExpiredSessions();
  try {
    const sessionId =
      typeof req.body?.sessionId === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(req.body.sessionId)
        ? req.body.sessionId
        : createSessionId();

    const dir = getSessionDir(sessionId);
    for (const f of fs.readdirSync(dir)) {
      if (f.startsWith('source_video')) {
        fs.rmSync(resolveSessionFile(sessionId, f), { force: true });
      }
    }

    const { videoPath, metadata } = await generateSampleVideo(sessionId);
    const destPath = resolveSessionFile(sessionId, 'source_video.mp4');
    fs.renameSync(videoPath, destPath);

    res.json({
      sessionId,
      filename: 'khmer_dubbed_sample_reel.mp4',
      videoUrl: `/api/media/${sessionId}/source?t=${Date.now()}`,
      metadata,
    });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 2b. Generate a multi-character movie sample scene (Male Lead, Female Lead, Young Boy)
app.post('/api/video/sample-scene', async (req: Request, res: Response) => {
  cleanupExpiredSessions();
  try {
    const sessionId =
      typeof req.body?.sessionId === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(req.body.sessionId)
        ? req.body.sessionId
        : createSessionId();

    const dir = getSessionDir(sessionId);
    for (const f of fs.readdirSync(dir)) {
      if (f.startsWith('source_video')) {
        fs.rmSync(resolveSessionFile(sessionId, f), { force: true });
      }
    }

    const { videoPath, metadata } = await generateSampleMovieScene(sessionId);
    const destPath = resolveSessionFile(sessionId, 'source_video.mp4');
    fs.renameSync(videoPath, destPath);

    res.json({
      sessionId,
      filename: 'movie_scene_3_characters.mp4',
      videoUrl: `/api/media/${sessionId}/source?t=${Date.now()}`,
      metadata,
    });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 2c. Cinema Voice Library list
app.get('/api/library/voices', (req: Request, res: Response) => {
  const sessionId =
    typeof req.query?.sessionId === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(req.query.sessionId)
      ? req.query.sessionId
      : null;

  const voices = CINEMA_VOICE_LIBRARY.map((preset) => {
    const resolved = resolveCharacterVoiceSample(preset.id, sessionId);
    const sessionQuery = sessionId ? `?sessionId=${encodeURIComponent(sessionId)}&t=${Date.now()}` : `?t=${Date.now()}`;
    return {
      ...preset,
      isCustom: resolved.isCustom,
      sampleTranscript: resolved.transcript,
      previewUrl: `/api/library/preview/${preset.id}${sessionQuery}`,
    };
  });

  res.json({ voices });
});

// 2d. Stream library voice sample WAV
app.get('/api/library/preview/:roleId', (req: Request, res: Response) => {
  const { roleId } = req.params;
  if (!ROLE_ID_SET.has(roleId)) {
    res.status(400).json({ error: 'Invalid character voice role.' });
    return;
  }
  const sessionId =
    typeof req.query?.sessionId === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(req.query.sessionId)
      ? req.query.sessionId
      : null;
  const resolved = resolveCharacterVoiceSample(roleId as CharacterRoleId, sessionId);
  if (!fs.existsSync(resolved.filePath)) {
    res.status(404).json({ error: 'Voice sample not found.' });
    return;
  }
  res.setHeader('Content-Type', 'audio/wav');
  res.setHeader('Accept-Ranges', 'bytes');
  fs.createReadStream(resolved.filePath).pipe(res);
});

// 2e. Upload a custom cloned actor recording for one of the 8 cinema roles
app.post('/api/library/custom', upload.single('referenceAudio'), async (req: Request, res: Response) => {
  try {
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId : '';
    const roleId = typeof req.body?.roleId === 'string' ? req.body.roleId : '';
    const transcript = typeof req.body?.transcript === 'string' ? req.body.transcript.trim() : '';

    if (!/^[a-zA-Z0-9_-]{8,64}$/.test(sessionId)) {
      if (req.file?.path) fs.rmSync(req.file.path, { force: true });
      res.status(400).json({ error: 'Invalid sessionId.' });
      return;
    }
    if (!ROLE_ID_SET.has(roleId)) {
      if (req.file?.path) fs.rmSync(req.file.path, { force: true });
      res.status(400).json({ error: 'Invalid character roleId.' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'Upload an audio file (WAV, MP3, or M4A).' });
      return;
    }

    const ext = path.extname(req.file.originalname).toLowerCase();
    if (!ALLOWED_AUDIO_EXT.has(ext)) {
      fs.rmSync(req.file.path, { force: true });
      res.status(400).json({ error: 'Unsupported audio format. Use WAV, MP3, or M4A.' });
      return;
    }

    const customDir = getCustomVoiceDir(sessionId);
    const outWav = path.resolve(customDir, `${roleId}.wav`);
    const outMeta = path.resolve(customDir, `${roleId}.json`);
    if (!outWav.startsWith(customDir + path.sep) || !outMeta.startsWith(customDir + path.sep)) {
      fs.rmSync(req.file.path, { force: true });
      res.status(400).json({ error: 'Invalid output path.' });
      return;
    }

    await execFileAsync('ffmpeg', [
      '-y',
      '-i',
      req.file.path,
      '-ac',
      '1',
      '-ar',
      '48000',
      '-c:a',
      'pcm_s16le',
      outWav,
    ]);
    fs.rmSync(req.file.path, { force: true });
    fs.writeFileSync(outMeta, JSON.stringify({ transcript }), 'utf8');

    res.json({
      roleId,
      isCustom: true,
      previewUrl: `/api/library/preview/${roleId}?sessionId=${encodeURIComponent(sessionId)}&t=${Date.now()}`,
    });
  } catch (err) {
    if (req.file?.path && fs.existsSync(req.file.path)) {
      fs.rmSync(req.file.path, { force: true });
    }
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 2f. Reset custom voice back to built-in studio character voice
app.delete('/api/library/custom/:sessionId/:roleId', (req: Request, res: Response) => {
  const { sessionId, roleId } = req.params;
  if (!/^[a-zA-Z0-9_-]{8,64}$/.test(sessionId) || !ROLE_ID_SET.has(roleId)) {
    res.status(400).json({ error: 'Invalid session or role ID.' });
    return;
  }
  const customDir = getCustomVoiceDir(sessionId);
  const outWav = path.resolve(customDir, `${roleId}.wav`);
  const outMeta = path.resolve(customDir, `${roleId}.json`);
  if (outWav.startsWith(customDir + path.sep)) fs.rmSync(outWav, { force: true });
  if (outMeta.startsWith(customDir + path.sep)) fs.rmSync(outMeta, { force: true });
  res.json({
    roleId,
    isCustom: false,
    previewUrl: `/api/library/preview/${roleId}?sessionId=${encodeURIComponent(sessionId)}&t=${Date.now()}`,
  });
});

// 2g. Audition a library character voice speaking a test Khmer line
app.post('/api/library/test', async (req: Request, res: Response) => {
  try {
    const { sessionId, roleId, text, engine, cfgValue, denoise } = req.body as {
      sessionId?: string;
      roleId?: string;
      text?: string;
      engine?: 'voxcpm2' | 'gemini';
      cfgValue?: number;
      denoise?: boolean;
    };
    const activeSession =
      sessionId && /^[a-zA-Z0-9_-]{8,64}$/.test(sessionId) ? sessionId : createSessionId();
    if (!roleId || !ROLE_ID_SET.has(roleId)) {
      res.status(400).json({ error: 'Invalid character roleId.' });
      return;
    }
    const scriptText = text?.trim() || 'សួស្តី! នេះជាការសាកល្បងសំឡេងតួអង្គសម្រាប់រឿងកុន។';
    const resolved = resolveCharacterVoiceSample(roleId as CharacterRoleId, activeSession);
    const outPath = resolveSessionFile(activeSession, 'audition_voice.wav');

    if (engine === 'gemini') {
      await generateKhmerVoiceWav(outPath, {
        text: scriptText,
        voiceStyle: resolved.preset.voiceStyle,
        voiceName: resolved.preset.prebuiltVoice,
        mode: 'single',
      });
    } else {
      await generateVoxCpm2VoiceWav(outPath, {
        sessionId: activeSession,
        text: scriptText,
        controlInstruction: resolved.preset.voiceStyle,
        referenceAudioPath: resolved.filePath,
        referenceTranscript: resolved.transcript,
        cfgValue: Number.isFinite(cfgValue) ? cfgValue : 2.0,
        denoise: Boolean(denoise),
      });
    }

    res.json({
      sessionId: activeSession,
      audioUrl: `/api/media/${activeSession}/audition?t=${Date.now()}`,
    });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 2h. Auto-detect characters, voices, timestamps, and Khmer translation from the uploaded video
app.post('/api/autodetect', async (req: Request, res: Response) => {
  try {
    const { sessionId, sourceLanguage, tone } = req.body as {
      sessionId?: string;
      sourceLanguage?: string;
      tone?: string;
    };
    if (!sessionId) {
      res.status(400).json({ error: 'Missing sessionId. Import a video first.' });
      return;
    }
    const videoPath = findSessionSourceVideo(sessionId);
    if (!videoPath) {
      res.status(404).json({ error: 'Source video not found in session.' });
      return;
    }
    const meta = await probeMedia(videoPath);
    if (!meta.hasAudio) {
      res.status(400).json({ error: 'This video has no audio track to detect.' });
      return;
    }
    const result = await autoDetectCastAndCues(
      sessionId,
      videoPath,
      sourceLanguage,
      tone || 'Natural cinema dubbing'
    );
    res.json(result);
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 3. Extract audio & transcribe via Gemini 3.5 Transcribe
app.post('/api/transcribe', async (req: Request, res: Response) => {
  try {
    const { sessionId, sourceLanguage } = req.body as {
      sessionId?: string;
      sourceLanguage?: string;
    };
    if (!sessionId) {
      res.status(400).json({ error: 'Missing sessionId. Upload or load a video first.' });
      return;
    }
    const videoPath = findSessionSourceVideo(sessionId);
    if (!videoPath) {
      res.status(404).json({ error: 'Source video not found in session. Please re-upload.' });
      return;
    }

    const meta = await probeMedia(videoPath);
    if (!meta.hasAudio) {
      res.status(400).json({ error: 'This video file does not contain an audio track to transcribe.' });
      return;
    }

    const audioPath = resolveSessionFile(sessionId, 'source_audio.mp3');
    const audioSizeBytes = await extractAudioToMp3(videoPath, audioPath);
    const transcript = await transcribeAudioFile(audioPath, sourceLanguage);

    res.json({
      transcript,
      durationSeconds: meta.duration,
      audioSizeBytes,
    });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 4. Translate transcript to natural spoken Khmer via Gemini 4 Hydrogen
app.post('/api/translate', async (req: Request, res: Response) => {
  try {
    const { transcript, tone, preserveDualSpeakers } = req.body as {
      transcript?: string;
      tone?: string;
      preserveDualSpeakers?: boolean;
    };
    if (!transcript || !transcript.trim()) {
      res.status(400).json({ error: 'Transcript text is empty.' });
      return;
    }
    const translation = await translateToKhmer(
      transcript.trim(),
      tone || 'Natural cinema dubbing',
      Boolean(preserveDualSpeakers)
    );
    res.json({ translation });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 5. Generate Khmer Voice via Gemini 3.8 TTS (single or dual-speaker + optional reference audio analysis)
app.post('/api/voice/generate', upload.single('referenceAudio'), async (req: Request, res: Response) => {
  try {
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId : '';
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const engine = req.body?.engine === 'gemini' ? 'gemini' : 'voxcpm2';
    const voiceStyle =
      typeof req.body?.voiceStyle === 'string' ? req.body.voiceStyle.trim() : '';
    const voiceName = typeof req.body?.voiceName === 'string' ? req.body.voiceName : 'Kore';
    const mode = req.body?.mode === 'dual' ? 'dual' : 'single';
    const secondaryVoiceName =
      typeof req.body?.secondaryVoiceName === 'string' ? req.body.secondaryVoiceName : 'Puck';
    const secondaryStyle =
      typeof req.body?.secondaryStyle === 'string' ? req.body.secondaryStyle.trim() : '';
    const referenceTranscript =
      typeof req.body?.referenceTranscript === 'string' ? req.body.referenceTranscript.trim() : '';
    const libraryRoleId =
      typeof req.body?.libraryRoleId === 'string' ? req.body.libraryRoleId.trim() : '';
    const cfgRaw = Number(req.body?.cfgValue ?? 2.0);
    const cfgValue = Number.isFinite(cfgRaw) ? cfgRaw : 2.0;
    const denoise = req.body?.denoise === 'true' || req.body?.denoise === true;

    if (!sessionId) {
      res.status(400).json({ error: 'Missing sessionId.' });
      return;
    }
    if (!text) {
      res.status(400).json({ error: 'Enter or translate a Khmer script before generating audio.' });
      return;
    }

    let refDest: string | null = null;
    let refMime = 'audio/mp3';
    let effectiveRefTranscript = referenceTranscript;
    let effectiveVoiceStyle = voiceStyle;
    let effectiveVoiceName = voiceName;

    if (req.file) {
      const ext = path.extname(req.file.originalname).toLowerCase();
      if (!ALLOWED_AUDIO_EXT.has(ext)) {
        fs.rmSync(req.file.path, { force: true });
        res.status(400).json({ error: 'Unsupported reference audio format. Use WAV, MP3, or M4A.' });
        return;
      }
      refDest = resolveSessionFile(sessionId, `reference_voice${ext}`);
      fs.renameSync(req.file.path, refDest);
      const mimeMap: Record<string, string> = {
        '.wav': 'audio/wav',
        '.mp3': 'audio/mp3',
        '.m4a': 'audio/mp4',
        '.ogg': 'audio/ogg',
        '.webm': 'audio/webm',
      };
      refMime = mimeMap[ext] ?? 'audio/mp3';
    } else if (libraryRoleId && ROLE_ID_SET.has(libraryRoleId)) {
      const resolved = resolveCharacterVoiceSample(libraryRoleId as CharacterRoleId, sessionId);
      if (fs.existsSync(resolved.filePath)) {
        refDest = resolved.filePath;
        refMime = 'audio/wav';
      }
      if (!effectiveRefTranscript) {
        effectiveRefTranscript = resolved.transcript;
      }
      if (!effectiveVoiceStyle) {
        effectiveVoiceStyle = resolved.preset.voiceStyle;
      }
      effectiveVoiceName = voiceName || resolved.preset.prebuiltVoice;
    }

    const voiceOutPath = resolveSessionFile(sessionId, 'khmer_voice.wav');

    if (engine === 'voxcpm2') {
      const voxRes = await generateVoxCpm2VoiceWav(voiceOutPath, {
        sessionId,
        text,
        controlInstruction: effectiveVoiceStyle,
        referenceAudioPath: refDest,
        referenceTranscript: effectiveRefTranscript,
        cfgValue,
        denoise,
      });
      const meta = await probeMedia(voiceOutPath);
      res.json({
        audioUrl: `/api/media/${sessionId}/voice?t=${Date.now()}`,
        durationSeconds: meta.duration,
        sampleRate: voxRes.sampleRate,
        engineUsed: 'voxcpm2',
        modeUsed: refDest ? 'cloned' : 'single',
        styleUsed: effectiveVoiceStyle,
      });
      return;
    }

    let finalStyle = effectiveVoiceStyle;
    if (refDest) {
      const analyzedStyle = await describeReferenceVoice(
        refDest,
        refMime,
        effectiveRefTranscript
      );
      if (analyzedStyle) {
        finalStyle = effectiveVoiceStyle ? `${effectiveVoiceStyle}; ${analyzedStyle}` : analyzedStyle;
      }
    }

    const result = await generateKhmerVoiceWav(voiceOutPath, {
      text,
      voiceStyle: finalStyle,
      voiceName: effectiveVoiceName,
      mode,
      secondaryVoiceName,
      secondaryStyle,
    });

    const meta = await probeMedia(voiceOutPath);
    res.json({
      audioUrl: `/api/media/${sessionId}/voice?t=${Date.now()}`,
      durationSeconds: meta.duration,
      sampleRate: result.sampleRate,
      engineUsed: 'gemini',
      modeUsed: result.modeUsed,
      styleUsed: finalStyle,
    });
  } catch (err) {
    if (req.file?.path && fs.existsSync(req.file.path)) {
      fs.rmSync(req.file.path, { force: true });
    }
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 5b. Generate synchronized multi-character movie voice track using Cinema Voice Library
app.post('/api/voice/generate-movie', async (req: Request, res: Response) => {
  try {
    const { sessionId, cues, engine, cfgValue, denoise } = req.body as {
      sessionId?: string;
      cues?: DialogueCue[];
      engine?: 'voxcpm2' | 'gemini';
      cfgValue?: number;
      denoise?: boolean;
    };
    if (!sessionId || !/^[a-zA-Z0-9_-]{8,64}$/.test(sessionId)) {
      res.status(400).json({ error: 'Missing or invalid sessionId.' });
      return;
    }
    if (!Array.isArray(cues) || cues.length === 0) {
      res.status(400).json({ error: 'No dialogue cues provided.' });
      return;
    }
    const voiceOutPath = resolveSessionFile(sessionId, 'khmer_voice.wav');
    const selectedEngine = engine === 'gemini' ? 'gemini' : 'voxcpm2';
    const result = await generateMultiCharacterMovieTrack({
      sessionId,
      outputPath: voiceOutPath,
      cues,
      engine: selectedEngine,
      cfgValue,
      denoise,
    });
    const meta = await probeMedia(voiceOutPath);
    res.json({
      audioUrl: `/api/media/${sessionId}/voice?t=${Date.now()}`,
      durationSeconds: meta.duration,
      sampleRate: result.sampleRate,
      engineUsed: selectedEngine,
      cueCount: result.cueCount,
    });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 6. Start FFmpeg render job
app.post('/api/render', upload.single('logoFile'), async (req: Request, res: Response) => {
  try {
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId : '';
    const watermark = typeof req.body?.watermark === 'string' ? req.body.watermark : '';
    const mixRaw = Number(req.body?.originalAudioMix ?? 0);
    const originalAudioMix = Number.isFinite(mixRaw) ? mixRaw : 0;

    if (!sessionId) {
      res.status(400).json({ error: 'Missing sessionId.' });
      return;
    }

    const videoPath = findSessionSourceVideo(sessionId);
    if (!videoPath) {
      res.status(404).json({ error: 'Source video not found in session.' });
      return;
    }

    const voicePath = resolveSessionFile(sessionId, 'khmer_voice.wav');
    if (!fs.existsSync(voicePath)) {
      res.status(400).json({ error: 'Generate Khmer voice audio before rendering MP4.' });
      return;
    }

    let logoPath: string | null = null;
    if (req.file) {
      const ext = path.extname(req.file.originalname).toLowerCase();
      if (!ALLOWED_IMAGE_EXT.has(ext)) {
        fs.rmSync(req.file.path, { force: true });
        res.status(400).json({ error: 'Logo must be PNG, JPG, or WEBP.' });
        return;
      }
      logoPath = resolveSessionFile(sessionId, `logo${ext}`);
      fs.renameSync(req.file.path, logoPath);
    }

    const outputPath = resolveSessionFile(sessionId, 'khmer_dubbed_export.mp4');
    const job = await startRenderJob({
      sessionId,
      videoPath,
      voicePath,
      outputPath,
      watermark,
      logoPath,
      originalAudioMix,
    });

    res.json({ jobId: job.id });
  } catch (err) {
    if (req.file?.path && fs.existsSync(req.file.path)) {
      fs.rmSync(req.file.path, { force: true });
    }
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 7. Stream FFmpeg render progress over SSE
app.get('/api/render/progress/:jobId', (req: Request, res: Response) => {
  const { jobId } = req.params;
  if (!jobId || !/^[a-zA-Z0-9_-]{8,64}$/.test(jobId)) {
    res.status(400).json({ error: 'Invalid job ID.' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const sendState = () => {
    const job = renderJobs.get(jobId);
    if (!job) {
      res.write(`data: ${JSON.stringify({ status: 'error', error: 'Job not found' })}\n\n`);
      res.end();
      return false;
    }
    const payload =
      job.status === 'done'
        ? {
            ...job,
            exportUrl: `/api/media/${job.sessionId}/export?t=${Date.now()}`,
            downloadUrl: `/api/media/${job.sessionId}/download`,
          }
        : job;
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
    if (job.status === 'done' || job.status === 'error') {
      res.end();
      return false;
    }
    return true;
  };

  if (!sendState()) return;

  const interval = setInterval(() => {
    if (!sendState()) {
      clearInterval(interval);
    }
  }, 350);

  req.on('close', () => {
    clearInterval(interval);
  });
});

// 8. Stream source video, generated voice WAV, or rendered MP4 with HTTP Range support
app.get('/api/media/:sessionId/:kind', (req: Request, res: Response) => {
  try {
    const { sessionId, kind } = req.params;
    let filePath: string | null = null;
    let contentType = 'application/octet-stream';
    let downloadName: string | null = null;

    if (kind === 'source') {
      filePath = findSessionSourceVideo(sessionId);
      if (filePath) {
        const ext = path.extname(filePath).toLowerCase();
        contentType =
          ext === '.webm'
            ? 'video/webm'
            : ext === '.mov'
              ? 'video/quicktime'
              : ext === '.mkv'
                ? 'video/x-matroska'
                : 'video/mp4';
      }
    } else if (kind === 'voice') {
      filePath = resolveSessionFile(sessionId, 'khmer_voice.wav');
      contentType = 'audio/wav';
    } else if (kind === 'audition') {
      filePath = resolveSessionFile(sessionId, 'audition_voice.wav');
      contentType = 'audio/wav';
    } else if (kind === 'export' || kind === 'download') {
      filePath = resolveSessionFile(sessionId, 'khmer_dubbed_export.mp4');
      contentType = 'video/mp4';
      if (kind === 'download') {
        downloadName = 'khmer_dubbed.mp4';
      }
    } else {
      res.status(400).json({ error: 'Unknown media type.' });
      return;
    }

    if (!filePath || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Media file not found.' });
      return;
    }

    const stat = fs.statSync(filePath);
    const totalSize = stat.size;
    res.setHeader('Content-Type', contentType);
    res.setHeader('Accept-Ranges', 'bytes');
    if (downloadName) {
      res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
    }

    const range = req.headers.range;
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!match) {
        res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
        return;
      }
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Math.min(Number(match[2]), totalSize - 1) : totalSize - 1;
      if (start >= totalSize || start > end) {
        res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
        return;
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
      res.setHeader('Content-Length', String(end - start + 1));
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }

    res.setHeader('Content-Length', String(totalSize));
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

async function startServer() {
  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer } = await import('vite');
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createServer({
      server: {
        middlewareMode: true,
        hmr: disableHmr ? false : { server: httpServer },
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Khmer Dubbed VIP studio listening on http://localhost:${PORT}`);
  });
}

startServer();
