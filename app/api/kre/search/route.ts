/**
 * KRE Search API Endpoint
 * New route for Knowledge Retrieval Engine (General domain only)
 */

import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { KREEngine } from '@/lib/kre/KREEngine'
import { isKREEnabled, getKREConfig } from '@/lib/kre/config'
import { MultimodalAnswerBuilder } from '@/lib/kre/multimodal/MultimodalAnswerBuilder'
import { AnswerFormat } from '@/lib/kre/multimodal/types'
import { withKreRateLimit } from '@/lib/kre/rateLimit/withKreRateLimit'
import { captureKreException } from '@/lib/kre/logging/KreSentry'

export const runtime = 'nodejs'

function hasAnyLLMConfigured(): boolean {
  const v = (s: string | undefined) => (s && String(s).trim().length > 0)
  return !!(
    v(process.env.OPENAI_API_KEY) ||
    v(process.env.GEMINI_API_KEY) ||
    v(process.env.ANTHROPIC_API_KEY) ||
    (process.env.VLLM_ENABLED === 'true' && v(process.env.VLLM_URL))
  )
}

async function handlePost(req: NextRequest) {
  let currentUser: Awaited<ReturnType<typeof getCurrentUser>> = undefined
  let body: Record<string, unknown> = {}
  try {
    currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    // Check if KRE is enabled
    if (!isKREEnabled()) {
      return NextResponse.json({ error: 'KRE is disabled' }, { status: 503 })
    }

    // Fail fast with clear JSON when no LLM is configured (avoids HTML 500 from deep errors)
    if (!hasAnyLLMConfigured()) {
      return NextResponse.json(
        {
          error:
            'No AI models available. Configure OPENAI_API_KEY, GEMINI_API_KEY, or ANTHROPIC_API_KEY in .env.local and restart the server.',
        },
        { status: 503 }
      )
    }

    body = (await req.json()) as Record<string, unknown>
    const { query, projectId, domain, format = 'all', scope, conversationId, focusMode, thinkingEnabled } = body

    // Validate query
    if (!query || typeof query !== 'string' || query.trim().length === 0) {
      return NextResponse.json({ error: 'Query is required' }, { status: 400 })
    }

    // Validate format
    const validFormats: AnswerFormat[] = ['text', 'pdf', 'images', 'all']
    const requestedFormat: AnswerFormat = validFormats.includes(format) ? format : 'all'

    // DOMAIN ISOLATION: KRE is General domain only
    // This ensures KRE is never used by other domains (research, data-science, etc.)
    // Other domains use the legacy RAG system via /api/rag/search
    if (domain && domain !== 'general') {
      return NextResponse.json(
        { error: 'KRE is only available for General domain' },
        { status: 403 }
      )
    }

    // Get user groups for access control
    const { connectDB } = await import('@/lib/mongodb')
    await connectDB()
    const User = (await import('@/models/User')).default
    const user = await User.findById(currentUser.userId)

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    const { AccessControl } = await import('@/lib/rag/AccessControl')
    const accessControl = new AccessControl()
    const userGroupIds = await accessControl.getUserGroups(String(user._id))

    // Execute KRE search
    const kreEngine = new KREEngine()
    const response = await kreEngine.search(query, {
      userId: String(user._id),
      groupIds: userGroupIds,
      projectId: projectId || undefined,
      conversationId: conversationId || undefined,
      focusMode: focusMode || undefined,
      thinkingEnabled: !!thinkingEnabled,
    })

    // Diagnostic: count uploaded (PDF/image) sources in citations
    const uploadCitationsCount =
      response.answer?.citations?.filter((c) => c?.url?.startsWith('upload://')).length ?? 0
    console.log('[KRE-Search] Response state:', {
      hasAnswer: !!response.answer,
      answerLength: response.answer?.answer?.length || 0,
      answerPreview: response.answer?.answer?.substring(0, 100) || 'NO ANSWER',
      citationsCount: response.answer?.citations?.length || 0,
      uploadSourcesCount: uploadCitationsCount,
      hasContext: !!response.context,
      webSources: response.context?.sources?.web || 0,
    })

    // Build multimodal answer if grounded answer exists
    let multimodalAnswer
    if (response.answer && response.context) {
      const multimodalBuilder = new MultimodalAnswerBuilder()
      
      multimodalAnswer = await multimodalBuilder.build(
        response.answer,
        response.context,
        query,
        requestedFormat,
        String(user._id),
        userGroupIds
      )

      // Add citations and followups from grounded answer
      if (response.answer.citations) {
        multimodalAnswer.citations = response.answer.citations
      }
      if (response.answer.followups) {
        multimodalAnswer.followups = response.answer.followups
      }
    }

    // Get API key availability status
    const config = getKREConfig()
    const apiKeyStatus = {
      tavily: config.tavilyEnabled,
      brave: config.braveEnabled,
      hasWebSearch: config.tavilyEnabled || config.braveEnabled,
    }

    // Log API key status for debugging
    console.log('[KRE-Search] API Key Status:', {
      tavily: apiKeyStatus.tavily,
      brave: apiKeyStatus.brave,
      hasWebSearch: apiKeyStatus.hasWebSearch,
      tavilyKeyPresent: !!process.env.TAVILY_API_KEY,
      braveKeyPresent: !!process.env.BRAVE_API_KEY,
    })

    return NextResponse.json({
      success: true,
      ...response,
      multimodal: multimodalAnswer,
      apiKeyStatus,
      _diagnostic: { uploadSourcesCount: uploadCitationsCount },
    })
  } catch (error: any) {
    const message = error?.message || 'Failed to search'
    console.error('[KRE-Search] Error:', message, error)
    try {
      captureKreException(error, {
        endpoint: 'kre-search',
        method: 'POST',
        userId: (typeof currentUser !== 'undefined' && currentUser) ? currentUser.userId : undefined,
        query: (typeof body !== 'undefined' && body?.query) ? String(body.query).substring(0, 100) : undefined,
      })
    } catch (_) { /* ignore Sentry errors */ }
    const isNoModel = /no ai models|OPENAI_API_KEY|GEMINI_API_KEY|ANTHROPIC_API_KEY/i.test(message)
    return NextResponse.json(
      { error: message },
      { status: isNoModel ? 503 : 500 }
    )
  }
}

/**
 * POST /api/kre/search
 * Search using Knowledge Retrieval Engine (General domain only)
 * Wrapped with General-domain KRE rate limiting.
 */
export const POST = withKreRateLimit(handlePost, { endpoint: 'kre-search' })
