import assert from "node:assert/strict";
import test from "node:test";
import {
  STORY_EXPORT_HEIGHT,
  STORY_EXPORT_WIDTH,
  STORY_THEMES,
  buildStoryCardModel,
  titleFontSize,
} from "../src/film-story-card.ts";

test("story card exports standard 9:16 dimensions and all 3 themes", () => {
  assert.equal(STORY_EXPORT_WIDTH, 1080);
  assert.equal(STORY_EXPORT_HEIGHT, 1920);
  assert.deepEqual(STORY_THEMES, ["screening", "poster", "archive"]);
});

test("buildStoryCardModel formats full film metadata and canonical arcenray.com URL", () => {
  const model = buildStoryCardModel({
    id: "332ec08d-01e7-4ac9-a537-2a8a4cf1eb1d",
    title: "Falling Pieces",
    genres: ["Experimental", "Drama"],
    durationSeconds: 360,
    language: "Hindi",
    locationCity: "New Delhi",
    publishedAt: "2026-10-15T10:00:00Z",
    posterKey: "posters/falling-pieces.jpg",
    creatorName: "Nakul Vashishtha",
    creatorHandle: "nakul",
    creatorPicKey: "avatars/nakul.jpg",
  });

  assert.equal(model.kicker, "SHORT FILM · EXPERIMENTAL");
  assert.equal(model.title, "Falling Pieces");
  assert.equal(model.titleSize, 30);
  assert.ok(model.titleLineHeight >= model.titleSize);
  assert.deepEqual(model.specs, ["6 min", "Hindi", "New Delhi", "Oct 2026"]);
  assert.equal(model.metaLine, "6 min · Hindi · New Delhi · Oct 2026");
  assert.equal(model.creatorName, "Nakul Vashishtha");
  assert.equal(model.creatorHandle, "@nakul");
  assert.equal(
    model.filmUrl,
    "https://arcenray.com/films/332ec08d-01e7-4ac9-a537-2a8a4cf1eb1d",
  );
  assert.equal(
    model.shareMessage,
    "Falling Pieces by Nakul Vashishtha — Watch on Arcenray\nhttps://arcenray.com/films/332ec08d-01e7-4ac9-a537-2a8a4cf1eb1d",
  );
});

test("buildStoryCardModel handles missing optional fields gracefully", () => {
  const model = buildStoryCardModel({
    id: "00000000-0000-4000-8000-000000000001",
    title: "   ",
    genres: [],
    durationSeconds: null,
    language: null,
    locationCity: null,
    publishedAt: null,
    posterKey: null,
    creatorName: null,
    creatorHandle: null,
    creatorPicKey: null,
  });

  assert.equal(model.kicker, "SHORT FILM");
  assert.equal(model.title, "Untitled Film");
  assert.deepEqual(model.specs, []);
  assert.equal(model.metaLine, "");
  assert.equal(model.creatorName, null);
  assert.equal(model.creatorHandle, null);
  assert.equal(
    model.shareMessage,
    "Untitled Film — Watch on Arcenray\nhttps://arcenray.com/films/00000000-0000-4000-8000-000000000001",
  );
});

test("titleFontSize scales down for longer titles without clipping lineHeight", () => {
  const short = titleFontSize("Falling Pieces");
  const medium = titleFontSize("The Last Train From Mumbai");
  const long = titleFontSize(
    "A Very Long Experimental Short Film Title About Cinema",
  );

  assert.equal(short.fontSize, 30);
  assert.equal(medium.fontSize, 25);
  assert.equal(long.fontSize, 21);

  for (const s of [short, medium, long]) {
    assert.ok(s.lineHeight >= s.fontSize);
  }
});
