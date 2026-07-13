"use client";

import Link from "next/link";
import { FaCode, FaGithub, FaTwitter, FaDiscord } from "react-icons/fa";

const footerLinks = {
  Product: [
    { label: "Studio", href: "/products/studio" },
    { label: "AI Agents", href: "/products/agents" },
    { label: "Code Generation", href: "/products/codegen" },
    { label: "Debugging", href: "/products/debug" },
    { label: "Pricing", href: "/pricing" },
  ],
  Solutions: [
    { label: "Enterprise", href: "/solutions/enterprise" },
    { label: "Frontend", href: "/solutions/frontend" },
    { label: "Fullstack", href: "/solutions/fullstack" },
    { label: "Data Science", href: "/solutions/science" },
    { label: "Marketing", href: "/solutions/marketer" },
  ],
  Developers: [
    { label: "Documentation", href: "/developers/docs" },
    { label: "API Reference", href: "/developers/api" },
    { label: "SDKs", href: "/developers/sdks" },
    { label: "CLI", href: "/developers/cli" },
    { label: "Community", href: "/developers/community" },
  ],
  Resources: [
    { label: "Blog", href: "/resources/blog" },
    { label: "Changelog", href: "/resources/changelog" },
    { label: "Support", href: "/resources/support" },
    { label: "Press", href: "/resources/press" },
    { label: "Status", href: "/status" },
  ],
  Company: [
    { label: "About", href: "/about" },
    { label: "Careers", href: "/careers" },
    { label: "Contact", href: "/contact" },
    { label: "Privacy", href: "/privacy" },
    { label: "Terms", href: "/terms" },
  ],
};

export default function Footer() {
  return (
    <footer className="relative py-16 px-4 sm:px-6 lg:px-8 z-10 border-t border-white/8">
      <div className="max-w-7xl mx-auto">
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-8 mb-12">
          <div className="col-span-2 lg:col-span-1">
            <Link href="/" className="flex items-center gap-2 text-white hover:opacity-80 transition-opacity">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center">
                <FaCode className="w-6 h-6 text-white" />
              </div>
              <span className="text-xl font-bold">DevMate</span>
            </Link>
            <p className="text-slate-400 text-sm mt-4 max-w-xs">
              AI-powered development workspace for teams building the future.
            </p>
            <div className="flex gap-4 mt-6">
              <a href="https://github.com" target="_blank" rel="noopener noreferrer" className="text-slate-400 hover:text-white transition-colors">
                <FaGithub className="w-5 h-5" />
              </a>
              <a href="https://twitter.com" target="_blank" rel="noopener noreferrer" className="text-slate-400 hover:text-white transition-colors">
                <FaTwitter className="w-5 h-5" />
              </a>
              <a href="https://discord.com" target="_blank" rel="noopener noreferrer" className="text-slate-400 hover:text-white transition-colors">
                <FaDiscord className="w-5 h-5" />
              </a>
            </div>
          </div>

          {Object.entries(footerLinks).map(([category, links]) => (
            <div key={category}>
              <h4 className="font-semibold text-white mb-4">{category}</h4>
              <ul className="space-y-3">
                {links.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="text-slate-400 hover:text-white text-sm transition-colors"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="pt-8 border-t border-white/8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-slate-500 text-sm">
            © {new Date().getFullYear()} DevMate. All rights reserved.
          </p>
          <div className="flex items-center gap-6 text-sm text-slate-500">
            <Link href="/privacy" className="hover:text-white transition-colors">Privacy</Link>
            <Link href="/terms" className="hover:text-white transition-colors">Terms</Link>
            <Link href="/cookies" className="hover:text-white transition-colors">Cookies</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}