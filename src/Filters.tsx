import {
  ChevronDown,
  Map as MapIcon,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { bannerOf } from "./banners";
import type { Brief } from "./brief";
import { choices, type Filter, type Span, spans } from "./filter";
import { Heading } from "./Heading";
import type { Matches } from "./hooks/useMatches";
import { mapName, msg } from "./messages";
import { TankIcon } from "./TankIcon";
import { isTank } from "./tanks";
import { Button } from "./ui/Button";
import { Steps } from "./ui/Steps";
import s from "./filters.module.css";
type Props = {
  matches: Matches;
  filter: Filter;
  choose: (filter: Filter) => void;
  // Matches on the one map that this page is about. Only their tanks are a
  // choice, and the map has a button of its own beside the title.
  about?: Brief[];
  // The name of the page, in one line with the button.
  title: string;
  // What stands beside that name.
  children?: ReactNode;
};
function MapPicture({ map }: { map: string }) {
  const banner = bannerOf(map);
  return banner ? <img src={banner} alt="" /> : <MapIcon size={20} />;
}
/** Use when a player wants to see only some of their matches. */
export function Filters(props: Props) {
  const { matches, filter, choose, about, title, children } = props;
  const { list, more, older } = matches;
  const [open, turn] = useState<"filter" | "map">();
  const top = useRef<HTMLDivElement>(null);
  // Only now the names of all tanks and maps are needed.
  useEffect(() => {
    if (open && more) older("all");
  }, [open, more]);
  const change = (key: keyof Filter, value: string) =>
    choose({ ...filter, [key]: filter[key] === value ? undefined : value });
  // There is always one, so pressing the same map only shuts the list.
  function goTo(map: string) {
    if (map !== filter.map) choose({ ...filter, map });
    turn(undefined);
    top.current?.querySelector<HTMLElement>("[aria-expanded]")?.focus();
  }
  const row = (
    key: keyof Filter,
    names: readonly string[],
    show: (name: string) => ReactNode,
  ) =>
    names.length > 0 && (
      <div className={s.row}>
        <h3>{msg.filters[key]}</h3>
        <div className={s[key]}>
          <Steps label={msg.filters[key]} across>
            {names.map((name) => (
              <Button
                key={name}
                variant={key === "since" ? "regular" : "tile"}
                pressed={filter[key] === name}
                action={() =>
                  about && key === "map" ? goTo(name) : change(key, name)
                }
              >
                {show(name)}
              </Button>
            ))}
          </Steps>
        </div>
      </div>
    );
  const chosen = (["since", "tank", "map"] as const).flatMap((key) => {
    const value = filter[key];
    if (!value || (about && key === "map")) return [];
    const text = key === "since" ? msg.spans[filter.since!] : value;
    return { key, value, text };
  });
  const maps = row(
    "map",
    choices(
      list.map((b) => mapName(b.map)),
      filter.map,
    ),
    (name) => (
      <>
        <MapPicture map={name} />
        <span>{name}</span>
      </>
    ),
  );
  const press = (which: "filter" | "map") => () =>
    turn(open === which ? undefined : which);
  return (
    <div ref={top} className={s.filters}>
      <Heading
        title={title}
        beside={
          children && (
            <>
              {about && filter.map && (
                <Button
                  open={open === "map"}
                  label={msg.filters.map + ": " + filter.map}
                  tip={msg.otherMap}
                  action={press("map")}
                >
                  {filter.map}
                  <ChevronDown size={16} />
                </Button>
              )}
              {children}
            </>
          )
        }
      >
        {chosen.map(({ key, value, text }) => (
          <Button
            key={key}
            variant="small"
            label={msg.unfilter(text)}
            pressed
            action={() => change(key, value)}
          >
            {text}
            <X size={14} />
          </Button>
        ))}
        <Button open={open === "filter"} action={press("filter")}>
          <SlidersHorizontal size={16} />
          {msg.filter}
        </Button>
      </Heading>
      {open === "map" && (
        <section
          className={[s.panel, s.maps].join(" ")}
          aria-label={msg.otherMap}
        >
          {maps}
        </section>
      )}
      {open === "filter" && (
        <section className={s.panel} aria-label={msg.filter}>
          {row("since", spans, (name) => msg.spans[name as Span])}
          {row(
            "tank",
            choices(
              (about ?? list).map((b) => b.tank),
              filter.tank,
            ),
            (name) => (
              <>
                {isTank(name) && <TankIcon tank={name} large />}
                <span>{name}</span>
              </>
            ),
          )}
          {!about && maps}
        </section>
      )}
    </div>
  );
}
