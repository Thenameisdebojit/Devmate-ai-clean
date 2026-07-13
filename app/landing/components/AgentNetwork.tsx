'use client'

import Link from 'next/link'
import { motion } from 'framer-motion'
import { FaArrowRight } from 'react-icons/fa'

const domains = [
  { name: 'General', path: '/domain/general', color: 'from-blue-500 to-cyan-400' },
  { name: 'Web Dev', path: '/domain/web-dev', color: 'from-purple-500 to-pink-400' },
  { name: 'ML / AI', path: '/domain/ml-ai', color: 'from-orange-500 to-yellow-400' },
  { name: 'Data Science', path: '/domain/data-science', color: 'from-green-500 to-emerald-400' },
]

export default function AgentNetwork() {
  return (
    <section className="relative px-4 py-24 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-white/[0.06] to-white/[0.02] p-8 sm:p-12"
        >
          <div className="grid items-center gap-10 lg:grid-cols-2">
            <div>
              <h2 className="mb-4 text-3xl font-bold sm:text-4xl">
                Pick your domain, start building
              </h2>
              <p className="mb-8 text-gray-400">
                Each workspace is tuned for its domain — tools, prompts, and UI
                adapt so you stay in flow.
              </p>
              <Link
                href="/domain/general"
                className="group inline-flex items-center gap-2 rounded-xl bg-electric-blue px-6 py-3 font-semibold text-white transition-all hover:bg-electric-blue/90"
              >
                Launch workspace
                <FaArrowRight className="transition-transform group-hover:translate-x-1" />
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-4">
              {domains.map((domain, index) => (
                <motion.div
                  key={domain.name}
                  initial={{ opacity: 0, scale: 0.95 }}
                  whileInView={{ opacity: 1, scale: 1 }}
                  viewport={{ once: true }}
                  transition={{ delay: index * 0.08 }}
                >
                  <Link
                    href={domain.path}
                    className="block rounded-2xl border border-white/10 bg-[#0A0A0A]/80 p-5 transition-all hover:border-white/20 hover:bg-[#0A0A0A]"
                  >
                    <div
                      className={`mb-3 h-1.5 w-12 rounded-full bg-gradient-to-r ${domain.color}`}
                    />
                    <span className="font-medium text-white">{domain.name}</span>
                  </Link>
                </motion.div>
              ))}
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  )
}
