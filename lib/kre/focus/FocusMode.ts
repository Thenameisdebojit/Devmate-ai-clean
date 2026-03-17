/**
 * Focus Modes for KRE General Domain
 * Different search modes: academic, technical, general, concise
 */

export type FocusMode = 'academic' | 'technical' | 'general' | 'concise'

export interface FocusModeConfig {
  mode: FocusMode
  description: string
  promptModifier: string
  depth: 'basic' | 'intermediate' | 'advanced'
  citationStyle: 'detailed' | 'standard' | 'minimal'
  maxTokens?: number
}

export const FOCUS_MODES: Record<FocusMode, FocusModeConfig> = {
  academic: {
    mode: 'academic',
    description: 'Academic and scholarly sources with detailed citations',
    promptModifier: 'Use academic and scholarly sources. Provide detailed citations with page numbers and publication dates. Include methodology and limitations when relevant.',
    depth: 'advanced',
    citationStyle: 'detailed',
    maxTokens: 3000,
  },
  technical: {
    mode: 'technical',
    description: 'Technical documentation and implementation details',
    promptModifier: 'Focus on technical implementation details, code examples, and technical documentation. Prioritize accuracy and precision.',
    depth: 'advanced',
    citationStyle: 'standard',
    maxTokens: 2500,
  },
  general: {
    mode: 'general',
    description: 'Balanced search with standard citations',
    promptModifier: 'Provide a balanced answer with standard citations. Suitable for general knowledge questions.',
    depth: 'intermediate',
    citationStyle: 'standard',
    maxTokens: 2000,
  },
  concise: {
    mode: 'concise',
    description: 'Brief answers with minimal citations',
    promptModifier: 'Provide a concise answer with minimal citations. Focus on key facts only.',
    depth: 'basic',
    citationStyle: 'minimal',
    maxTokens: 1000,
  },
}

export class FocusModeManager {
  /**
   * Get focus mode config
   */
  getConfig(mode: FocusMode | string): FocusModeConfig {
    if (mode in FOCUS_MODES) {
      return FOCUS_MODES[mode as FocusMode]
    }
    return FOCUS_MODES.general // Default
  }

  /**
   * Apply focus mode to prompt
   */
  applyToPrompt(basePrompt: string, mode: FocusMode | string): string {
    const config = this.getConfig(mode)
    return `${basePrompt}\n\nFocus Mode: ${config.mode}\n${config.promptModifier}`
  }

  /**
   * Get all available focus modes
   */
  getAllModes(): FocusModeConfig[] {
    return Object.values(FOCUS_MODES)
  }
}
