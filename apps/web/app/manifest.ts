import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Arcenray",
    short_name: "Arcenray",
    description:
      "Watch independent short films, meet the filmmakers and creative crew behind them, and find collaborators for your next project.",
    start_url: "/",
    display: "standalone",
    background_color: "#0e0f0e",
    theme_color: "#0e0f0e",
    icons: [
      {
        src: "/brand/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/brand/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
