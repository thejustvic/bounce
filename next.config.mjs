/** @type {import('next').NextConfig} */

const nextConfig = {
  reactStrictMode: false,
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'https://githubusercontent.com'
      },
      {
        protocol: 'https',
        hostname: 'https://googleusercontent.com'
      },
      {
        protocol: 'https',
        hostname: 'https://digitaloceanspaces.com'
      }
    ]
  },
  turbopack: {
    rules: {
      '*.svg': {
        loaders: ['@svgr/webpack'],
        as: '*.js'
      }
    }
  }
}

export default nextConfig
