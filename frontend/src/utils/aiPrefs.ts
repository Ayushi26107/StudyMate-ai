export type StudioThinkingLevel = 'minimal' | 'low' | 'medium' | 'high';

export interface AIPreferences {
  model: string;
  thinkingEnabled: boolean;
  thinkingLevel: StudioThinkingLevel;
}

const STORAGE_KEY = 'studymate_ai_prefs';

const DEFAULT_PREFS: AIPreferences = {
  model: 'gemini-3.5-flash-lite',
  thinkingEnabled: false,
  thinkingLevel: 'medium',
};

export function loadAIPreferences(): AIPreferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<AIPreferences>;
    const validLevels: StudioThinkingLevel[] = ['minimal', 'low', 'medium', 'high'];
    const level = validLevels.includes(parsed.thinkingLevel as StudioThinkingLevel)
      ? (parsed.thinkingLevel as StudioThinkingLevel)
      : 'medium';
    return {
      model: parsed.model === 'gemini-helium' ? 'gemini-helium' : 'gemini-3.5-flash-lite',
      thinkingEnabled: Boolean(parsed.thinkingEnabled),
      thinkingLevel: level,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function saveAIPreferences(prefs: AIPreferences): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

export function getEffectiveThinkingLevel(prefs: AIPreferences): StudioThinkingLevel {
  return prefs.thinkingEnabled ? prefs.thinkingLevel : 'minimal';
}
