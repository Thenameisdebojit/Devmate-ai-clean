"use client";

import { motion } from "framer-motion";
import { FaSearch, FaCode, FaBug, FaRocket, FaBrain, FaDatabase, FaGlobe, FaLock } from "react-icons/fa";

const features = [
  {
    icon: FaSearch,
    title: "Universal Search",
    description: "AI-powered search across your codebase, docs, and the web — find answers instantly.",
  },
  {
    icon: FaCode,
    title: "Code Generation",
    description: "Generate production-ready code from natural language — from components to full applications.",
  },
  {
    icon: FaBrain,
    title: "AI Agents",
    description: "Specialized agents for frontend, backend, database, DevOps, and more — working in concert.",
  },
  {
    icon: FaBug,
    title: "Smart Debugging",
    description: "Identify root causes, get fixes, and understand errors with contextual AI analysis.",
  },
  {
    icon: FaDatabase,
    title: "Data & ML",
    description: "Generate queries, build pipelines, train models, and visualize data with AI assistance.",
  },
  {
    icon: FaGlobe,
    title: "Web Development",
    description: "Full-stack web dev from scaffolding to deployment — React, Next.js, Vue, and more.",
  },
  {
    icon: FaRocket,
    title: "Instant Deployment",
    description: "Ship to preview and production environments with zero-config deployments.",
  },
  {
    icon: FaLock,
    title: "Enterprise Security",
    description: "SOC 2 compliant, data never trains models, self-hosted options available.",
  },
];

export default function Features() {
  return (
    <section className="relative py-24 sm:py-32 px-4 sm:px-6 lg:px-8 z-10">
      <div className="max-w-7xl mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-center mb-16"
        >
          <h2 className="text-4xl sm:text-5xl font-extrabold text-white mb-6">
            Everything you need to{" "}
            <span className="bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text text-transparent">
              ship faster
            </span>
          </h2>
          <p className="text-slate-400 text-lg max-w-2xl mx-auto">
            DevMate combines the best AI models with deep developer tooling — all in one seamless workspace.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {features.map((feature, index) => (
            <motion.article
              key={feature.title}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-100px" }}
              transition={{ duration: 0.5, delay: index * 0.08 }}
              className="group p-6 bg-white/3 backdrop-blur-sm rounded-2xl border border-white/5 hover:border-white/10 hover:bg-white/5 transition-all duration-300"
            >
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-500/20 to-purple-500/20 flex items-center justify-center mb-4 group-hover:from-blue-500/30 group-hover:to-purple-500/30 transition-all duration-300">
                <feature.icon className="w-6 h-6 text-blue-400 group-hover:text-blue-300 transition-colors" />
              </div>
              <h3 className="text-xl font-bold text-white mb-2">{feature.title}</h3>
              <p className="text-slate-400 leading-relaxed">{feature.description}</p>
            </motion.article>
          ))}
        </div>
      </div>
    </section>
  );
}