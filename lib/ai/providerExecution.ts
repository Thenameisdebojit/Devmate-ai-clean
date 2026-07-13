/**
 * PHASE C¾: Provider Execution Routing
 * 
 * Explicit per-provider execution paths.
 * No shared logic, no inferred behavior, no flags.
 */

import type { ProviderName } from './providerCapabilities'

/**
 * Provider Execution Configuration
 * 
 * Defines explicit execution methods for each provider.
 * Flags don't choose APIs - execution paths do.
 */
export interface ProviderExecutionConfig {
  supportsStreaming: boolean
  streamMethod: 'openai-stream' | 'gemini-stream' | null
  nonStreamMethod: 'openai-completion' | 'gemini-generateContent' | 'openai-compatible'
  modelMap: Record<string, string> // UI name → API model ID
}

/**
 * Resolve OpenAI model ID from env or default (used for gpt-5.1 / gpt-5.2).
 */
function getOpenAIModelId(uiKey: string, defaultId: string): string {
  const envKey = uiKey === 'gpt-5.2' ? 'OPENAI_GPT52_MODEL' : uiKey === 'gpt-5.1' ? 'OPENAI_GPT51_MODEL' : null
  return (envKey && process.env[envKey]) ? process.env[envKey]! : defaultId
}

/**
 * Resolve OpenAI reasoning model ID from env or default.
 */
function getOpenAIReasoningModelId(uiKey: string, defaultId: string): string {
  const envKey = uiKey === 'gpt-5.2' ? 'OPENAI_GPT52_REASONING_MODEL' : uiKey === 'gpt-5.1' ? 'OPENAI_GPT51_REASONING_MODEL' : null
  return (envKey && process.env[envKey]) ? process.env[envKey]! : defaultId
}

/**
 * Resolve xAI model ID from env or default (used for grok-4 / grok-4.1).
 */
function getXaiModelId(uiKey: string, defaultId: string): string {
  const envKey = uiKey === 'grok-4.1' ? 'XAI_GROK41_MODEL' : uiKey === 'grok-4' ? 'XAI_GROK4_MODEL' : null
  return (envKey && process.env[envKey]) ? process.env[envKey]! : defaultId
}

/**
 * Resolve xAI reasoning model ID from env or default.
 */
function getXaiReasoningModelId(uiKey: string, defaultId: string): string {
  const envKey = uiKey === 'grok-4.1' ? 'XAI_GROK41_REASONING_MODEL' : uiKey === 'grok-4' ? 'XAI_GROK4_REASONING_MODEL' : null
  return (envKey && process.env[envKey]) ? process.env[envKey]! : defaultId
}

/**
 * PHASE C¾: Provider Execution Configuration Matrix
 */
export const ProviderExecutionConfigs: Record<ProviderName, ProviderExecutionConfig> = {
  openai: {
    supportsStreaming: true,
    streamMethod: 'openai-stream',
    nonStreamMethod: 'openai-completion',
    modelMap: {
      'gpt-5.1': getOpenAIModelId('gpt-5.1', 'gpt-4o-mini'),
      'gpt-5.2': getOpenAIModelId('gpt-5.2', 'gpt-4o'),
      'gpt-5.4': getOpenAIModelId('gpt-5.4', 'gpt-4o'),
      'gpt-5.5': getOpenAIModelId('gpt-5.5', 'gpt-4o'),
      'gpt-5.1-reasoning': getOpenAIReasoningModelId('gpt-5.1', 'o1-mini'),
      'gpt-5.2-reasoning': getOpenAIReasoningModelId('gpt-5.2', 'o1-mini'),
      'gpt-5.4-reasoning': getOpenAIReasoningModelId('gpt-5.4', 'o1-mini'),
      'gpt-5.5-reasoning': getOpenAIReasoningModelId('gpt-5.5', 'o1-mini'),
      'gpt-4o': 'gpt-4o',
      'gpt-4o-mini': 'gpt-4o-mini',
      'gpt-3.5-turbo': 'gpt-3.5-turbo',
    },
  },
  gemini: {
    supportsStreaming: false,
    streamMethod: null,
    nonStreamMethod: 'gemini-generateContent',
    modelMap: {
      'gemini-3-pro': 'gemini-2.0-flash',
      'gemini-3.1-pro': 'gemini-2.0-flash',
      'gemini-2.5-flash': 'gemini-2.0-flash',
      'gemini-2.5-pro': 'gemini-2.0-flash',
      'gemini-1.5-pro': 'gemini-1.5-pro',
      'gemini-1.5-flash': 'gemini-1.5-flash',
      'gemini-pro': 'gemini-1.5-flash',
      'gemini-pro-latest': 'gemini-1.5-flash',
      'gemini-2.0-flash': 'gemini-2.0-flash',
    },
  },
  xai: {
    supportsStreaming: false,
    streamMethod: null,
    nonStreamMethod: 'openai-compatible',
    modelMap: {
      'grok-4': getXaiModelId('grok-4', 'grok-beta'),
      'grok-4.1': getXaiModelId('grok-4.1', 'grok-2'),
      'grok-4.2': getXaiModelId('grok-4.2', 'grok-2'),
      'grok-4-reasoning': getXaiReasoningModelId('grok-4', 'grok-2'),
      'grok-4.1-reasoning': getXaiReasoningModelId('grok-4.1', 'grok-2'),
      'grok-4.2-reasoning': getXaiReasoningModelId('grok-4.2', 'grok-2'),
      'grok-4.3': 'grok-2',
      'grok-4.1-fast': 'grok-2',
    },
  },
  deepseek: {
    supportsStreaming: true,
    streamMethod: 'openai-stream',
    nonStreamMethod: 'openai-compatible',
    modelMap: {
      'deepseek-3': 'deepseek-chat',
      'deepseek-chat': 'deepseek-chat',
    },
  },
  moonshot: {
    supportsStreaming: true,
    streamMethod: 'openai-stream',
    nonStreamMethod: 'openai-compatible',
    modelMap: {
      'kimi-k2': 'moonshot-v1-8k',
      'kimi-2.6': 'moonshot-v1-8k',
      'moonshot-v1-8k': 'moonshot-v1-8k',
      'moonshot-v1-32k': 'moonshot-v1-32k',
      'moonshot-v1-128k': 'moonshot-v1-128k',
    },
  },
}

/**
 * PHASE C¾: Normalize model name for provider
 */
export function normalizeModelName(provider: ProviderName, uiModelName: string): string {
  const config = ProviderExecutionConfigs[provider]
  
  // Defensive check: if config doesn't exist, return original
  if (!config || !config.modelMap) {
    console.warn(`[providerExecution] No config found for provider "${provider}", using model name as-is: ${uiModelName}`)
    return uiModelName
  }
  
  const normalized = config.modelMap[uiModelName] || config.modelMap[uiModelName.toLowerCase()]
  
  if (normalized) {
    return normalized
  }
  
  // Fallback: return original if not in map
  console.warn(`[providerExecution] Model name "${uiModelName}" not in map for ${provider}, using as-is`)
  return uiModelName
}

/**
 * PHASE C¾: Get execution method for provider
 */
export function getExecutionMethod(
  provider: ProviderName,
  stream: boolean
): ProviderExecutionConfig['streamMethod'] | ProviderExecutionConfig['nonStreamMethod'] {
  const config = ProviderExecutionConfigs[provider]
  
  if (stream && config.supportsStreaming && config.streamMethod) {
    return config.streamMethod
  }
  
  return config.nonStreamMethod
}
