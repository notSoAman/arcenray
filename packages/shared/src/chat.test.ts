import assert from "node:assert/strict";
import test from "node:test";
import {
  chatChannelName,
  chatMessagePreview,
  formatAudioDuration,
  formatDateDivider,
  formatFileSize,
  groupReactions,
  isReadByPeer,
  mergeChatMessages,
  parseMessageSegments,
  roomChannelName,
  shouldGroupWithPrevious,
} from "./chat.ts";

test("mergeChatMessages deduplicates optimistic sends and preserves edits/deletes", () => {
  const optimistic = {
    id: "temp-1",
    sender_id: "u1",
    client_id: "c1",
    created_at: "2026-12-10T10:00:00.000Z",
    body: "Hello",
    edited_at: null as string | null,
  };
  const confirmed = {
    ...optimistic,
    id: "srv-1",
  };
  const edited = {
    ...confirmed,
    body: "Hello world",
    edited_at: "2026-12-10T10:01:00.000Z",
  };

  const afterConfirm = mergeChatMessages([optimistic], [confirmed]);
  assert.equal(afterConfirm.length, 1);
  assert.equal(afterConfirm[0]!.id, "srv-1");

  const afterEdit = mergeChatMessages(afterConfirm, [edited]);
  assert.equal(afterEdit.length, 1);
  assert.equal(afterEdit[0]!.body, "Hello world");
  assert.ok(afterEdit[0]!.edited_at);
});

test("groupReactions aggregates by message and flags viewer reactions", () => {
  const grouped = groupReactions(
    [
      { message_id: "m1", user_id: "u1", emoji: "❤️" },
      { message_id: "m1", user_id: "u2", emoji: "❤️" },
      { message_id: "m1", user_id: "u2", emoji: "🔥" },
    ],
    "u1",
  );
  const m1 = grouped.get("m1")!;
  assert.equal(m1.length, 2);
  assert.deepEqual(m1[0], {
    emoji: "❤️",
    count: 2,
    mine: true,
    userIds: ["u1", "u2"],
  });
  assert.deepEqual(m1[1], {
    emoji: "🔥",
    count: 1,
    mine: false,
    userIds: ["u2"],
  });
});

test("shouldGroupWithPrevious groups consecutive messages within 3 minutes", () => {
  const base = {
    sender_id: "u1",
    created_at: "2026-12-10T10:00:00.000Z",
  };
  assert.equal(
    shouldGroupWithPrevious(base, {
      sender_id: "u1",
      created_at: "2026-12-10T10:02:00.000Z",
    }),
    true,
  );
  assert.equal(
    shouldGroupWithPrevious(base, {
      sender_id: "u1",
      created_at: "2026-12-10T10:05:00.000Z",
    }),
    false,
  );
  assert.equal(
    shouldGroupWithPrevious(base, {
      sender_id: "u2",
      created_at: "2026-12-10T10:01:00.000Z",
    }),
    false,
  );
  assert.equal(
    shouldGroupWithPrevious(
      { ...base, deleted_at: "2026-12-10T10:00:30.000Z" },
      { sender_id: "u1", created_at: "2026-12-10T10:01:00.000Z" },
    ),
    false,
  );
});

test("formatters handle dates, audio durations, and file sizes", () => {
  const now = new Date("2026-12-10T12:00:00.000Z");
  assert.equal(formatDateDivider("2026-12-10T09:00:00.000Z", now), "Today");
  assert.equal(
    formatDateDivider("2026-12-09T09:00:00.000Z", now),
    "Yesterday",
  );
  assert.equal(formatAudioDuration(65), "1:05");
  assert.equal(formatAudioDuration(-3), "0:00");
  assert.equal(formatFileSize(512), "512 B");
  assert.equal(formatFileSize(2048), "2.0 KB");
  assert.equal(formatFileSize(3 * 1024 * 1024), "3.0 MB");
});

test("parseMessageSegments extracts safe links and strips trailing punctuation", () => {
  const segs = parseMessageSegments(
    "Check https://arcenray.com/films/123, and https://vimeo.com/12345!",
  );
  assert.deepEqual(segs, [
    { type: "text", value: "Check " },
    {
      type: "link",
      value: "https://arcenray.com/films/123",
      href: "https://arcenray.com/films/123",
    },
    { type: "text", value: ", and " },
    {
      type: "link",
      value: "https://vimeo.com/12345",
      href: "https://vimeo.com/12345",
    },
    { type: "text", value: "!" },
  ]);

  const unsafe = parseMessageSegments(
    "Ignore javascript:alert(1) and https://user:pass@evil.test/x",
  );
  assert.deepEqual(unsafe, [
    {
      type: "text",
      value: "Ignore javascript:alert(1) and https://user:pass@evil.test/x",
    },
  ]);
});

test("read receipts, previews, and channel names behave consistently", () => {
  assert.equal(
    isReadByPeer(
      { sender_id: "u1", created_at: "2026-12-10T10:00:00Z" },
      "2026-12-10T10:01:00Z",
      "u1",
    ),
    true,
  );
  assert.equal(
    isReadByPeer(
      { sender_id: "u1", created_at: "2026-12-10T10:02:00Z", status: "sending" },
      "2026-12-10T10:05:00Z",
      "u1",
    ),
    false,
  );
  assert.equal(
    chatMessagePreview(
      {
        body: "Message deleted",
        sender_id: "u1",
        deleted_at: "2026-12-10T10:02:00Z",
      },
      "u1",
    ),
    "You: Message deleted",
  );
  assert.equal(
    chatMessagePreview(
      {
        body: "Shared a film",
        sender_id: "u2",
        film_id: "f1",
      },
      "u1",
    ),
    "🎬 Shared a film",
  );
  assert.equal(chatChannelName("conv-1"), "chat:conv-1");
  assert.equal(roomChannelName("room-1"), "room:room-1");
});
