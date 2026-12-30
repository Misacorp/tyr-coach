import { mapPicture } from "./art.ts";
import { mapName } from "./messages.ts";

// Centre and width of each square map picture in world metres.
// Sources and checks: docs/replays.md#map-pictures.
const frames: Record<string, [x: number, y: number, size: number]> = {
  core: [2.87, -0.94, 700],
  divide: [923.95, -884, 900],
  dunes: [-33.05, 29.85, 820],
  expanse: [-60.8, 376.12, 1000],
  fields: [1.24, 436.69, 890],
  glade: [-9.3, -5.5, 550],
  ravine: [-60.8, 376.12, 1000],
  ruins: [67.54, 315.2, 1050],
  sandbox: [93, 380.3, 480],
  scorch: [81.06, -46.87, 800],
  windvalley: [-60.06, 373.8, 1008],
};
/** The name of a map as files and tables have it. */
export const mapKey = (path: string) =>
  mapName(path).replaceAll(" ", "").toLowerCase();
export function mapFrame(path: string) {
  const key = mapKey(path);
  if (!Object.hasOwn(frames, key)) return;
  const [x, y, size] = frames[key];
  return { x, y, size, picture: mapPicture("maps", key) };
}
