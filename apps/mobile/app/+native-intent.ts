/** Keep OAuth returns out of the unmatched-route page and map web film App Links. */
export function redirectSystemPath({
  path,
}: {
  path: string;
  initial: boolean;
}) {
  try {
    const url = new URL(path);
    if (
      url.protocol === "clerk:" &&
      [
        "com.arcenray.mobile.hosted-callback",
        "com.arcenray.mobile.dev.hosted-callback",
      ].includes(url.hostname)
    ) {
      return "/sign-in";
    }
    if (
      url.protocol === "https:" &&
      (url.hostname === "arcenray.com" || url.hostname === "www.arcenray.com")
    ) {
      const match = url.pathname.match(/^\/films\/([^/]+)\/?$/);
      if (match?.[1]) {
        return `/film/${encodeURIComponent(decodeURIComponent(match[1]))}${url.search}`;
      }
    }
  } catch {
    /* Expo Router also sends relative internal paths. */
  }
  return path;
}
