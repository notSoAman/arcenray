export type EmojiCategoryId =
  | "recent"
  | "smileys"
  | "animals"
  | "food"
  | "activity"
  | "travel"
  | "objects"
  | "symbols"
  | "flags";

export type EmojiEntry = {
  e: string;
  n: string;
  k: string;
  t?: true;
};

export type EmojiCategory = {
  id: Exclude<EmojiCategoryId, "recent">;
  label: string;
  entries: readonly EmojiEntry[];
};

export const EMOJI_SKIN_TONES = [
  { id: "default", label: "Default", modifier: "", swatch: "#F7C948" },
  { id: "light", label: "Light", modifier: "\u{1F3FB}", swatch: "#FADCB8" },
  { id: "medium-light", label: "Medium-Light", modifier: "\u{1F3FC}", swatch: "#E0B992" },
  { id: "medium", label: "Medium", modifier: "\u{1F3FD}", swatch: "#C28D61" },
  { id: "medium-dark", label: "Medium-Dark", modifier: "\u{1F3FE}", swatch: "#9A643F" },
  { id: "dark", label: "Dark", modifier: "\u{1F3FF}", swatch: "#5C3D28" },
] as const;

export const DEFAULT_RECENT_EMOJIS: readonly string[] = [
  "🥹",
  "🙏",
  "🎬",
  "🔥",
  "❤️",
  "😂",
  "😭",
  "👏",
  "🤯",
  "🫡",
  "✨",
  "💔",
];

export function applySkinTone(emoji: string, modifier: string): string {
  if (!modifier) return emoji;
  const zwjIndex = emoji.indexOf("\u200D");
  if (zwjIndex > 0) {
    const base = emoji.slice(0, zwjIndex).replace(/\uFE0F$/, "");
    return `${base}${modifier}${emoji.slice(zwjIndex)}`;
  }
  return `${emoji.replace(/\uFE0F$/, "")}${modifier}`;
}

export function recordRecentEmoji(
  current: readonly string[],
  emoji: string,
  max = 24,
): string[] {
  const cleaned = emoji.trim();
  if (!cleaned) return [...current];
  return [cleaned, ...current.filter((item) => item !== cleaned)].slice(0, max);
}

const SMILEYS: readonly EmojiEntry[] = [
  { e: "😀", n: "grinning face", k: "happy smile joy" },
  { e: "😃", n: "grinning face big eyes", k: "happy smile" },
  { e: "😄", n: "grinning face smiling eyes", k: "happy laugh" },
  { e: "😁", n: "beaming face", k: "grin smile teeth" },
  { e: "😆", n: "grinning squinting", k: "laugh xd haha" },
  { e: "😅", n: "grinning sweat", k: "nervous relief lol" },
  { e: "🤣", n: "rofl", k: "laughing rolling floor" },
  { e: "😂", n: "joy tears", k: "laugh cry lol haha" },
  { e: "🙂", n: "slightly smiling", k: "smile ok" },
  { e: "🙃", n: "upside down", k: "silly sarcasm" },
  { e: "🫠", n: "melting face", k: "melt hot awkward" },
  { e: "😉", n: "winking face", k: "wink flirt" },
  { e: "😊", n: "smiling blushing", k: "blush warm" },
  { e: "😇", n: "halo", k: "angel innocent" },
  { e: "🥰", n: "smiling hearts", k: "love adore" },
  { e: "😍", n: "heart eyes", k: "love crush" },
  { e: "🤩", n: "star struck", k: "wow amazed cinema star" },
  { e: "😘", n: "kissing heart", k: "kiss love" },
  { e: "😗", n: "kissing", k: "kiss" },
  { e: "☺️", n: "smiling face", k: "warm blush" },
  { e: "😚", n: "kissing closed eyes", k: "kiss" },
  { e: "😙", n: "kissing smiling eyes", k: "kiss" },
  { e: "🥲", n: "smiling tear", k: "proud bittersweet" },
  { e: "😋", n: "savoring food", k: "yum delicious" },
  { e: "😛", n: "tongue out", k: "playful" },
  { e: "😜", n: "winking tongue", k: "crazy playful" },
  { e: "🤪", n: "zany face", k: "wild silly" },
  { e: "😝", n: "squinting tongue", k: "silly" },
  { e: "🤑", n: "money mouth", k: "rich budget" },
  { e: "🤗", n: "hugging face", k: "hug warm" },
  { e: "🤭", n: "hand over mouth", k: "oops giggle" },
  { e: "🫢", n: "open eyes hand over mouth", k: "gasp shock" },
  { e: "🫣", n: "peeking eye", k: "peek shy suspense" },
  { e: "🤫", n: "shushing", k: "quiet silence set" },
  { e: "🤔", n: "thinking", k: "hmm wonder idea" },
  { e: "🫡", n: "saluting", k: "respect yes sir" },
  { e: "🤐", n: "zipper mouth", k: "secret quiet" },
  { e: "🤨", n: "raised eyebrow", k: "skeptic sus" },
  { e: "😐", n: "neutral face", k: "meh blank" },
  { e: "😑", n: "expressionless", k: "done deadpan" },
  { e: "😶", n: "no mouth", k: "speechless" },
  { e: "🫥", n: "dotted line face", k: "invisible" },
  { e: "😏", n: "smirking", k: "smug sly" },
  { e: "😒", n: "unamused", k: "annoyed side eye" },
  { e: "🙄", n: "rolling eyes", k: "eyeroll whatever" },
  { e: "😬", n: "grimacing", k: "awkward yikes" },
  { e: "🤥", n: "lying face", k: "pinocchio cap" },
  { e: "😌", n: "relieved", k: "calm peace" },
  { e: "😔", n: "pensive", k: "sad down" },
  { e: "😪", n: "sleepy", k: "tired" },
  { e: "🤤", n: "drooling", k: "want" },
  { e: "😴", n: "sleeping", k: "zzz tired night" },
  { e: "😷", n: "mask", k: "sick" },
  { e: "🤒", n: "thermometer", k: "fever sick" },
  { e: "🤕", n: "head bandage", k: "hurt" },
  { e: "🤢", n: "nauseated", k: "sick gross" },
  { e: "🤮", n: "vomiting", k: "gross" },
  { e: "🤧", n: "sneezing", k: "achoo" },
  { e: "🥵", n: "hot face", k: "heat fire sweat" },
  { e: "🥶", n: "cold face", k: "freeze chill" },
  { e: "🥴", n: "woozy", k: "dizzy drunk" },
  { e: "😵", n: "knocked out", k: "dizzy" },
  { e: "🤯", n: "exploding head", k: "mind blown wow" },
  { e: "🤠", n: "cowboy", k: "western hat" },
  { e: "🥳", n: "partying", k: "celebrate wrap party" },
  { e: "🥸", n: "disguised", k: "incognito" },
  { e: "😎", n: "sunglasses", k: "cool chill director" },
  { e: "🤓", n: "nerd", k: "geek specs" },
  { e: "🧐", n: "monocle", k: "inspect critique" },
  { e: "😕", n: "confused", k: "unsure" },
  { e: "🫤", n: "diagonal mouth", k: "meh unsure" },
  { e: "😟", n: "worried", k: "anxious" },
  { e: "🙁", n: "slightly frowning", k: "sad" },
  { e: "😮", n: "open mouth", k: "wow surprised" },
  { e: "😯", n: "hushed", k: "surprised" },
  { e: "😲", n: "astonished", k: "shocked" },
  { e: "😳", n: "flushed", k: "embarrassed shy" },
  { e: "🥺", n: "pleading", k: "puppy eyes please" },
  { e: "🥹", n: "holding back tears", k: "moved emotional proud" },
  { e: "😦", n: "frowning open mouth", k: "uh oh" },
  { e: "😧", n: "anguished", k: "pain" },
  { e: "😨", n: "fearful", k: "scared" },
  { e: "😰", n: "anxious sweat", k: "nervous deadline" },
  { e: "😥", n: "sad relieved", k: "phew" },
  { e: "😢", n: "crying", k: "sad tear" },
  { e: "😭", n: "loudly crying", k: "sob cry dramatic" },
  { e: "😱", n: "screaming", k: "horror shock" },
  { e: "😖", n: "confounded", k: "frustrated" },
  { e: "😣", n: "persevering", k: "struggle" },
  { e: "😞", n: "disappointed", k: "letdown" },
  { e: "😓", n: "downcast sweat", k: "exhausted" },
  { e: "😩", n: "weary", k: "tired drama" },
  { e: "😫", n: "tired", k: "exhausted" },
  { e: "🥱", n: "yawning", k: "sleepy late" },
  { e: "😤", n: "steam from nose", k: "triumph mad" },
  { e: "😡", n: "pouting red", k: "angry mad" },
  { e: "😠", n: "angry", k: "mad" },
  { e: "🤬", n: "cursing", k: "swear mad" },
  { e: "😈", n: "smiling devil", k: "mischief" },
  { e: "💀", n: "skull", k: "dead lol" },
  { e: "☠️", n: "skull crossbones", k: "danger" },
  { e: "🤡", n: "clown", k: "silly" },
  { e: "👻", n: "ghost", k: "boo spooky" },
  { e: "👽", n: "alien", k: "scifi ufo" },
  { e: "🤖", n: "robot", k: "ai tech" },
  { e: "💩", n: "pile of poo", k: "poop joke" },
  { e: "👋", n: "waving hand", k: "hello hi bye", t: true },
  { e: "🤚", n: "raised back of hand", k: "stop hand", t: true },
  { e: "🖐️", n: "hand fingers splayed", k: "five stop", t: true },
  { e: "✋", n: "raised hand", k: "stop high five", t: true },
  { e: "🖖", n: "vulcan salute", k: "spock scifi", t: true },
  { e: "👌", n: "ok hand", k: "perfect nice", t: true },
  { e: "🤌", n: "pinched fingers", k: "chefs kiss italian", t: true },
  { e: "🤏", n: "pinching hand", k: "tiny little", t: true },
  { e: "✌️", n: "victory hand", k: "peace two", t: true },
  { e: "🤞", n: "crossed fingers", k: "luck hope", t: true },
  { e: "🫰", n: "hand index thumb crossed", k: "snap money heart", t: true },
  { e: "🤟", n: "love you gesture", k: "rock love", t: true },
  { e: "🤘", n: "sign of the horns", k: "rock concert", t: true },
  { e: "🤙", n: "call me hand", k: "shaka chill", t: true },
  { e: "👈", n: "backhand pointing left", k: "left", t: true },
  { e: "👉", n: "backhand pointing right", k: "right", t: true },
  { e: "👆", n: "backhand pointing up", k: "up", t: true },
  { e: "👇", n: "backhand pointing down", k: "down", t: true },
  { e: "☝️", n: "index pointing up", k: "one idea", t: true },
  { e: "👍", n: "thumbs up", k: "like yes good approve", t: true },
  { e: "👎", n: "thumbs down", k: "no bad", t: true },
  { e: "✊", n: "raised fist", k: "power solidarity", t: true },
  { e: "👊", n: "oncoming fist", k: "bump bro", t: true },
  { e: "🤛", n: "left-facing fist", k: "bump", t: true },
  { e: "🤜", n: "right-facing fist", k: "bump", t: true },
  { e: "👏", n: "clapping hands", k: "applause bravo", t: true },
  { e: "🙌", n: "raising hands", k: "celebrate hooray", t: true },
  { e: "🫶", n: "heart hands", k: "love support", t: true },
  { e: "👐", n: "open hands", k: "open", t: true },
  { e: "🤲", n: "palms up together", k: "please", t: true },
  { e: "🤝", n: "handshake", k: "deal collab agree" },
  { e: "🙏", n: "folded hands", k: "please thanks namaste pray", t: true },
  { e: "✍️", n: "writing hand", k: "script write", t: true },
  { e: "💅", n: "nail polish", k: "slay vibe", t: true },
  { e: "💪", n: "flexed biceps", k: "strong crew hustle", t: true },
  { e: "🫂", n: "people hugging", k: "hug support" },
  { e: "👀", n: "eyes", k: "look watch see" },
  { e: "🧠", n: "brain", k: "smart idea" },
];

const ANIMALS: readonly EmojiEntry[] = [
  { e: "🐶", n: "dog", k: "puppy pet" },
  { e: "🐱", n: "cat", k: "kitty pet" },
  { e: "🐭", n: "mouse", k: "rodent" },
  { e: "🐹", n: "hamster", k: "cute" },
  { e: "🐰", n: "rabbit", k: "bunny" },
  { e: "🦊", n: "fox", k: "clever" },
  { e: "🐻", n: "bear", k: "animal" },
  { e: "🐼", n: "panda", k: "cute" },
  { e: "🐻‍❄️", n: "polar bear", k: "ice" },
  { e: "🐨", n: "koala", k: "australia" },
  { e: "🐯", n: "tiger", k: "cat wild" },
  { e: "🦁", n: "lion", k: "king wild" },
  { e: "🐮", n: "cow", k: "moo" },
  { e: "🐷", n: "pig", k: "oink" },
  { e: "🐸", n: "frog", k: "meme ribbit" },
  { e: "🐵", n: "monkey", k: "ape" },
  { e: "🙈", n: "see no evil", k: "shy monkey" },
  { e: "🙉", n: "hear no evil", k: "monkey" },
  { e: "🙊", n: "speak no evil", k: "oops monkey" },
  { e: "🐔", n: "chicken", k: "bird" },
  { e: "🐧", n: "penguin", k: "cold" },
  { e: "🐦", n: "bird", k: "tweet" },
  { e: "🦅", n: "eagle", k: "fly" },
  { e: "🦉", n: "owl", k: "night wisdom" },
  { e: "🐺", n: "wolf", k: "pack" },
  { e: "🐴", n: "horse", k: "ride" },
  { e: "🦄", n: "unicorn", k: "magic rare" },
  { e: "🐝", n: "honeybee", k: "bee buzz" },
  { e: "🦋", n: "butterfly", k: "nature aesthetic" },
  { e: "🐌", n: "snail", k: "slow" },
  { e: "🐙", n: "octopus", k: "ocean" },
  { e: "🦈", n: "shark", k: "jaws ocean" },
  { e: "🐬", n: "dolphin", k: "sea" },
  { e: "🐳", n: "whale", k: "ocean" },
  { e: "🐊", n: "crocodile", k: "reptile" },
  { e: "🦖", n: "t-rex", k: "dinosaur jurassic" },
  { e: "🐉", n: "dragon", k: "fantasy" },
  { e: "🌸", n: "cherry blossom", k: "flower spring" },
  { e: "🌹", n: "rose", k: "flower love" },
  { e: "🌻", n: "sunflower", k: "sun bloom" },
  { e: "🌿", n: "herb", k: "leaf green" },
  { e: "🍀", n: "four leaf clover", k: "luck" },
  { e: "🌵", n: "cactus", k: "desert" },
  { e: "🌴", n: "palm tree", k: "beach" },
  { e: "🔥", n: "fire", k: "lit hot flame" },
  { e: "💧", n: "droplet", k: "water" },
  { e: "🌊", n: "wave", k: "ocean surf" },
  { e: "🌈", n: "rainbow", k: "pride prism arcenray" },
  { e: "☀️", n: "sun", k: "sunny golden hour" },
  { e: "🌙", n: "crescent moon", k: "night shoot" },
  { e: "⭐", n: "star", k: "favorite rate" },
  { e: "🌟", n: "glowing star", k: "shine highlight" },
  { e: "⚡", n: "high voltage", k: "lightning fast energy" },
  { e: "❄️", n: "snowflake", k: "cold winter" },
];

const FOOD: readonly EmojiEntry[] = [
  { e: "🍏", n: "green apple", k: "fruit" },
  { e: "🍎", n: "red apple", k: "fruit" },
  { e: "🍊", n: "tangerine", k: "orange" },
  { e: "🍋", n: "lemon", k: "sour" },
  { e: "🍌", n: "banana", k: "fruit" },
  { e: "🍉", n: "watermelon", k: "summer" },
  { e: "🍇", n: "grapes", k: "fruit" },
  { e: "🍓", n: "strawberry", k: "berry" },
  { e: "🍑", n: "peach", k: "fruit" },
  { e: "🥭", n: "mango", k: "tropical" },
  { e: "🍍", n: "pineapple", k: "tropical" },
  { e: "🥑", n: "avocado", k: "toast" },
  { e: "🌶️", n: "hot pepper", k: "spicy" },
  { e: "🥐", n: "croissant", k: "bakery" },
  { e: "🍞", n: "bread", k: "toast" },
  { e: "🧀", n: "cheese", k: "dairy" },
  { e: "🍔", n: "hamburger", k: "burger fast food" },
  { e: "🍟", n: "french fries", k: "fries" },
  { e: "🍕", n: "pizza", k: "slice party" },
  { e: "🌮", n: "taco", k: "food" },
  { e: "🌯", n: "burrito", k: "wrap" },
  { e: "🍜", n: "steaming bowl", k: "ramen noodles" },
  { e: "🍝", n: "spaghetti", k: "pasta" },
  { e: "🍣", n: "sushi", k: "japanese" },
  { e: "🍱", n: "bento box", k: "lunch" },
  { e: "🍛", n: "curry rice", k: "indian food" },
  { e: "🥟", n: "dumpling", k: "momo" },
  { e: "🍿", n: "popcorn", k: "movie cinema film" },
  { e: "🍩", n: "doughnut", k: "sweet" },
  { e: "🍪", n: "cookie", k: "snack" },
  { e: "🎂", n: "birthday cake", k: "party celebrate" },
  { e: "🍰", n: "shortcake", k: "dessert" },
  { e: "🍫", n: "chocolate", k: "sweet" },
  { e: "🍦", n: "ice cream", k: "cold sweet" },
  { e: "☕", n: "hot beverage", k: "coffee chai tea set" },
  { e: "🍵", n: "teacup", k: "tea matcha" },
  { e: "🧋", n: "bubble tea", k: "boba" },
  { e: "🍺", n: "beer mug", k: "drink wrap" },
  { e: "🍻", n: "clinking beer mugs", k: "cheers" },
  { e: "🥂", n: "clinking glasses", k: "champagne toast premiere" },
  { e: "🍷", n: "wine glass", k: "dinner" },
  { e: "🥃", n: "tumbler glass", k: "whiskey" },
  { e: "🍸", n: "cocktail glass", k: "party" },
];

const ACTIVITY: readonly EmojiEntry[] = [
  { e: "🎬", n: "clapper board", k: "cinema film action movie slate" },
  { e: "🎥", n: "movie camera", k: "film shoot cinema" },
  { e: "📽️", n: "film projector", k: "screening cinema" },
  { e: "🎞️", n: "film frames", k: "reel celluloid edit" },
  { e: "🎭", n: "performing arts", k: "theater drama acting" },
  { e: "🎟️", n: "admission tickets", k: "festival premiere" },
  { e: "🎫", n: "ticket", k: "show pass" },
  { e: "🎧", n: "headphone", k: "audio mix sound score" },
  { e: "🎙️", n: "studio microphone", k: "voiceover podcast sound" },
  { e: "🎤", n: "microphone", k: "sing stage" },
  { e: "🎛️", n: "control knobs", k: "mix sound foley" },
  { e: "🎚️", n: "level slider", k: "audio master" },
  { e: "🎼", n: "musical score", k: "compose music" },
  { e: "🎹", n: "musical keyboard", k: "piano synth score" },
  { e: "🎸", n: "guitar", k: "rock band music" },
  { e: "🥁", n: "drum", k: "beat rhythm" },
  { e: "🎺", n: "trumpet", k: "jazz brass" },
  { e: "🎻", n: "violin", k: "strings score" },
  { e: "🎨", n: "artist palette", k: "color grade art design" },
  { e: "🖌️", n: "paintbrush", k: "art" },
  { e: "🎮", n: "video game", k: "gaming controller" },
  { e: "🎲", n: "game die", k: "dice luck" },
  { e: "🧩", n: "puzzle piece", k: "story plot" },
  { e: "🏆", n: "trophy", k: "award winner festival" },
  { e: "🥇", n: "gold medal", k: "first win" },
  { e: "🎖️", n: "military medal", k: "honor" },
  { e: "🎉", n: "party popper", k: "celebrate wrap launch" },
  { e: "🎊", n: "confetti ball", k: "celebrate" },
  { e: "✨", n: "sparkles", k: "magic shine aesthetic" },
  { e: "🪩", n: "mirror ball", k: "disco party" },
  { e: "⚽", n: "soccer ball", k: "football sport" },
  { e: "🏀", n: "basketball", k: "sport" },
  { e: "🏏", n: "cricket game", k: "sport" },
  { e: "🎾", n: "tennis", k: "sport" },
  { e: "🏋️", n: "person lifting weights", k: "gym" },
  { e: "🚴", n: "person biking", k: "cycle" },
];

const TRAVEL: readonly EmojiEntry[] = [
  { e: "🚗", n: "automobile", k: "car drive" },
  { e: "🚕", n: "taxi", k: "cab" },
  { e: "🚌", n: "bus", k: "transit" },
  { e: "🚐", n: "minibus", k: "crew van grip" },
  { e: "🚂", n: "locomotive", k: "train" },
  { e: "🚄", n: "high-speed train", k: "metro" },
  { e: "✈️", n: "airplane", k: "flight travel festival" },
  { e: "🚀", n: "rocket", k: "launch ship fast" },
  { e: "🛸", n: "flying saucer", k: "ufo scifi" },
  { e: "🚁", n: "helicopter", k: "aerial drone shot" },
  { e: "⛵", n: "sailboat", k: "sea" },
  { e: "🚢", n: "ship", k: "cruise" },
  { e: "🚲", n: "bicycle", k: "bike" },
  { e: "🛵", n: "motor scooter", k: "vespa" },
  { e: "🌍", n: "globe europe-africa", k: "world earth" },
  { e: "🌎", n: "globe americas", k: "world" },
  { e: "🌏", n: "globe asia-australia", k: "world india" },
  { e: "🗺️", n: "world map", k: "location scout" },
  { e: "🧭", n: "compass", k: "direction" },
  { e: "🏔️", n: "snow-capped mountain", k: "location outdoor" },
  { e: "🌋", n: "volcano", k: "drama" },
  { e: "🏖️", n: "beach", k: "coast" },
  { e: "🏜️", n: "desert", k: "dunes" },
  { e: "🏙️", n: "cityscape", k: "urban skyline" },
  { e: "🌆", n: "cityscape at dusk", k: "golden hour sunset" },
  { e: "🌃", n: "night with stars", k: "night shoot" },
  { e: "🌉", n: "bridge at night", k: "city" },
  { e: "🏠", n: "house", k: "home" },
  { e: "🏛️", n: "classical building", k: "museum" },
  { e: "🏟️", n: "stadium", k: "venue" },
  { e: "🎪", n: "circus tent", k: "festival" },
];

const OBJECTS: readonly EmojiEntry[] = [
  { e: "📷", n: "camera", k: "photo lens shoot" },
  { e: "📸", n: "camera with flash", k: "bts photo" },
  { e: "📹", n: "video camera", k: "camcorder shoot" },
  { e: "📼", n: "videocassette", k: "vhs retro" },
  { e: "📺", n: "television", k: "screen broadcast" },
  { e: "💻", n: "laptop", k: "edit macbook computer" },
  { e: "🖥️", n: "desktop computer", k: "workstation color" },
  { e: "⌨️", n: "keyboard", k: "type" },
  { e: "📱", n: "mobile phone", k: "iphone android" },
  { e: "☎️", n: "telephone", k: "call" },
  { e: "🔋", n: "battery", k: "power charge" },
  { e: "🔌", n: "electric plug", k: "power" },
  { e: "💡", n: "light bulb", k: "idea gaffer lighting" },
  { e: "🔦", n: "flashlight", k: "torch" },
  { e: "🕯️", n: "candle", k: "mood light" },
  { e: "📻", n: "radio", k: "audio" },
  { e: "⏱️", n: "stopwatch", k: "timecode timer" },
  { e: "⏰", n: "alarm clock", k: "call sheet time" },
  { e: "📅", n: "calendar", k: "schedule shoot date" },
  { e: "📝", n: "memo", k: "script notes draft" },
  { e: "📄", n: "page facing up", k: "script pdf" },
  { e: "📚", n: "books", k: "story research" },
  { e: "📖", n: "open book", k: "read script" },
  { e: "📌", n: "pushpin", k: "pin" },
  { e: "📎", n: "paperclip", k: "attach" },
  { e: "✂️", n: "scissors", k: "cut edit" },
  { e: "🔒", n: "locked", k: "picture lock private" },
  { e: "🔓", n: "unlocked", k: "open" },
  { e: "🔑", n: "key", k: "access" },
  { e: "🛠️", n: "hammer and wrench", k: "rigging build" },
  { e: "🧲", n: "magnet", k: "hook" },
  { e: "🔭", n: "telescope", k: "vision" },
  { e: "🔬", n: "microscope", k: "detail" },
  { e: "💎", n: "gem stone", k: "diamond rare" },
  { e: "🎁", n: "wrapped gift", k: "present" },
  { e: "📦", n: "package", k: "deliver export" },
  { e: "📢", n: "loudspeaker", k: "announce megaphone" },
  { e: "📣", n: "megaphone", k: "director announce" },
];

const SYMBOLS: readonly EmojiEntry[] = [
  { e: "❤️", n: "red heart", k: "love heart" },
  { e: "🩷", n: "pink heart", k: "love pink" },
  { e: "🧡", n: "orange heart", k: "love" },
  { e: "💛", n: "yellow heart", k: "love" },
  { e: "💚", n: "green heart", k: "love" },
  { e: "💙", n: "blue heart", k: "love" },
  { e: "🩵", n: "light blue heart", k: "love" },
  { e: "💜", n: "purple heart", k: "love plum" },
  { e: "🖤", n: "black heart", k: "dark" },
  { e: "🤍", n: "white heart", k: "pure" },
  { e: "💔", n: "broken heart", k: "sad heartbreak" },
  { e: "❤️‍🔥", n: "heart on fire", k: "passion fire" },
  { e: "💖", n: "sparkling heart", k: "love" },
  { e: "💘", n: "heart with arrow", k: "love" },
  { e: "💯", n: "hundred points", k: "100 perfect agree" },
  { e: "💥", n: "collision", k: "boom impact" },
  { e: "💫", n: "dizzy", k: "star sparkle" },
  { e: "💦", n: "sweat droplets", k: "work" },
  { e: "💨", n: "dashing away", k: "fast" },
  { e: "💬", n: "speech balloon", k: "chat talk" },
  { e: "💭", n: "thought balloon", k: "think" },
  { e: "💤", n: "zzz", k: "sleep" },
  { e: "✅", n: "check mark button", k: "done yes ok" },
  { e: "❌", n: "cross mark", k: "no cancel" },
  { e: "⚠️", n: "warning", k: "alert" },
  { e: "🚫", n: "prohibited", k: "no stop" },
  { e: "♻️", n: "recycling symbol", k: "loop" },
  { e: "♾️", n: "infinity", k: "forever loop" },
  { e: "➕", n: "plus", k: "add" },
  { e: "🎵", n: "musical note", k: "music sound" },
  { e: "🎶", n: "musical notes", k: "music song" },
  { e: "🔴", n: "red circle", k: "record live rec" },
  { e: "🟢", n: "green circle", k: "online go" },
  { e: "🔵", n: "blue circle", k: "blue" },
  { e: "⚫", n: "black circle", k: "void" },
  { e: "⚪", n: "white circle", k: "bone" },
];

const FLAGS: readonly EmojiEntry[] = [
  { e: "🇮🇳", n: "India", k: "in india bharat" },
  { e: "🇺🇸", n: "United States", k: "us usa america" },
  { e: "🇬🇧", n: "United Kingdom", k: "uk britain england" },
  { e: "🇨🇦", n: "Canada", k: "ca canada" },
  { e: "🇫🇷", n: "France", k: "fr france cannes" },
  { e: "🇩🇪", n: "Germany", k: "de germany berlin" },
  { e: "🇮🇹", n: "Italy", k: "it italy venice" },
  { e: "🇪🇸", n: "Spain", k: "es spain" },
  { e: "🇯🇵", n: "Japan", k: "jp japan tokyo" },
  { e: "🇰🇷", n: "South Korea", k: "kr korea seoul" },
  { e: "🇦🇺", n: "Australia", k: "au australia" },
  { e: "🇧🇷", n: "Brazil", k: "br brazil" },
  { e: "🇲🇽", n: "Mexico", k: "mx mexico" },
  { e: "🇳🇱", n: "Netherlands", k: "nl holland" },
  { e: "🇸🇪", n: "Sweden", k: "se sweden" },
  { e: "🇳🇴", n: "Norway", k: "no norway" },
  { e: "🇵🇹", n: "Portugal", k: "pt portugal" },
  { e: "🇮🇪", n: "Ireland", k: "ie ireland" },
  { e: "🇳🇿", n: "New Zealand", k: "nz new zealand" },
  { e: "🇸🇬", n: "Singapore", k: "sg singapore" },
  { e: "🇦🇪", n: "United Arab Emirates", k: "ae uae dubai" },
  { e: "🇿🇦", n: "South Africa", k: "za south africa" },
  { e: "🇦🇷", n: "Argentina", k: "ar argentina" },
  { e: "🇵🇱", n: "Poland", k: "pl poland" },
  { e: "🇺🇦", n: "Ukraine", k: "ua ukraine" },
  { e: "🇹🇷", n: "Turkey", k: "tr turkey" },
  { e: "🇹🇭", n: "Thailand", k: "th thailand" },
  { e: "🇮🇩", n: "Indonesia", k: "id indonesia" },
  { e: "🇵🇭", n: "Philippines", k: "ph philippines" },
  { e: "🏁", n: "chequered flag", k: "finish race" },
  { e: "🚩", n: "triangular flag", k: "red flag" },
  { e: "🏳️‍🌈", n: "rainbow flag", k: "pride" },
];

export const EMOJI_CATEGORIES: readonly EmojiCategory[] = [
  { id: "smileys", label: "Smileys & People", entries: SMILEYS },
  { id: "animals", label: "Animals & Nature", entries: ANIMALS },
  { id: "food", label: "Food & Drink", entries: FOOD },
  { id: "activity", label: "Activity & Cinema", entries: ACTIVITY },
  { id: "travel", label: "Travel & Places", entries: TRAVEL },
  { id: "objects", label: "Objects", entries: OBJECTS },
  { id: "symbols", label: "Symbols", entries: SYMBOLS },
  { id: "flags", label: "Flags", entries: FLAGS },
] as const;

export type EmojiSearchResult = {
  emoji: string;
  name: string;
  category: Exclude<EmojiCategoryId, "recent">;
};

export function searchEmojis(
  query: string,
  skinTone = "",
): EmojiSearchResult[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const tokens = q.split(/\s+/).filter(Boolean);
  const results: EmojiSearchResult[] = [];
  for (const cat of EMOJI_CATEGORIES) {
    for (const entry of cat.entries) {
      const hay = `${entry.n} ${entry.k}`.toLowerCase();
      if (tokens.every((tok) => hay.includes(tok))) {
        results.push({
          emoji: entry.t ? applySkinTone(entry.e, skinTone) : entry.e,
          name: entry.n,
          category: cat.id,
        });
      }
    }
  }
  return results;
}

const HAS_EXTENDED_PICTOGRAPHIC = /\p{Extended_Pictographic}/u;
const HAS_REGIONAL_OR_KEYCAP = /^[\u{1F1E6}-\u{1F1FF}]{2}$|[\u20E3]/u;

/**
 * Returns 1..3 when the message body consists solely of 1 to 3 emojis (and whitespace),
 * or 0 otherwise. Plain numbers/ASCII like "123" or "#1" always return 0.
 */
export function countStandaloneEmojis(text: string): number {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 48) return 0;

  let graphemes: string[];
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const segmenter = new Intl.Segmenter("en", { granularity: "grapheme" });
    graphemes = [...segmenter.segment(trimmed)].map((s) => s.segment);
  } else {
    graphemes = Array.from(trimmed);
  }

  let count = 0;
  for (const g of graphemes) {
    if (/^\s+$/.test(g)) continue;
    const isEmoji =
      HAS_EXTENDED_PICTOGRAPHIC.test(g) || HAS_REGIONAL_OR_KEYCAP.test(g);
    if (!isEmoji) return 0;
    count += 1;
    if (count > 3) return 0;
  }
  return count >= 1 && count <= 3 ? count : 0;
}
