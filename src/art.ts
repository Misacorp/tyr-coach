// Pictures by Stoke Games, in public/stoke with their license.
type Kind = "banners" | "maps" | "tanks" | "tops";
const maps = [
  "core",
  "divide",
  "expanse",
  "fields",
  "glade",
  "ravine",
  "ruins",
  "sandbox",
  "scorch",
  "windvalley",
];
// A single offline file carries them inside, see scripts/standalone.mjs.
function read(): Partial<Record<Kind, Record<string, string>>> {
  if (typeof document === "undefined") return {};
  return JSON.parse(document.getElementById("art")?.textContent ?? "{}");
}
const inside = read();
export const picture = (kind: Kind, name: string) =>
  inside[kind]?.[name] ?? "/stoke/" + kind + "/" + name + ".webp";
/** A new map has no picture until one is added. */
export const mapPicture = (kind: "banners" | "maps", name: string) =>
  maps.includes(name) ? picture(kind, name) : undefined;
