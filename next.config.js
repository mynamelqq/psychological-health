/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    unoptimized: true,
  },
  // 避免内存问题
  swcMinify: false,
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production',
  },
  // 减少并行构建
  experimental: {
    workerThreads: false,
    cpus: 1,
  },
}

module.exports = nextConfig