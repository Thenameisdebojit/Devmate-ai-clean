'use client'

import { motion } from 'framer-motion'
import { FaBrain, FaCode, FaDatabase, FaSearch } from 'react-icons/fa'

const features = [
  {
    icon: <FaSearch className="h-6 w-6" />,
    title: 'KRE Research Engine',
    description:
      'Grounded answers with retrieval, citations, and multi-source synthesis.',
  },
  {
    icon: <FaCode className="h-6 w-6" />,
    title: 'Multi-domain IDE',
    description:
      'Switch between General, Web Dev, ML/AI, and Data Science workspaces.',
  },
  {
    icon: <FaBrain className="h-6 w-6" />,
    title: 'Multi-model AI',
    description:
      'Gemini, OpenAI, and more — orchestrated for the right task every time.',
  },
  {
    icon: <FaDatabase className="h-6 w-6" />,
    title: 'Knowledge base & uploads',
    description:
      'Upload PDFs, audio, and images — query your own documents in chat.',
  },
]

export default function InteractiveShowcase() {
  return (
    <section id="features" className="relative px-4 py-24 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="mb-16 text-center"
        >
          <h2 className="mb-4 text-3xl font-bold sm:text-4xl">
            Everything you need to ship faster
          </h2>
          <p className="mx-auto max-w-2xl text-gray-400">
            From first question to production-ready output — DevMate keeps research,
            code, and context in one flow.
          </p>
        </motion.div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((feature, index) => (
            <motion.div
              key={feature.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: index * 0.1 }}
              className="group rounded-2xl border border-white/10 bg-white/5 p-6 backdrop-blur-sm transition-colors hover:border-electric-blue/30 hover:bg-white/[0.07]"
            >
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-electric-blue/20 text-electric-blue transition-colors group-hover:bg-electric-blue/30">
                {feature.icon}
              </div>
              <h3 className="mb-2 text-lg font-semibold">{feature.title}</h3>
              <p className="text-sm leading-relaxed text-gray-400">
                {feature.description}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  )
}
