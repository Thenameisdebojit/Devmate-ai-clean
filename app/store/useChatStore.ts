import { create } from 'zustand'

export type AIModelSelection = 'auto' | 'gpt-5.2' | 'gpt-5.4' | 'gpt-5.5' | 'gemini-3-pro' | 'gemini-3.1-pro' | 'gemini-2.5-flash' | 'grok-4.1' | 'grok-4.2' | 'kimi-k2' | 'kimi-2.6' | 'deepseek-3' | 'meta-llama'

export interface Message {
  id: string
  type: 'user' | 'assistant'
  content: string
  action?: 'generate' | 'explain' | 'rewrite' | 'fix'
  domain?: string
  modelUsed?: string
  timestamp: number
}

export interface LastRequest {
  action: 'generate' | 'explain' | 'rewrite' | 'fix'
  prompt?: string
  code?: string
  instructions?: string
  error?: string
  domain?: string
}

const THINKING_BY_MODEL_KEY = 'devmate-thinking-by-model'

function loadThinkingByModel(): Partial<Record<AIModelSelection, boolean>> {
  if (typeof window === 'undefined') return {}
  try {
    const raw = localStorage.getItem(THINKING_BY_MODEL_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, boolean>
    const valid: AIModelSelection[] = ['auto', 'gpt-5.2', 'gpt-5.4', 'gpt-5.5', 'gemini-3-pro', 'gemini-3.1-pro', 'gemini-2.5-flash', 'grok-4.1', 'grok-4.2', 'kimi-k2', 'kimi-2.6', 'deepseek-3', 'meta-llama']
    const out: Partial<Record<AIModelSelection, boolean>> = {}
    valid.forEach((m) => { if (typeof parsed[m] === 'boolean') out[m] = parsed[m] })
    return out
  } catch {
    return {}
  }
}

interface ChatStore {
  messages: Message[]
  lastRequest: LastRequest | null
  currentDomain: string
  selectedModel: AIModelSelection
  thinkingByModel: Partial<Record<AIModelSelection, boolean>>
  addMessage: (message: Omit<Message, 'id' | 'timestamp'>) => void
  clearMessages: () => void
  exportConversation: () => void
  updateLastMessage: (content: string, modelUsed?: string) => void
  setLastRequest: (request: LastRequest) => void
  getLastUserPrompt: () => string
  setMessages: (messages: Message[]) => void
  setDomain: (domain: string) => void
  setSelectedModel: (model: AIModelSelection) => void
  setThinkingForModel: (model: AIModelSelection, enabled: boolean) => void
  getThinkingForModel: (model: AIModelSelection) => boolean
  getThinkingEnabled: () => boolean
}

export const useChatStore = create<ChatStore>((set, get) => ({
  messages: [],
  lastRequest: null,
  currentDomain: typeof window !== 'undefined' ? localStorage.getItem('devmate-domain') || 'general' : 'general',
  selectedModel: (() => {
    if (typeof window === 'undefined') return 'auto'
    const raw = localStorage.getItem('devmate-model') as AIModelSelection | null
    if (raw === 'gpt-5.1') return 'gpt-5.2'
    if (raw === 'grok-4') return 'grok-4.1'
    const valid: AIModelSelection[] = ['auto', 'gpt-5.2', 'gpt-5.4', 'gpt-5.5', 'gemini-3-pro', 'gemini-3.1-pro', 'gemini-2.5-flash', 'grok-4.1', 'grok-4.2', 'kimi-k2', 'kimi-2.6', 'deepseek-3', 'meta-llama']
    return valid.includes(raw as any) ? (raw as AIModelSelection) : 'auto'
  })(),
  thinkingByModel: loadThinkingByModel(),

  addMessage: (message) => {
    const timestamp = Date.now()
    const newMessage: Message = {
      ...message,
      id: `${timestamp}-${Math.random().toString(36).substr(2, 9)}`,
      timestamp,
    }
    set((state) => ({
      messages: [...state.messages, newMessage],
    }))
  },
  
  updateLastMessage: (content, modelUsed) => {
    set((state) => {
      const messages = [...state.messages]
      if (messages.length > 0) {
        messages[messages.length - 1].content = content
        if (modelUsed) {
          messages[messages.length - 1].modelUsed = modelUsed
        }
      }
      return { messages }
    })
  },
  
  setLastRequest: (request) => set({ lastRequest: request }),
  
  getLastUserPrompt: () => {
    const { messages } = get()
    const lastUserMessage = [...messages].reverse().find((msg) => msg.type === 'user')
    return lastUserMessage?.content || ''
  },
  
  clearMessages: () => set({ messages: [], lastRequest: null }),
  
  setMessages: (messages) => set({ messages }),
  
  setDomain: (domain) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('devmate-domain', domain)
    }
    set({ currentDomain: domain })
  },
  
  setSelectedModel: (model) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('devmate-model', model)
    }
    set({ selectedModel: model })
  },

  setThinkingForModel: (model, enabled) => {
    set((state) => {
      const next = { ...state.thinkingByModel, [model]: enabled }
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(THINKING_BY_MODEL_KEY, JSON.stringify(next))
        } catch {}
      }
      return { thinkingByModel: next }
    })
  },
  getThinkingForModel: (model) => {
    const { thinkingByModel } = get()
    return thinkingByModel[model] ?? false
  },
  getThinkingEnabled: () => {
    const { selectedModel, thinkingByModel } = get()
    if (selectedModel === 'auto') return false
    return thinkingByModel[selectedModel] ?? false
  },

  exportConversation: () => {
    const { messages } = get()
    const text = messages
      .map((msg) => {
        const prefix = msg.type === 'user' ? 'You' : 'Devmate'
        const action = msg.action ? ` [${msg.action}]` : ''
        return `${prefix}${action}:\n${msg.content}\n`
      })
      .join('\n---\n\n')
    
    const blob = new Blob([text], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `devmate-conversation-${Date.now()}.txt`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  },
}))
