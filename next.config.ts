import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  images: {
    // Poster gravitas: quality 100 allowed; large device widths for 2–3-up slate.
    qualities: [75, 90, 100],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [64, 96, 128, 256, 384, 512, 640, 768],
  },
  async redirects() {
    return [
      {
        source: "/construction",
        destination: "/",
        permanent: true,
      },
    ]
  },
  async rewrites() {
    return [
      {
        source: "/films/bonde/short-poster.jpg",
        destination: "/films/bonde/poster.jpg",
      },
    ]
  },
}

export default nextConfig
