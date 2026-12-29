import {
  ChartNoAxesCombined,
  House,
  List,
  type LucideIcon,
  Menu as Lines,
  Route,
  Settings,
} from "lucide-react";
import { Logo } from "./Logo";
import { Button } from "./ui/Button";
import { Import } from "./ui/Import";
import { Link } from "./ui/Link";
import { hrefOf } from "./routes";
import { msg } from "./messages";
import { useMedia } from "./hooks/useMedia";
import s from "./board.module.css";
type Props = {
  // Icons with text, or only icons.
  wide: boolean;
  // Open over the page instead of beside it, so that a map keeps its size.
  over: boolean;
  toggle: () => void;
  // The menu entry of the page on screen, if it has one.
  here?: "home" | "matches" | "patterns" | "openings" | "settings";
  open: (files: File[]) => void;
  // Only somebody who is signed in has any.
  settings: boolean;
};
/** Use when moving between the parts of the app, on every page. */
export function Menu(props: Props) {
  const { wide, over, toggle, here } = props;
  const home = hrefOf({ page: "match" });
  // A bar of icons with names, where a thumb reaches them.
  const phone = useMedia("(max-width: 600px)");
  const inside = (Icon: LucideIcon, label: string) => (
    <>
      <Icon size={20} />
      {(wide || phone) && <span>{label}</span>}
    </>
  );
  const shown = (label: string) => ({ label, tip: wide || phone ? "" : label });
  return (
    <nav
      aria-label={msg.menu}
      className={[s.menu, wide && !over && s.beside].filter(Boolean).join(" ")}
    >
      <div
        className={[s.items, wide && s.unfolded, wide && over && s.above]
          .filter(Boolean)
          .join(" ")}
      >
        {!phone && (
          <div className={s.brand}>
            <Button
              variant="nav"
              label={wide ? msg.fold : msg.unfold}
              action={toggle}
            >
              <Lines size={20} />
            </Button>
            {wide && (
              <Link variant="brand" href={home}>
                <Logo size={26} />
                {msg.title}
              </Link>
            )}
          </div>
        )}
        <Link
          variant="nav"
          {...shown(msg.home)}
          href={home}
          current={here === "home"}
        >
          {inside(House, msg.home)}
        </Link>
        <Link
          variant="nav"
          {...shown(msg.recent)}
          href={hrefOf({ page: "matches" })}
          current={here === "matches"}
        >
          {inside(List, phone ? msg.matches : msg.recent)}
        </Link>
        <Link
          variant="nav"
          {...shown(msg.patterns)}
          href={hrefOf({ page: "patterns" })}
          current={here === "patterns"}
        >
          {inside(ChartNoAxesCombined, msg.patterns)}
        </Link>
        <Link
          variant="nav"
          {...shown(msg.openings)}
          href={hrefOf({ page: "openings" })}
          current={here === "openings"}
        >
          {inside(Route, msg.openings)}
        </Link>
        {/* The files are on the computer with the game. */}
        {!phone && <Import label={msg.open} wide={wide} open={props.open} />}
        {props.settings && (
          <div className={s.bottom}>
            <Link
              variant="nav"
              {...shown(msg.settings)}
              href={hrefOf({ page: "settings" })}
              current={here === "settings"}
            >
              {inside(Settings, msg.settings)}
            </Link>
          </div>
        )}
      </div>
    </nav>
  );
}
