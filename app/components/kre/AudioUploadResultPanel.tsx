'use client'

import { FiX } from 'react-icons/fi'

export interface DiarizedSegment {
  start_sec: number
  end_sec: number
  speaker_id: string
  text: string
}

export interface AudioUploadResultData {
  docId: string
  filename: string
  status: string
  summary?: string
  action_items?: string[]
  diarized_segments?: DiarizedSegment[]
  error?: string
}

interface AudioUploadResultPanelProps {
  data: AudioUploadResultData
  onClose: () => void
}

export default function AudioUploadResultPanel({ data, onClose }: AudioUploadResultPanelProps) {
  const { summary, action_items, diarized_segments, filename, error } = data
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50"
      role="dialog"
      aria-label="Audio processing result"
    >
      <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-hidden flex flex-col border border-gray-200 dark:border-gray-700">
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-gray-700">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
            Audio: {filename}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
            aria-label="Close"
          >
            <FiX className="w-5 h-5" />
          </button>
        </div>
        <div className="overflow-y-auto flex-1 p-4 space-y-4">
          {error && (
            <p className="text-red-600 dark:text-red-400 text-sm">{error}</p>
          )}
          {summary && (
            <section>
              <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Summary</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400 whitespace-pre-wrap">{summary}</p>
            </section>
          )}
          {action_items && action_items.length > 0 && (
            <section>
              <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Action items</h3>
              <ul className="list-disc list-inside text-sm text-gray-600 dark:text-gray-400 space-y-1">
                {action_items.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </section>
          )}
          {diarized_segments && diarized_segments.length > 0 && (
            <section>
              <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Transcript (by speaker)</h3>
              <div className="space-y-2 text-sm">
                {diarized_segments
                  .filter((s) => s.text?.trim())
                  .map((seg, i) => (
                    <div key={i} className="flex gap-2">
                      <span className="font-medium text-gray-500 dark:text-gray-400 shrink-0">
                        {seg.speaker_id}:
                      </span>
                      <span className="text-gray-700 dark:text-gray-300">{seg.text}</span>
                    </div>
                  ))}
              </div>
            </section>
          )}
          {!summary && !error && (!diarized_segments || diarized_segments.length === 0) && (
            <p className="text-sm text-gray-500 dark:text-gray-400">Processing complete. No summary or transcript available.</p>
          )}
        </div>
      </div>
    </div>
  )
}
