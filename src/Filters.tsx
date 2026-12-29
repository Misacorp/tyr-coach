import { Map as MapIcon, SlidersHorizontal, X } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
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
  // choice, and there is always a map.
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
  const [open, turn] = useState(false);
  // Only now the names of all tanks and maps are needed.
  useEffect(() => {
    if (open && more) older("all");
  }, [open, more]);
  const change = (key: keyof Filter, value: string) =>
    choose({
      ...filter,
      [key]:
        filter[key] === value && !(about && key === "map") ? undefined : value,
    });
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
                action={() => change(key, name)}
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
  return (
    <div className={s.filters}>
      <Heading title={title} beside={children}>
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
        <Button open={open} action={() => turn(!open)}>
          <SlidersHorizontal size={16} />
          {msg.filter}
        </Button>
      </Heading>
      {open && (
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
          {row(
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
          )}
        </section>
      )}
    </div>
  );
}
