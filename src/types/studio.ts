export type StudioTab = 'studio' | 'library' | 'script' | 'export' | 'guide';

export type CharacterRoleId =
  | 'male_lead'
  | 'female_lead'
  | 'male_supporting'
  | 'female_supporting'
  | 'elderly_male'
  | 'elderly_female'
  | 'boy_child'
  | 'girl_child';

export interface VoiceLibraryItem {
  id: CharacterRoleId;
  khmerLabel: string;
  englishLabel: string;
  description: string;
  voiceStyle: string;
  prebuiltVoice: string;
  sampleTranscript: string;
  isCustom: boolean;
  previewUrl: string;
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

export interface VideoMetadata {
  duration: number;
  width: number;
  height: number;
  hasAudio: boolean;
  videoCodec: string;
  audioCodec: string | null;
  sizeBytes: number;
}

export interface StudioState {
  sessionId: string | null;
  sourceFilename: string | null;
  sourceVideoUrl: string | null;
  videoMetadata: VideoMetadata | null;

  sourceLanguage: string;
  translationTone: string;
  preserveDualSpeakers: boolean;

  transcript: string;
  khmerScript: string;

  detectedCharacters: DetectedCharacter[];
  dialogueCues: DialogueCue[];
  libraryVoices: VoiceLibraryItem[];
  selectedLibraryRole: CharacterRoleId | '';

  voiceEngine: 'voxcpm2' | 'gemini';
  voiceMode: 'single' | 'dual';
  voiceStyle: string;
  voiceName: string;
  secondaryVoiceName: string;
  secondaryStyle: string;
  referenceFile: File | null;
  referenceTranscript: string;
  voxcpmCfg: number;
  voxcpmDenoise: boolean;

  voiceAudioUrl: string | null;
  voiceDuration: number | null;
  voiceSampleRate: number | null;
  voiceEngineUsed: string | null;
  voiceStyleUsed: string | null;

  watermark: string;
  logoFile: File | null;
  logoPreviewUrl: string | null;
  originalAudioMix: number;

  renderProgress: number;
  renderStatus: 'idle' | 'rendering' | 'done' | 'error';
  renderMessage: string;
  exportVideoUrl: string | null;
  downloadUrl: string | null;
}

export const CINEMA_ROLE_OPTIONS: Array<{
  id: CharacterRoleId;
  khmerLabel: string;
  englishLabel: string;
}> = [
  { id: 'male_lead', khmerLabel: 'តួរឯកប្រុស', englishLabel: 'Male Lead' },
  { id: 'female_lead', khmerLabel: 'តួរឯកស្រី', englishLabel: 'Female Lead' },
  { id: 'male_supporting', khmerLabel: 'តួរឯករងប្រុស', englishLabel: 'Male Supporting' },
  { id: 'female_supporting', khmerLabel: 'តួរឯករងស្រី', englishLabel: 'Female Supporting' },
  { id: 'elderly_male', khmerLabel: 'សំលេងមនុស្សចាស់ប្រុស', englishLabel: 'Elderly Man' },
  { id: 'elderly_female', khmerLabel: 'សំលេងមនុស្សចាស់ស្រី', englishLabel: 'Elderly Woman' },
  { id: 'boy_child', khmerLabel: 'សំលេងក្មេងប្រុស', englishLabel: 'Young Boy' },
  { id: 'girl_child', khmerLabel: 'សំលេងក្មេងស្រី', englishLabel: 'Young Girl' },
];

export const VOICE_STYLE_PRESETS = [
  'Adult male voice, warm and clear',
  'Adult female voice, natural and expressive',
  'Childlike youthful fictional voice, gentle and clear',
  'Neutral narrator voice, steady and professional',
] as const;

export const PREBUILT_VOICES = [
  { id: 'Kore', label: 'Kore — Balanced & Clear' },
  { id: 'Charon', label: 'Charon — Deep & Warm' },
  { id: 'Puck', label: 'Puck — Bright & Expressive' },
  { id: 'Fenrir', label: 'Fenrir — Resonant & Bold' },
  { id: 'Zephyr', label: 'Zephyr — Light & Agile' },
] as const;

export const SOURCE_LANGUAGES = [
  'Auto-detect',
  'English',
  'Chinese (Mandarin)',
  'Thai',
  'Korean',
  'Japanese',
  'Vietnamese',
  'French',
  'Khmer',
] as const;

export const TRANSLATION_TONES = [
  'Natural cinema dubbing',
  'Documentary narration',
  'Dramatic & emotional dialogue',
  'Casual conversational Khmer',
  'Broadcast news & explainer',
] as const;

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '00:00.0';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${secs.toFixed(1).padStart(4, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
