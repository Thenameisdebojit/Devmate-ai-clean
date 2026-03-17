import { NextRequest, NextResponse } from 'next/server'

const UPLOAD_SERVICE_URL = process.env.UPLOAD_SERVICE_URL || ''

/**
 * POST /api/kre/upload/file
 * Proxies file upload to the General domain Python upload service (MinIO + queue).
 * Body: multipart/form-data with "file" and "doc_type" (pdf | image | audio).
 * Returns 202 with doc_id and status when the Python service accepts the upload.
 */
export async function POST(req: NextRequest) {
  if (!UPLOAD_SERVICE_URL) {
    return NextResponse.json(
      { error: 'Upload service not configured (UPLOAD_SERVICE_URL)' },
      { status: 503 }
    )
  }
  try {
    const formData = await req.formData()
    const file = formData.get('file') as File | null
    const docType = (formData.get('doc_type') as string) || 'pdf'
    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 })
    }
    if (!['pdf', 'image', 'audio'].includes(docType)) {
      return NextResponse.json(
        { error: 'doc_type must be pdf, image, or audio' },
        { status: 400 }
      )
    }
    const url = `${UPLOAD_SERVICE_URL.replace(/\/$/, '')}/api/v1/upload/file`
    const proxyForm = new FormData()
    proxyForm.append('file', file)
    proxyForm.append('doc_type', docType)
    let res: Response
    try {
      res = await fetch(url, {
        method: 'POST',
        body: proxyForm,
        headers: {},
      })
    } catch (err: any) {
      const msg = err?.message || 'Upload service unreachable'
      return NextResponse.json(
        {
          error: `${msg}. Is the upload service running? Set UPLOAD_SERVICE_URL in .env and run start.bat.`,
        },
        { status: 502 }
      )
    }
    const text = await res.text()
    let data: Record<string, unknown>
    try {
      data = text ? JSON.parse(text) : {}
    } catch {
      return NextResponse.json(
        { error: 'Upload service returned invalid JSON', detail: text },
        { status: 502 }
      )
    }
    if (!res.ok) {
      const detail = (data as { detail?: string }).detail
      const errMsg =
        res.status === 502
          ? 'Upload service error. Check that Redis and MinIO are running (start.bat).'
          : detail || 'Upload failed'
      return NextResponse.json({ error: errMsg, ...data }, { status: res.status })
    }
    return NextResponse.json(data, { status: res.status })
  } catch (error: any) {
    console.error('[KRE Upload File] Error:', error)
    const msg =
      error?.code === 'ECONNREFUSED' || error?.message?.includes('fetch')
        ? 'Upload service unreachable. Set UPLOAD_SERVICE_URL and run start.bat (Upload API + Redis + MinIO).'
        : error?.message || 'Failed to upload file'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
