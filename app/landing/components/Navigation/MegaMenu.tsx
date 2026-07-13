'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { FaChevronDown, FaCode, FaBrain, FaCloud, FaPlug, FaRocket, FaUsers, FaBook, FaChartLine, FaShieldAlt } from 'react-icons/fa';
import { useAuthStore } from '@/app/store/useAuthStore';

const navigationItems = [
  {
    title: 'Products',
    items: [
      { icon: <FaCode />, title: 'DevMate Studio', description: 'AI-powered code generation and development', href: '/products/studio' },
      { icon: <FaBrain />, title: 'DevMate Agents', description: 'Collaborative AI engineering team', href: '/products/agents' },
      { icon: <FaCloud />, title: 'DevMate Cloud', description: 'Deploy and scale your applications', href: '/products/cloud' },
      { icon: <FaPlug />, title: 'DevMate API', description: 'Integrate AI capabilities into your workflow', href: '/products/api' },
    ]
  },
  {
    title: 'Solutions',
    items: [
      { icon: <FaRocket />, title: 'Startups', description: 'Launch fast with AI assistance', href: '/solutions/startups' },
      { icon: <FaUsers />, title: 'Enterprises', description: 'Enterprise-grade AI infrastructure', href: '/solutions/enterprise' },
      { icon: <FaCode />, title: 'Developers', description: 'Professional development tools', href: '/solutions/developers' },
      { icon: <FaUsers />, title: 'Agencies', description: 'White-label AI solutions', href: '/solutions/agencies' },
    ]
  },
  {
    title: 'Developers',
    items: [
      { icon: <FaBook />, title: 'Documentation', description: 'Comprehensive guides and API reference', href: '/developers/docs' },
      { icon: <FaCode />, title: 'SDKs', description: 'Client libraries for all major platforms', href: '/developers/sdks' },
      { icon: <FaCode />, title: 'CLI', description: 'Command-line interface for automation', href: '/developers/cli' },
      { icon: <FaPlug />, title: 'API Reference', description: 'Complete API documentation', href: '/developers/api' },
    ]
  },
  {
    title: 'Resources',
    items: [
      { icon: <FaBook />, title: 'Blog', description: 'Latest news and insights', href: '/resources/blog' },
      { icon: <FaChartLine />, title: 'Research', description: 'Technical research and whitepapers', href: '/resources/research' },
      { icon: <FaBook />, title: 'Changelog', description: 'Product updates and releases', href: '/resources/changelog' },
      { icon: <FaUsers />, title: 'Community', description: 'Join the developer community', href: '/resources/community' },
    ]
  },
  {
    title: 'Enterprise',
    items: [
      { icon: <FaShieldAlt />, title: 'Security', description: 'Enterprise-grade security and compliance', href: '/enterprise/security' },
      { icon: <FaChartLine />, title: 'Pricing', description: 'Flexible pricing for enterprises', href: '/enterprise/pricing' },
      { icon: <FaUsers />, title: 'Support', description: '24/7 dedicated support', href: '/enterprise/support' },
    ]
  }
];

export default function Navigation({ onOpenAuth }: { onOpenAuth: () => void }) {
  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const { isAuthenticated } = useAuthStore();
  const router = useRouter();

  const handleSignInClick = (e: React.MouseEvent) => {
    e.preventDefault();
    onOpenAuth();
  };

  const handleOpenAppClick = (e: React.MouseEvent) => {
    e.preventDefault();
    if (isAuthenticated) {
      router.push('/domain/general');
    } else {
      onOpenAuth();
    }
  };

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-[#050505]/80 backdrop-blur-md border-b border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-20">
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className="flex items-center space-x-2"
          >
            <Link href="/" className="flex items-center space-x-2">
              <div className="w-10 h-10 bg-gradient-to-br from-electric-blue to-purple-600 rounded-xl flex items-center justify-center">
                <FaCode className="w-6 h-6 text-white" />
              </div>
              <span className="text-2xl font-bold bg-gradient-to-r from-white to-gray-400 bg-clip-text text-transparent">
                DevMate
              </span>
            </Link>
          </motion.div>

          <div className="hidden lg:flex items-center space-x-8">
            {navigationItems.map((item, index) => (
              <div
                key={item.title}
                className="relative"
                onMouseEnter={() => setActiveMenu(item.title)}
                onMouseLeave={() => setActiveMenu(null)}
              >
                <button
                  className="flex items-center space-x-1 px-4 py-2 text-sm font-medium text-gray-300 hover:text-white transition-colors duration-200"
                >
                  <span>{item.title}</span>
                  <FaChevronDown className="w-3 h-3" />
                </button>

                <AnimatePresence>
                  {activeMenu === item.title && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 10 }}
                      transition={{ duration: 0.2 }}
                      className="absolute top-full left-0 mt-2 w-[600px] bg-[#0A0A0A] backdrop-blur-xl rounded-2xl border border-white/10 shadow-2xl overflow-hidden"
                    >
                      <div className="p-6">
                        <div className="grid grid-cols-2 gap-6">
                          {item.items.map((subItem, subIndex) => (
                            <motion.a
                              key={subIndex}
                              href={subItem.href}
                              initial={{ opacity: 0, x: -10 }}
                              animate={{ opacity: 1, x: 0 }}
                              transition={{ delay: subIndex * 0.05 }}
                              className="flex items-start space-x-4 p-4 rounded-xl hover:bg-white/5 transition-all duration-200 group"
                            >
                              <div className="w-10 h-10 bg-electric-blue/20 rounded-lg flex items-center justify-center text-electric-blue group-hover:bg-electric-blue/30 transition-colors">
                                {subItem.icon}
                              </div>
                              <div>
                                <h3 className="font-semibold text-white mb-1">{subItem.title}</h3>
                                <p className="text-sm text-gray-400">{subItem.description}</p>
                              </div>
                            </motion.a>
                          ))}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ))}
          </div>

          <div className="flex items-center space-x-4">
            <a href="/domain/general" onClick={handleSignInClick}>
              <motion.span
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className="inline-block px-6 py-2 text-sm font-medium text-white bg-electric-blue/20 border border-electric-blue/30 rounded-lg hover:bg-electric-blue/30 transition-all duration-200 cursor-pointer"
              >
                Sign In
              </motion.span>
            </a>
            <a href="/domain/general" onClick={handleOpenAppClick}>
              <motion.span
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className="inline-block px-6 py-2 text-sm font-medium text-white bg-gradient-to-r from-electric-blue to-purple-600 rounded-lg hover:shadow-lg hover:shadow-electric-blue/25 transition-all duration-200 cursor-pointer"
              >
                Open App
              </motion.span>
            </a>
          </div>
        </div>
      </div>
    </nav>
  );
}