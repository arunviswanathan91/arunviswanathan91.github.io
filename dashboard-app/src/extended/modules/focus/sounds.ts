// The soundscape library: recordings kept in the private `Sounds` storage bucket, plus
// noises synthesised in the browser (no download). Titles describe what you hear.
import {
  AudioLines, Bird, CloudDrizzle, CloudMoonRain, CloudRain, Coffee, Fan, Feather, Flower2, Moon, Store, TrainFront, TreePalm, Trees, Waves,
  type LucideIcon,
} from "lucide-react";

export type Category = "rain" | "nature" | "birds" | "city" | "noise";

export interface Sound {
  id: string;
  title: string;
  /** One line on what it is. */
  hint: string;
  category: Category;
  icon: LucideIcon;
  /** File in the Sounds bucket; absent for a synthesised noise. */
  file?: string;
  noise?: "white" | "pink" | "brown";
}

export const BUCKET = "Sounds";

export const CATEGORIES: { id: Category; label: string }[] = [
  { id: "rain", label: "Rain" },
  { id: "nature", label: "Forest & night" },
  { id: "birds", label: "Birdsong" },
  { id: "city", label: "Streets & places" },
  { id: "noise", label: "Noise" },
];

export const SOUNDS: Sound[] = [
  { id: "soft-rain", title: "Soft Rain", hint: "Light, steady rain", category: "rain", icon: CloudDrizzle, file: "soundsforyou-light-rain-ambient-114354.mp3" },
  { id: "monsoon-night", title: "Monsoon Night", hint: "Rain and crickets in a night forest", category: "rain", icon: CloudMoonRain, file: "enternalrainsounds-light-rain-ambience-with-cricket-sound-in-forest-night-420326.mp3" },
  { id: "deep-forest", title: "Deep Forest", hint: "Wind through a quiet forest", category: "nature", icon: Trees, file: "audiopapkin-forest-ambience-296528.mp3" },
  { id: "midnight-woods", title: "Midnight Woods", hint: "An eerie night: owls and rustling", category: "nature", icon: Moon, file: "freesound_community-scary-night-complete-19494.mp3" },
  { id: "western-ghats", title: "Western Ghats", hint: "Tropical jungle birds", category: "nature", icon: TreePalm, file: "placidplace-nature-soundstropicaljunglebirds-108380.mp3" },
  { id: "spring-morning", title: "Spring Morning", hint: "Birds at the start of spring", category: "birds", icon: Bird, file: "freesound_community-birds-in-spring-north-carolina-61396.mp3" },
  { id: "forest-birdsong", title: "Forest Birdsong", hint: "Birds calling across the trees", category: "birds", icon: Feather, file: "lillybeenny-bird-sounds-in-the-forest-223177.mp3" },
  { id: "nightingale", title: "Nightingale", hint: "A nightingale singing at dusk", category: "birds", icon: Bird, file: "freesound_community-nightingale-25046.mp3" },
  { id: "summer-garden", title: "Summer Garden", hint: "A bunting singing in a garden", category: "birds", icon: Flower2, file: "u_mwar3puppu-bunting-song-in-summer-garden-10-min-235765.mp3" },
  { id: "bengaluru-street", title: "Bengaluru Street", hint: "A crowded avenue: vendors, talk, street music", category: "city", icon: Store, file: "freesound_community-crowded-avenue-people-talking-vendors-shouting-musicians-playing-part-1-7099.mp3" },
  { id: "sleeper-class", title: "Sleeper Class", hint: "An Indian train: rails, voices, chai vendors", category: "city", icon: TrainFront, file: "freesound_community-india-extended-train-interior-movement-voices-vendors-clacking-10-53062.mp3" },
  { id: "darshini-cafe", title: "Darshini Café", hint: "A busy eatery: chatter and plates", category: "city", icon: Coffee, file: "wr-sound-library-restaurant-crowd-sound-548605.mp3" },
  { id: "white-noise", title: "White Noise", hint: "Even hiss across every pitch", category: "noise", icon: AudioLines, noise: "white" },
  { id: "pink-noise", title: "Pink Noise", hint: "Softer, like a waterfall", category: "noise", icon: Waves, noise: "pink" },
  { id: "brown-noise", title: "Brown Noise", hint: "Deep rumble, like a fan or distant surf", category: "noise", icon: Fan, noise: "brown" },
];

export const SOUND_BY_ID = new Map(SOUNDS.map((s) => [s.id, s]));

/** A mix: sound id → volume (0 to 1). */
export type Mix = Record<string, number>;

export interface Preset { id: string; label: string; mix: Mix; builtIn?: boolean; icon?: LucideIcon }

export const BUILT_IN_PRESETS: Preset[] = [
  { id: "p-monsoon", label: "Monsoon study", builtIn: true, icon: CloudRain, mix: { "soft-rain": 0.7, "monsoon-night": 0.35, "brown-noise": 0.15 } },
  { id: "p-ghats", label: "Morning in the Ghats", builtIn: true, icon: TreePalm, mix: { "western-ghats": 0.55, "spring-morning": 0.35, "deep-forest": 0.4 } },
  { id: "p-cafe", label: "Café desk", builtIn: true, icon: Coffee, mix: { "darshini-cafe": 0.5, "soft-rain": 0.3 } },
  { id: "p-train", label: "Night train", builtIn: true, icon: TrainFront, mix: { "sleeper-class": 0.6, "soft-rain": 0.25, "brown-noise": 0.12 } },
  { id: "p-deep", label: "Deep focus", builtIn: true, icon: Waves, mix: { "brown-noise": 0.45, "soft-rain": 0.3 } },
];

/** Keep only sounds that exist, with volumes in range. */
export function cleanMix(raw: unknown): Mix {
  const out: Mix = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    const n = Number(v);
    if (SOUND_BY_ID.has(id) && Number.isFinite(n)) out[id] = Math.min(1, Math.max(0, n));
  }
  return out;
}

/** A random mix of two to four sounds, at least one recording, at pleasant levels. */
export function shuffleMix(rand: () => number = Math.random): Mix {
  const recordings = SOUNDS.filter((s) => s.file);
  const pool = [...SOUNDS];
  const pick: Sound[] = [recordings[Math.floor(rand() * recordings.length)]];
  const want = 2 + Math.floor(rand() * 3);
  while (pick.length < want) {
    const s = pool[Math.floor(rand() * pool.length)];
    if (!pick.includes(s) && !(s.noise && pick.some((p) => p.noise))) pick.push(s);
  }
  return Object.fromEntries(pick.map((s) => [s.id, Math.round((0.25 + rand() * 0.5) * 100) / 100]));
}

export function sameMix(a: Mix, b: Mix): boolean {
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => k in b && Math.abs(a[k] - b[k]) < 0.005);
}
