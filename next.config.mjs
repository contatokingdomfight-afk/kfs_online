import bundleAnalyzer from "@next/bundle-analyzer";
import { withSentryConfig } from "@sentry/nextjs";
import path from "node:path";

const withBundleAnalyzer = bundleAnalyzer({
  enabled: process.env.ANALYZE === "true",
});

/** Build para Cloudflare Workers (OpenNext): sem Sentry no servidor por causa do limite de 10 MiB. */
const isCloudflare = process.env.DEPLOY_TARGET === "cloudflare";

/** @type {import('next').NextConfig} */
const nextConfig = {
  env: { NEXT_PUBLIC_DEPLOY_TARGET: isCloudflare ? "cloudflare" : "vercel" },
  webpack(config, { isServer }) {
    if (isCloudflare && isServer) {
      config.resolve.alias = {
        ...config.resolve.alias,
        "@sentry/nextjs$": path.resolve("lib/cloudflare/sentry-server-stub.ts"),
      };
    }
    return config;
  },
  /** Tribo: até 4 imagens × 3 MB no FormData da Server Action (o default do Next é 1 MB). */
  experimental: {
    serverActions: {
      bodySizeLimit: "15mb",
    },
  },
  /** Fotos do Storage do Supabase via /_next/image (lib/optimized-image.ts): poupa egress do Supabase. */
  images: {
    remotePatterns: [{ protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/object/public/**" }],
    minimumCacheTTL: 2592000,
  },
  async redirects() {
    return [
      { source: "/julgamento", destination: "/arbitragem", permanent: true },
      { source: "/modalidades/muay-thai", destination: "/muay-thai-sintra", permanent: true },
      // Boxe, Kickboxing e MMA saíram da oferta (dez/2026). Permanente (308) para o Google as retirar dos resultados;
      // se alguma voltar, tira daqui a linha dela (browsers que já a visitaram podem guardar o redirecionamento).
      { source: "/modalidades/boxe", destination: "/modalidades", permanent: true },
      { source: "/boxe-sintra", destination: "/modalidades", permanent: true },
      { source: "/kickboxing-sintra", destination: "/modalidades", permanent: true },
      { source: "/mma-sintra", destination: "/modalidades", permanent: true },
      { source: "/modalidades/jiu-jitsu", destination: "/jiu-jitsu-sintra", permanent: true },
    ];
  },
  /** Pedidos legados a /favicon.ico passam a servir o ícone gerado em app/icon.tsx */
  async rewrites() {
    return [{ source: "/favicon.ico", destination: "/icon" }];
  },
};

export default isCloudflare
  ? withBundleAnalyzer(nextConfig)
  : withSentryConfig(withBundleAnalyzer(nextConfig), {
      org: process.env.SENTRY_ORG,
      project: process.env.SENTRY_PROJECT,
      silent: !process.env.CI,
      widenClientFileUpload: true,
      disableLogger: true,
      automaticVercelMonitors: true,
      sourcemaps: {
        disable: process.env.NODE_ENV !== "production",
      },
    });
