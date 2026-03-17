/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  
  // Optimize chunk loading and reduce timeout issues
  webpack: (config, { isServer }) => {
    // Add fallbacks for Node.js modules in client bundle
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        net: false,
        tls: false,
        crypto: false,
        stream: false,
        url: false,
        zlib: false,
        http: false,
        https: false,
        assert: false,
        os: false,
        path: false,
      }
    }
    
    // pdfkit is handled via dynamic import, no need to mark as external
    // The dynamic import in PDFGenerator.ts will handle it gracefully
    
    // Ignore optional dependencies that may not be installed
    config.resolve.alias = {
      ...config.resolve.alias,
    }
    
    return config
  },
  
  // Increase timeout for chunk loading
  onDemandEntries: {
    maxInactiveAge: 60 * 1000,
    pagesBufferLength: 5,
  },
  
  // Optimize chunk generation
  experimental: {
    optimizePackageImports: ['@/app/components'],
  },
  
  // Standalone output for Docker
  output: 'standalone',
  
  async headers() {
    const headers = [
      {
        source: '/:path*',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
        ],
      },
    ]

    if (process.env.NODE_ENV === 'development') {
      headers[0].headers.push(
        { key: 'Access-Control-Allow-Origin', value: '*' },
        { key: 'Access-Control-Allow-Methods', value: 'GET,POST,PUT,DELETE,OPTIONS' },
        { key: 'Access-Control-Allow-Headers', value: 'Content-Type, Authorization' }
      )
    }

    return headers
  },
}

module.exports = nextConfig
