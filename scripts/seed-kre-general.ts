/**
 * Seed script for KRE General Domain
 * Seeds test data for General domain only
 */

import { connectDB } from '@/lib/mongodb'
import mongoose from 'mongoose'

async function seedGeneralDomain() {
  try {
    console.log('[Seed] Connecting to MongoDB...')
    await connectDB()

    // Import models
    const RAGAsset = (await import('@/models/RAGAsset')).default

    // Check if seed data already exists
    const existingCount = await RAGAsset.countDocuments({ domain: 'general' })
    if (existingCount > 0) {
      console.log(`[Seed] General domain already has ${existingCount} assets. Skipping seed.`)
      return
    }

    console.log('[Seed] Creating General domain seed data...')

    // Create sample General domain assets (text documents)
    const seedAssets = [
      {
        assetId: `seed-general-${Date.now()}-1`,
        filename: 'general-knowledge-intro.txt',
        domain: 'general',
        modality: 'text',
        status: 'completed',
        caption: 'Introduction to General Knowledge',
        extractedText: `General knowledge encompasses a wide range of topics including science, history, geography, and culture. 
        
This document provides an overview of key concepts that are useful for understanding the world around us.

Key topics include:
- Scientific principles and discoveries
- Historical events and timelines
- Geographic information
- Cultural and social phenomena

Understanding general knowledge helps in making informed decisions and engaging in meaningful conversations.`,
        tags: ['general', 'knowledge', 'education'],
        metadata: {
          wordCount: 89,
          source: 'seed',
        },
        userId: 'system',
        groupIds: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        assetId: `seed-general-${Date.now()}-2`,
        filename: 'search-engine-basics.txt',
        domain: 'general',
        modality: 'text',
        status: 'completed',
        caption: 'Search Engine Basics',
        extractedText: `Search engines are powerful tools for finding information on the internet. They use complex algorithms to index and rank web pages based on relevance.

Key concepts:
- Indexing: How search engines catalog web content
- Ranking: How results are ordered by relevance
- Keywords: Terms used to match queries
- Algorithms: The mathematical formulas that determine relevance

Modern search engines use machine learning and natural language processing to understand user intent and provide accurate results.`,
        tags: ['general', 'technology', 'search'],
        metadata: {
          wordCount: 95,
          source: 'seed',
        },
        userId: 'system',
        groupIds: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]

    // Insert seed assets
    for (const asset of seedAssets) {
      await RAGAsset.create(asset)
      console.log(`[Seed] Created asset: ${asset.filename}`)
    }

    console.log(`[Seed] Successfully seeded ${seedAssets.length} General domain assets.`)
  } catch (error: any) {
    console.error('[Seed] Error seeding General domain:', error.message)
    throw error
  } finally {
    await mongoose.connection.close()
  }
}

// Run if called directly
if (require.main === module) {
  seedGeneralDomain()
    .then(() => {
      console.log('[Seed] Seed completed successfully')
      process.exit(0)
    })
    .catch((error) => {
      console.error('[Seed] Seed failed:', error)
      process.exit(1)
    })
}

export { seedGeneralDomain }
