"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { FaCode, FaChevronDown, FaSignInAlt, FaRocket } from "react-icons/fa";

const navItems = [
  {
    label: "Products",
    description: "AI-powered tools for every stage of development",
    overviewLink: "/products",
    links: [
      { label: "DevMate Studio", href: "/products/studio" },
      { label: "AI Agents", href: "/products/agents" },
      { label: "Code Generation", href: "/products/codegen" },
      { label: "Debugging Assistant", href: "/products/debug" },
      { label: "Documentation AI", href: "/products/docs" },
    ],
  },
  {
    label: "Solutions",
    description: "Built for teams shipping faster with AI",
    overviewLink: "/solutions",
    links: [
      { label: "Enterprise", href: "/solutions/enterprise" },
      { label: "Frontend", href: "/solutions/frontend" },
      { label: "Fullstack", href: "/solutions/fullstack" },
      { label: "Science & ML", href: "/solutions/science" },
      { label: "Marketer", href: "/solutions/marketer" },
    ],
  },
  {
    label: "Developers",
    description: "Tools and resources for modern developers",
    overviewLink: "/developers",
    links: [
      { label: "Documentation", href: "/developers/docs" },
      { label: "API Reference", href: "/developers/api" },
      { label: "SDKs", href: "/developers/sdks" },
      { label: "CLI", href: "/developers/cli" },
      { label: "Community", href: "/developers/community" },
    ],
  },
  {
    label: "Resources",
    description: "Everything you need to stay up-to-date and get help",
    overviewLink: "/resources",
    links: [
      { label: "Documentation", href: "/resources/docs" },
      { label: "Changelog", href: "/resources/changelog" },
      { label: "Support", href: "/resources/support" },
      { label: "Press", href: "/resources/press" },
      { label: "Releases", href: "/resources/releases" },
    ],
  },
  {
    label: "Enterprise",
    description: "Scale AI development across your organization",
    overviewLink: "/enterprise",
    links: [
      { label: "Security", href: "/enterprise/security" },
      { label: "Compliance", href: "/enterprise/compliance" },
      { label: "SSO & Access", href: "/enterprise/sso" },
      { label: "Dedicated Support", href: "/enterprise/support" },
      { label: "Contact Sales", href: "/enterprise/contact" },
    ],
  },
];

export default function Navbar() {
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);
  const [isScrolled, setIsScrolled] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 10);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setActiveDropdown(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <nav
      ref={navRef}
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
        isScrolled
          ? "bg-[#0a0a0f]/95 backdrop-blur-md border-b border-white/8"
          : "bg-transparent border-b border-transparent"
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="flex items-center gap-2 text-white hover:opacity-80 transition-opacity"
              aria-label="DevMate Home"
            >
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center">
                <FaCode className="w-6 h-6 text-white" />
              </div>
              <span className="text-xl font-bold tracking-tight">DevMate</span>
            </Link>
          </div>

          <div className="hidden md:flex items-center gap-8">
            {navItems.map((item) => (
              <div
                key={item.label}
                className="relative"
                onMouseEnter={() => setActiveDropdown(item.label)}
                onMouseLeave={() => setActiveDropdown(null)}
              >
                <button
                  className="flex items-center gap-1.5 text-slate-300 hover:text-white transition-colors duration-200 text-sm font-medium px-2 py-2"
                  aria-haspopup="true"
                  aria-expanded={activeDropdown === item.label}
                >
                  {item.label}
                  <FaChevronDown
                    className={`w-4 h-4 transition-transform duration-200 ${activeDropdown === item.label ? "rotate-180" : ""}`}
                  />
                </button>

                <AnimatePresence>
                  {activeDropdown === item.label && (
                    <motion.div
                      ref={dropdownRef}
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.2, ease: "easeOut" }}
                      className="absolute top-full left-1/2 -translate-x-1/2 mt-2 w-[560px] bg-[#13131a] rounded-xl border border-white/8 shadow-2xl overflow-hidden"
                      role="menu"
                    >
                      <div className="p-6 grid grid-cols-2 gap-8">
                        <div className="pr-4">
                          <p className="text-slate-300 text-sm leading-relaxed mb-4">
                            {item.description}
                          </p>
                          <Link
                            href={item.overviewLink}
                            className="text-blue-400 hover:text-blue-300 text-sm font-medium inline-flex items-center gap-1 transition-colors"
                          >
                            See overview
                            <FaChevronDown className="w-3 h-3 rotate-180" />
                          </Link>
                        </div>
                        <div className="space-y-3">
                          {item.links.map((link) => (
                            <Link
                              key={link.label}
                              href={link.href}
                              className="block text-slate-300 hover:text-white transition-colors text-sm font-medium px-3 py-2 rounded-lg hover:bg-white/5"
                              role="menuitem"
                            >
                              {link.label}
                            </Link>
                          ))}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/auth/signin"
              className="hidden sm:inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-white/5 border border-white/10 rounded-full hover:bg-white/10 hover:border-white/20 transition-all duration-200"
            >
              <FaSignInAlt className="w-4 h-4" />
              Sign In
            </Link>
            <Link
              href="/domain/general"
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-500 to-purple-600 rounded-full shadow-lg shadow-blue-500/25 hover:shadow-blue-500/40 hover:from-blue-400 hover:to-purple-500 transition-all duration-200"
            >
              <FaRocket className="w-4 h-4" />
              Open App
            </Link>
          </div>
        </div>
      </div>
    </nav>
  );
}