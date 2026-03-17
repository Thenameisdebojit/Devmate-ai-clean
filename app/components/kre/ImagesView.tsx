/**
 * Images View Component
 * Displays images in Perplexity-style grid format
 */

'use client'

import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ImageAnswer } from '@/lib/kre/multimodal/types'
import { ContextChunk } from '@/lib/kre/types'

interface ImagesViewProps {
  images: ImageDisplayItem[]
  query: string
}

export interface ImageDisplayItem {
  url: string
  caption: string
  source: string
  thumbnailUrl?: string
  metadata?: {
    type?: 'diagram' | 'chart' | 'screenshot' | 'photo'
    width?: number
    height?: number
  }
}

export default function ImagesView({ images, query }: ImagesViewProps) {
  const [selectedImage, setSelectedImage] = useState<ImageDisplayItem | null>(null)

  if (images.length === 0) {
    return (
      <div className="py-12 text-center">
        <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center">
          <svg className="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
            />
          </svg>
        </div>
        <p className="text-gray-600 dark:text-gray-400">No images found for this query</p>
      </div>
    )
  }

  return (
    <>
      <div className="space-y-6">
        {/* Header */}
        <div className="mb-6">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-1">
            Image results for: <span className="text-[#21808d] dark:text-[#21808d]">{query}</span>
          </h2>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            {images.length} {images.length === 1 ? 'image' : 'images'} found
          </p>
        </div>

        {/* Image Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
          {images.map((image, index) => (
            <motion.div
              key={index}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: index * 0.05 }}
              className="group relative aspect-square bg-gray-100 dark:bg-gray-800 rounded-lg sm:rounded-xl overflow-hidden border border-gray-200/50 dark:border-gray-700/50 hover:border-[#21808d]/30 dark:hover:border-[#21808d]/30 hover:shadow-md transition-all cursor-pointer"
              onClick={() => setSelectedImage(image)}
            >
              {/* Image */}
              <img
                src={image.thumbnailUrl || image.url}
                alt={image.caption}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                loading="lazy"
                onError={(e) => {
                  // Fallback to placeholder on error
                  const target = e.target as HTMLImageElement
                  target.src = `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='400'%3E%3Crect fill='%23e5e7eb' width='400' height='400'/%3E%3Ctext x='50%25' y='50%25' text-anchor='middle' dy='.3em' fill='%239ca3af' font-family='sans-serif' font-size='16'%3EImage%3C/text%3E%3C/svg%3E`
                }}
              />

              {/* Caption Overlay */}
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/0 to-black/0 opacity-0 group-hover:opacity-100 transition-opacity">
                <div className="absolute bottom-0 left-0 right-0 p-3">
                  <p className="text-white text-sm line-clamp-2 font-medium">{image.caption}</p>
                  <p className="text-white/80 text-xs mt-1 capitalize">{image.source}</p>
                </div>
              </div>

              {/* Type Badge */}
              {image.metadata?.type && (
                <div className="absolute top-2 right-2 px-2 py-1 bg-black/50 backdrop-blur-sm rounded text-white text-xs capitalize opacity-0 group-hover:opacity-100 transition-opacity">
                  {image.metadata.type}
                </div>
              )}
            </motion.div>
          ))}
        </div>
      </div>

      {/* Full-Size Image Modal */}
      <AnimatePresence>
        {selectedImage && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
            onClick={() => setSelectedImage(null)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="relative max-w-4xl max-h-[90vh] w-full"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Close Button */}
              <button
                onClick={() => setSelectedImage(null)}
                className="absolute top-4 right-4 z-10 w-10 h-10 bg-white/10 backdrop-blur-sm rounded-full flex items-center justify-center text-white hover:bg-white/20 transition-colors"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>

              {/* Image */}
              <img
                src={selectedImage.url}
                alt={selectedImage.caption}
                className="w-full h-auto max-h-[90vh] object-contain rounded-lg"
              />

              {/* Caption */}
              <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-6 rounded-b-lg">
                <p className="text-white text-lg font-medium mb-2">{selectedImage.caption}</p>
                <div className="flex items-center gap-4 text-white/80 text-sm">
                  <span className="capitalize">Source: {selectedImage.source}</span>
                  {selectedImage.metadata?.type && (
                    <>
                      <span>•</span>
                      <span className="capitalize">Type: {selectedImage.metadata.type}</span>
                    </>
                  )}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

/**
 * Extract images from multimodal answer and chunks
 */
export function extractImages(
  multimodalImages?: ImageAnswer[],
  chunks?: ContextChunk[]
): ImageDisplayItem[] {
  const images: ImageDisplayItem[] = []
  const seenUrls = new Set<string>()

  // Add multimodal images (already processed)
  if (multimodalImages) {
    for (const img of multimodalImages) {
      if (!img.url || seenUrls.has(img.url)) continue
      seenUrls.add(img.url)

      images.push({
        url: img.url,
        caption: img.caption,
        source: img.source,
        thumbnailUrl: img.thumbnailUrl,
        metadata: img.metadata,
      })
    }
  }

  // Add images from chunks (if any)
  if (chunks) {
    for (const chunk of chunks) {
      if (chunk.modality !== 'image') continue

      const imageUrl = chunk.metadata?.imageUrl || chunk.url
      if (!imageUrl || seenUrls.has(imageUrl)) continue
      seenUrls.add(imageUrl)

      images.push({
        url: imageUrl,
        caption: chunk.metadata?.caption || chunk.content || 'Image',
        source: chunk.source === 'image' ? 'kb' : chunk.source,
        thumbnailUrl: (chunk.metadata as any)?.thumbnailUrl || imageUrl,
        metadata: {
          type: (chunk.metadata as any)?.diagramType,
        },
      })
    }
  }

  return images
}
