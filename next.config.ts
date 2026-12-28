import type { NextConfig } from "next";

// Si on builde pour Capacitor/Tauri, on active l'export statique.
// Sur Vercel, on laisse Next.js compiler les fonctions Serverless (/api).
const isStaticExport = process.env.STATIC_EXPORT === "true";

const nextConfig: NextConfig = {
  ...(isStaticExport ? { output: "export" } : {}),

  ...(!isStaticExport
    ? {
        async headers() {
          return [
            {
              source: "/version.json",
              headers: [
                { key: "Access-Control-Allow-Origin", value: "*" },
                { key: "Cache-Control", value: "no-store, max-age=0" },
              ],
            },
            {
              source: "/mobile-release.json",
              headers: [
                { key: "Access-Control-Allow-Origin", value: "*" },
                { key: "Cache-Control", value: "no-store, max-age=0" },
              ],
            },
          ];
        },
      }
    : {}),

  distDir: process.env.NODE_ENV === "development" ? ".next-dev" : ".next",
  poweredByHeader: false,
  compress: true,

  serverExternalPackages: ["web-push"],

  experimental: {
    optimizePackageImports: ["lucide-react", "@supabase/supabase-js"],
  },

  allowedDevOrigins: ["192.168.1.6"],

  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "ui-avatars.com",
      },
    ],
  },
};

export default nextConfig;