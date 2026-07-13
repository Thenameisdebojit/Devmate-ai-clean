'use client'

import { motion } from 'framer-motion'
import { FaLock, FaShieldAlt, FaUserSecret } from 'react-icons/fa'

const trustItems = [
  {
    icon: <FaShieldAlt className="h-5 w-5" />,
    title: 'Secure by design',
    description: 'JWT auth, encrypted sessions, and server-side API key handling.',
  },
  {
    icon: <FaLock className="h-5 w-5" />,
    title: 'Your data stays yours',
    description: 'Chat history and uploads stored in your MongoDB instance.',
  },
  {
    icon: <FaUserSecret className="h-5 w-5" />,
    title: 'Private workspaces',
    description: 'Domain-scoped chats with optional sharing when you choose.',
  },
]

export default function TrustSection() {
  return (
    <section className="relative px-4 py-24 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="mb-12 text-center"
        >
          <h2 className="mb-4 text-3xl font-bold sm:text-4xl">
            Built for serious developers
          </h2>
          <p className="text-gray-400">
            Production-minded defaults — run locally with Docker or deploy when ready.
          </p>
        </motion.div>

        <div className="grid gap-6 md:grid-cols-3">
          {trustItems.map((item, index) => (
            <motion.div
              key={item.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: index * 0.1 }}
              className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-center"
            >
              <div className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-electric-blue/20 text-electric-blue">
                {item.icon}
              </div>
              <h3 className="mb-2 font-semibold">{item.title}</h3>
              <p className="text-sm text-gray-400">{item.description}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  )
}
