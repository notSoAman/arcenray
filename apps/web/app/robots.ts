import type { MetadataRoute } from "next";

const siteUrl = "https://arcenray.com";

const privatePaths = [
  "/admin/",
  "/api/",
  "/auth/",
  "/chats/",
  "/onboarding/",
  "/profile/edit/",
  "/publish/",
  "/rooms/",
  "/settings/",
  "/watch/",
];

const aiSearchBots = [
  "OAI-SearchBot",
  "ChatGPT-User",
  "PerplexityBot",
  "Claude-SearchBot",
  "Claude-User",
  "Google-Extended",
  "Bingbot",
  "Applebot-Extended",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: privatePaths,
      },
      ...aiSearchBots.map((userAgent) => ({
        userAgent,
        allow: "/",
        disallow: privatePaths,
      })),
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
