import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // Tailwind v4 runs as a Turbopack loader in Next 16 — no PostCSS config.
  turbopack: {
    rules: {
      '*.css': { loaders: ['@tailwindcss/turbopack'], as: '*.css' },
    },
  },

  // `partialPrefetching` requires `cacheComponents`, and `cacheComponents` (on by default from create-next-app) requires every
  // dynamic read to sit behind an explicit cache or Suspense boundary. Almost
  // every page here is session-scoped and genuinely dynamic, so it would buy
  // strictness we'd spend the deadline satisfying. Public listing pages get
  // their caching from an explicit `revalidate` instead.
  cacheComponents: false,

  images: {
    remotePatterns: [{ protocol: 'https', hostname: 'images.unsplash.com' }],
    // Seed listings draw from a shared pool of ~20 sources, and next/image
    // bills per unique (src, width, quality). Narrowing the width ladder keeps
    // total transformations well inside the Vercel Hobby allowance.
    imageSizes: [96, 256, 384],
    deviceSizes: [640, 828, 1200, 1920],
  },
}

export default nextConfig
