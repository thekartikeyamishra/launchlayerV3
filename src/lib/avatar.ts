// File: src/lib/avatar.ts
// Purpose: What your character in Lumi's town looks like. Kept on the device only.
export const SKINS = ["#f7d7bd", "#e5b18a", "#c98d63", "#96603c", "#5c3821"] as const;
export const HAIRS = ["#2a1a12", "#7b4a2d", "#d9a441", "#b5432f", "#8b98b0", "#5a3fc0"] as const;
export const TOPS = ["#f0476c", "#0b8bb0", "#0e7c66", "#ffb93a", "#5a3fc0", "#14213d"] as const;
export const STYLES = ["short", "long", "bun", "none"] as const;
export const HATS = ["none", "cap", "party", "crown"] as const;
export interface AvatarLook { skin: string; hairColor: string; top: string; hair: (typeof STYLES)[number]; hat: (typeof HATS)[number] }
export const DEFAULT_LOOK: AvatarLook = { skin: SKINS[2], hairColor: HAIRS[0], top: TOPS[0], hair: "short", hat: "none" };
const pick = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);
export function parseLook(raw: string | null): AvatarLook {
  let v: Partial<AvatarLook> = {};
  try { v = (JSON.parse(raw ?? "{}") ?? {}) as Partial<AvatarLook>; } catch { /* start again */ }
  return { skin: pick(v.skin, SKINS, SKINS[2]), hairColor: pick(v.hairColor, HAIRS, HAIRS[0]), top: pick(v.top, TOPS, TOPS[0]), hair: pick(v.hair, STYLES, "short"), hat: pick(v.hat, HATS, "none") };
}
