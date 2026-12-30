import { type Filter, isSpan } from "./filter.ts";
import { isSpawn, type Spawn } from "./spawn.ts";
export type Route =
  // With a tip, its moment plays.
  | { page: "match"; match?: number; tip?: string }
  | { page: "replay"; match?: number; at?: number }
  | ({ page: "patterns" } & Filter)
  | ({ page: "matches" } & Filter)
  // From one side of a map, and the match somebody came from. It lists runs, or
  // the bushes of the other side.
  | ({
      page: "openings";
      from?: Spawn;
      match?: number;
      bushes?: boolean;
    } & Filter)
  | { page: "settings" };

/** The address of a page. It lives behind the #, so it also works offline. */
export function hrefOf(route: Route) {
  if (route.page === "settings") return "#/settings";
  if (
    route.page === "matches" ||
    route.page === "patterns" ||
    route.page === "openings"
  ) {
    const query = new URLSearchParams();
    if (route.tank) query.set("tank", route.tank);
    if (route.map) query.set("map", route.map);
    if (route.since) query.set("since", route.since);
    if (route.page === "openings") {
      if (route.from) query.set("from", route.from);
      if (route.match) query.set("match", String(route.match));
      if (route.bushes) query.set("show", "bushes");
    }
    return "#/" + route.page + (query.size ? "?" + query : "");
  }
  const match = route.match === undefined ? "" : "match/" + route.match;
  if (route.page === "match")
    return "#/" + match + (route.tip ? "?tip=" + route.tip : "");
  const at = route.at ? "?t=" + Math.floor(route.at) : "";
  return "#/" + (match && match + "/") + "replay" + at;
}

/** The page behind an address. Anything unknown leads to the last match. */
export function routeOf(hash: string): Route {
  const [path, search] = hash.replace(/^#\/?/, "").split("?");
  const query = new URLSearchParams(search);
  if (path === "settings") return { page: "settings" };
  if (path === "matches" || path === "patterns" || path === "openings") {
    const since = query.get("since"),
      from = query.get("from");
    const filter = {
      tank: query.get("tank") ?? undefined,
      map: query.get("map") ?? undefined,
      since: isSpan(since) ? since : undefined,
    };
    if (path !== "openings") return { page: path, ...filter };
    return {
      page: path,
      ...filter,
      from: isSpawn(from) ? from : undefined,
      match: Number(query.get("match")) || undefined,
      bushes: query.get("show") === "bushes" || undefined,
    };
  }
  const found = /^(?:match\/(\d{1,9})(?:\/|$))?(replay)?$/.exec(path);
  if (!found) return { page: "match" };
  const match = found[1] === undefined ? undefined : Number(found[1]);
  if (!found[2])
    return { page: "match", match, tip: query.get("tip") ?? undefined };
  const at = Number(query.get("t"));
  return { page: "replay", match, at: at > 0 ? at : undefined };
}
