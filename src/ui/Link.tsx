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
    | "column"
    | "mark";
  // The page on screen.
  current?: boolean;
  // Something to tidy up besides going there.
  also?: () => void;
};
/** Use when a press leads to another page, so that back and new tabs work. */
export function Link(props: Props) {
  const { children, href, label, tip = label, variant, current, also } = props;
  const link = (
    <Primitive
      className={styles[variant]}
      href={href}
      aria-label={label}
      aria-current={current ? "page" : undefined}
      onPress={also}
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
