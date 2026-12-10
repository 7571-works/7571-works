import type { MetadataRoute } from "next";
export default function sitemap(): MetadataRoute.Sitemap {
  const base =
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? "https://" + process.env.VERCEL_PROJECT_PRODUCTION_URL
      : null);
  return base
    ? [
        "",
        "/markets",
        "/trade",
        "/zap",
        "/lab",
        "/radar",
        "/rollover",
        "/income-ladder",
        "/triggers",
        "/stress",
        "/liquidity",
        "/treasury",
        "/earn",
        "/strategies",
        "/rates",
        "/analytics",
        "/docs",
        "/risks",
      ].map((p) => ({ url: base + p, changeFrequency: "weekly" }))
    : [];
}
