import { GoogleGenAI } from '@google/genai';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export const VOICE_LIBRARY_DIR = path.resolve(process.cwd(), 'server', 'voice_library');
fs.mkdirSync(VOICE_LIBRARY_DIR, { recursive: true });

export type CharacterRoleId =
  | 'male_lead'
  | 'female_lead'
  | 'male_supporting'
  | 'female_supporting'
  | 'elderly_male'
  | 'elderly_female'
  | 'boy_child'
  | 'girl_child';

export interface VoiceLibraryPreset {
  id: CharacterRoleId;
  khmerLabel: string;
  englishLabel: string;
  description: string;
  voiceStyle: string;
  prebuiltVoice: 'Kore' | 'Charon' | 'Puck' | 'Fenrir' | 'Zephyr';
  sampleTranscript: string;
  fileName: string;
}

export const CINEMA_VOICE_LIBRARY: VoiceLibraryPreset[] = [
  {
    id: 'male_lead',
    khmerLabel: 'តួរឯកប្រុស',
    englishLabel: 'Male Lead',
    description: 'Confident, warm baritone hero voice for leading male roles.',
    voiceStyle: 'Heroic adult male lead actor, warm rich baritone, confident and cinematic delivery',
    prebuiltVoice: 'Charon',
    sampleTranscript: 'No matter how dark the night becomes, I will never abandon my promise to protect everyone here.',
    fileName: 'male_lead.wav',
  },
  {
    id: 'female_lead',
    khmerLabel: 'តួរឯកស្រី',
    englishLabel: 'Female Lead',
    description: 'Expressive, clear, emotionally nuanced leading actress voice.',
    voiceStyle: 'Expressive adult female lead actress, clear, graceful, emotionally warm cinema delivery',
    prebuiltVoice: 'Kore',
    sampleTranscript: 'Wait for me by the river before sunset, because there is one truth I still need to tell you.',
    fileName: 'female_lead.wav',
  },
  {
    id: 'male_supporting',
    khmerLabel: 'តួរឯករងប្រុស',
    englishLabel: 'Male Supporting',
    description: 'Agile, energetic supporting male voice for friends, rivals, or detectives.',
    voiceStyle: 'Adult male supporting actor, agile, crisp mid-tenor, conversational and alert',
    prebuiltVoice: 'Puck',
    sampleTranscript: 'Look at the tracks near the gate—someone left here in a hurry just a few minutes ago.',
    fileName: 'male_supporting.wav',
  },
  {
    id: 'female_supporting',
    khmerLabel: 'តួរឯករងស្រី',
    englishLabel: 'Female Supporting',
    description: 'Bright, poised supporting female voice for allies or dramatic scenes.',
    voiceStyle: 'Adult female supporting actress, bright, articulate, lively conversational tone',
    prebuiltVoice: 'Zephyr',
    sampleTranscript: 'I checked the records all morning, and everything points straight back to the old harbor.',
    fileName: 'female_supporting.wav',
  },
  {
    id: 'elderly_male',
    khmerLabel: 'សំលេងមនុស្សចាស់ប្រុស',
    englishLabel: 'Elderly Man',
    description: 'Deep, weathered, wise elder grandfather or master voice.',
    voiceStyle: 'Wise elderly grandfather voice, deep, gravelly, calm, slow and measured storytelling tone',
    prebuiltVoice: 'Fenrir',
    sampleTranscript: 'Long before this city stood here, my father taught me to listen closely to the wind.',
    fileName: 'elderly_male.wav',
  },
  {
    id: 'elderly_female',
    khmerLabel: 'សំលេងមនុស្សចាស់ស្រី',
    englishLabel: 'Elderly Woman',
    description: 'Gentle, seasoned grandmother voice with warm storytelling cadence.',
    voiceStyle: 'Kind elderly grandmother voice, soft, gentle, slightly raspy, warm and caring cadence',
    prebuiltVoice: 'Kore',
    sampleTranscript: 'Come sit inside out of the rain, child, and let me warm some tea for your journey.',
    fileName: 'elderly_female.wav',
  },
  {
    id: 'boy_child',
    khmerLabel: 'សំលេងក្មេងប្រុស',
    englishLabel: 'Young Boy',
    description: 'Youthful, curious, bright young boy character voice.',
    voiceStyle: 'Young boy child character voice, high playful pitch, energetic, innocent and curious',
    prebuiltVoice: 'Puck',
    sampleTranscript: 'Look up there in the sky! Did you see that giant lantern floating past the trees?',
    fileName: 'boy_child.wav',
  },
  {
    id: 'girl_child',
    khmerLabel: 'សំលេងក្មេងស្រី',
    englishLabel: 'Young Girl',
    description: 'Sweet, light, gentle young girl character voice.',
    voiceStyle: 'Young girl child character voice, high sweet pitch, gentle, cheerful and clear',
    prebuiltVoice: 'Zephyr',
    sampleTranscript: 'Brother, please wait for me! I picked these flowers so we can bring them home to mother.',
    fileName: 'girl_child.wav',
  },
];

export const ROLE_ID_SET = new Set<string>(CINEMA_VOICE_LIBRARY.map((v) => v.id));

export function getLibraryPreset(roleId: string): VoiceLibraryPreset {
  const found = CINEMA_VOICE_LIBRARY.find((v) => v.id === roleId);
  return found ?? CINEMA_VOICE_LIBRARY[0];
}

export function getBuiltInVoicePath(roleId: CharacterRoleId): string {
  const preset = getLibraryPreset(roleId);
  const resolved = path.resolve(VOICE_LIBRARY_DIR, preset.fileName);
  if (!resolved.startsWith(VOICE_LIBRARY_DIR + path.sep)) {
    throw new Error('Invalid library voice path.');
  }
  return resolved;
}

export function getCustomVoiceDir(sessionId: string): string {
  if (!/^[a-zA-Z0-9_-]{8,64}$/.test(sessionId)) {
    throw new Error('Invalid session identifier.');
  }
  const base = path.resolve(process.cwd(), 'server', 'voice_library', '_custom', sessionId);
  const root = path.resolve(process.cwd(), 'server', 'voice_library', '_custom');
  if (!base.startsWith(root + path.sep)) {
    throw new Error('Invalid custom voice directory.');
  }
  fs.mkdirSync(base, { recursive: true });
  return base;
}

export function resolveCharacterVoiceSample(
  roleId: CharacterRoleId,
  sessionId?: string | null
): { filePath: string; isCustom: boolean; transcript: string; preset: VoiceLibraryPreset } {
  const preset = getLibraryPreset(roleId);
  if (sessionId && /^[a-zA-Z0-9_-]{8,64}$/.test(sessionId)) {
    const customDir = path.resolve(VOICE_LIBRARY_DIR, '_custom', sessionId);
    const customWav = path.resolve(customDir, `${roleId}.wav`);
    const customMeta = path.resolve(customDir, `${roleId}.json`);
    if (customWav.startsWith(customDir + path.sep) && fs.existsSync(customWav)) {
      let customTranscript = preset.sampleTranscript;
      if (customMeta.startsWith(customDir + path.sep) && fs.existsSync(customMeta)) {
        try {
          const parsed = JSON.parse(fs.readFileSync(customMeta, 'utf8')) as { transcript?: string };
          if (parsed.transcript) customTranscript = parsed.transcript;
        } catch {
          // ignore invalid meta
        }
      }
      return {
        filePath: customWav,
        isCustom: true,
        transcript: customTranscript,
        preset,
      };
    }
  }
  return {
    filePath: getBuiltInVoicePath(roleId),
    isCustom: false,
    transcript: preset.sampleTranscript,
    preset,
  };
}

export async function generateBuiltInVoiceSample(preset: VoiceLibraryPreset): Promise<string> {
  const outPath = getBuiltInVoicePath(preset.id);
  if (fs.existsSync(outPath) && fs.statSync(outPath).size > 2000) {
    return outPath;
  }

  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) {
    throw new Error('GEMINI_API_KEY is required to build voice library samples.');
  }

  const ttsAi = new GoogleGenAI({
    apiKey: key,
    apiVersion: 'v1beta',
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const response = await ttsAi.models.generateContent({
    model: 'gemini-3.8-flash-tts',
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: preset.sampleTranscript,
            speechMetadata: {
              style: preset.voiceStyle,
            },
          },
        ],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: preset.prebuiltVoice },
        },
      },
    },
  });

  const b64 = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!b64) {
    throw new Error(`No audio returned for ${preset.id}`);
  }
  const tmpRaw = path.resolve(VOICE_LIBRARY_DIR, `_tmp_${preset.id}.wav`);
  fs.writeFileSync(tmpRaw, Buffer.from(b64, 'base64'));
  await execFileAsync('ffmpeg', [
    '-y',
    '-i',
    tmpRaw,
    '-ac',
    '1',
    '-ar',
    '48000',
    '-c:a',
    'pcm_s16le',
    outPath,
  ]);
  fs.rmSync(tmpRaw, { force: true });
  return outPath;
}
