import assert from "node:assert/strict";
import test from "node:test";
import {
  filmJsonLd,
  homeJsonLd,
  isoDuration,
  profileJsonLd,
  serializeJsonLd,
  SITE_NAME,
  SITE_URL,
} from "./seo.ts";

test("serializeJsonLd escapes closing script tags to prevent XSS", () => {
  const raw = serializeJsonLd({ title: "</script><script>alert(1)</script>" });
  assert.equal(raw.includes("</script>"), false);
  assert.equal(raw.includes("\\u003c/script>"), true);
});

test("homeJsonLd includes Organization, WebSite with SearchAction, and WebPage", () => {
  const graph = homeJsonLd()["@graph"];
  const org = graph.find((item) => item["@type"] === "Organization");
  const site = graph.find((item) => item["@type"] === "WebSite");
  const page = graph.find((item) => item["@type"] === "WebPage");

  assert.ok(org);
  assert.equal(org.name, SITE_NAME);
  assert.equal(org.url, SITE_URL);

  assert.ok(site);
  assert.equal(site.name, SITE_NAME);
  assert.equal(
    site.potentialAction?.target.urlTemplate,
    `${SITE_URL}/search?q={search_term_string}`,
  );

  assert.ok(page);
  assert.equal(page.url, `${SITE_URL}/`);
});

test("isoDuration formats positive seconds and ignores invalid values", () => {
  assert.equal(isoDuration(null), undefined);
  assert.equal(isoDuration(0), undefined);
  assert.equal(isoDuration(-5), undefined);
  assert.equal(isoDuration(45), "PT45S");
  assert.equal(isoDuration(312), "PT5M12S");
  assert.equal(isoDuration(3661), "PT1H1M1S");
});

test("filmJsonLd and profileJsonLd build valid schema.org payloads", () => {
  const film = filmJsonLd({
    id: "abc-123",
    title: "Night Train",
    description: "A short film.",
    durationSeconds: 185,
    genres: ["Drama"],
    creatorName: "Aman",
    creatorHandle: "aman",
  });
  assert.equal(film["@type"], "Movie");
  assert.equal(film.url, `${SITE_URL}/films/abc-123`);
  assert.equal(film.duration, "PT3M5S");

  const profile = profileJsonLd({
    handle: "aman",
    fullName: "Aman",
    description: "Director",
    roles: ["Director"],
  });
  assert.equal(profile["@type"], "ProfilePage");
  assert.equal(profile.mainEntity.alternateName, "@aman");
  assert.equal(profile.mainEntity.url, `${SITE_URL}/u/aman`);
});
