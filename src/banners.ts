import { mapPicture } from "./art.ts";
import { mapName } from "./messages.ts";

/** The game's own picture of a map. */
export const bannerOf = (map: string) =>
  mapPicture("banners", mapName(map).replaceAll(" ", "").toLowerCase());
