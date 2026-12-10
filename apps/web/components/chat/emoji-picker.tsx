"use client";

import { ExpressivePicker } from "./expressive-picker";

export function EmojiPicker({
  onSelect,
  onClose,
}: {
  onSelect: (emoji: string) => void;
  onClose: () => void;
}) {
  return (
    <ExpressivePicker
      mode="reaction"
      onSelectEmoji={onSelect}
      onClose={onClose}
    />
  );
}
