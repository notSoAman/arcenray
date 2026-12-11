export const SITE_URL = "https://arcenray.com";
export const SITE_NAME = "Arcenray";
export const SITE_DESCRIPTION =
  "Watch independent short films, meet the filmmakers and creative crew behind them, and find collaborators for your next project.";
export const SITE_TITLE_DEFAULT =
  "Arcenray — Watch Independent Short Films & Meet Filmmakers";

/** Safely serialize JSON-LD for inline `<script type="application/ld+json">`. */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function homeJsonLd() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${SITE_URL}/#organization`,
        name: SITE_NAME,
        alternateName: ["arcenray.", "Arcenray.com"],
        url: SITE_URL,
        logo: {
          "@type": "ImageObject",
          url: `${SITE_URL}/brand/icon-512.png`,
          width: 512,
          height: 512,
        },
        description: SITE_DESCRIPTION,
        email: "office@arcenray.com",
        sameAs: [
          "https://www.youtube.com/@arcenray",
          "https://www.youtube.com/channel/UCloEK_gq7nMATwPlfILCj-w",
          "https://github.com/notSoAman/arcenray",
        ],
      },
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        name: SITE_NAME,
        alternateName: ["arcenray.", "arcenray.com"],
        url: SITE_URL,
        description: SITE_DESCRIPTION,
        inLanguage: "en",
        publisher: { "@id": `${SITE_URL}/#organization` },
        potentialAction: {
          "@type": "SearchAction",
          target: {
            "@type": "EntryPoint",
            urlTemplate: `${SITE_URL}/search?q={search_term_string}`,
          },
          "query-input": "required name=search_term_string",
        },
      },
      {
        "@type": "WebPage",
        "@id": `${SITE_URL}/#webpage`,
        url: `${SITE_URL}/`,
        name: SITE_TITLE_DEFAULT,
        description: SITE_DESCRIPTION,
        isPartOf: { "@id": `${SITE_URL}/#website` },
        about: { "@id": `${SITE_URL}/#organization` },
      },
    ],
  };
}

/** Convert a positive duration in seconds into ISO-8601 duration (e.g. PT5M12S). */
export function isoDuration(
  seconds: number | null | undefined,
): string | undefined {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return undefined;
  const total = Math.round(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const parts = [
    hours ? `${hours}H` : "",
    minutes ? `${minutes}M` : "",
    secs || (!hours && !minutes) ? `${secs}S` : "",
  ].join("");
  return `PT${parts}`;
}

export function filmJsonLd(film: {
  id: string;
  title: string;
  description: string;
  posterUrl?: string | null;
  publishedAt?: string | null;
  durationSeconds?: number | null;
  genres?: string[] | null;
  creatorName?: string | null;
  creatorHandle?: string | null;
}) {
  const url = `${SITE_URL}/films/${film.id}`;
  const duration = isoDuration(film.durationSeconds);
  return {
    "@context": "https://schema.org",
    "@type": "Movie",
    name: film.title,
    description: film.description,
    url,
    ...(film.posterUrl
      ? { image: film.posterUrl, thumbnailUrl: film.posterUrl }
      : {}),
    ...(film.publishedAt ? { datePublished: film.publishedAt } : {}),
    ...(duration ? { duration } : {}),
    ...(film.genres && film.genres.length > 0 ? { genre: film.genres } : {}),
    ...(film.creatorName
      ? {
          director: {
            "@type": "Person",
            name: film.creatorName,
            ...(film.creatorHandle
              ? { url: `${SITE_URL}/u/${film.creatorHandle}` }
              : {}),
          },
        }
      : {}),
    publisher: {
      "@type": "Organization",
      name: SITE_NAME,
      url: SITE_URL,
    },
  };
}

export function profileJsonLd(profile: {
  handle: string;
  fullName: string;
  description: string;
  roles?: string[];
  imageUrl?: string | null;
}) {
  const url = `${SITE_URL}/u/${profile.handle}`;
  return {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    url,
    mainEntity: {
      "@type": "Person",
      name: profile.fullName,
      alternateName: `@${profile.handle}`,
      description: profile.description,
      url,
      ...(profile.roles && profile.roles.length > 0
        ? { jobTitle: profile.roles }
        : {}),
      ...(profile.imageUrl ? { image: profile.imageUrl } : {}),
    },
  };
}
