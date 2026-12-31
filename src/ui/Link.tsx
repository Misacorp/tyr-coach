import {
  Link as Primitive,
  Tooltip,
  TooltipTrigger,
} from "react-aria-components";
import type { ReactNode } from "react";
import styles from "./ui.module.css";
type Props = {
  children: ReactNode;
  href: string;
  label?: string;
  // Text, or a card with its own layout.
  tip?: ReactNode;
  variant:
    | "nav"
    | "brand"
    | "primary"
    | "accent"
    | "card"
    | "small"
    // Small, and readable on a picture.
    | "badge"
    // The whole surrounding card reacts, while only the title is the link.
    | "cover"
    // Words in a sentence.
    | "text"
    | "column"
    | "mark";
  // Somebody still needs the page they are on.
  outside?: boolean;
  // The page on screen.
  current?: boolean;
};
/** Use when a press leads to another page, so that back and new tabs work. */
export function Link(props: Props) {
  const { children, href, label, tip = label, variant, current } = props;
  const outside = props.outside && { target: "_blank", rel: "noreferrer" };
  const link = (
    <Primitive
      className={styles[variant]}
      href={href}
      {...outside}
      aria-label={label}
      aria-current={current ? "page" : undefined}
    >
      {children}
    </Primitive>
  );
  return tip ? (
    <TooltipTrigger delay={350}>
      {link}
      <Tooltip className={typeof tip === "string" ? styles.tip : styles.popup}>
        {tip}
      </Tooltip>
    </TooltipTrigger>
  ) : (
    link
  );
}
