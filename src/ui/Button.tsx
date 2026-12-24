import {
  Button as Primitive,
  TooltipTrigger,
  Tooltip,
} from "react-aria-components";
import type { ReactNode } from "react";
import styles from "./ui.module.css";
type Props = {
  children: ReactNode;
  label?: string;
  tip?: string;
  action: () => void;
  variant?:
    | "primary"
    | "quiet"
    | "regular"
    | "row"
    | "dense"
    | "small"
    | "cover"
    | "nav"
    | "column"
    | "brand";
  pressed?: boolean;
  disabled?: boolean;
};
/** Use when an action or toggle needs keyboard and pointer support. */
export function Button({
  children,
  label,
  tip = label,
  action,
  variant = "regular",
  pressed,
  disabled,
}: Props) {
  const button = (
    <Primitive
      className={styles[variant]}
      aria-label={label}
      aria-pressed={pressed}
      isDisabled={disabled}
      onPress={action}
    >
      {children}
    </Primitive>
  );
  return tip ? (
    <TooltipTrigger delay={350}>
      {button}
      <Tooltip className={styles.tip}>{tip}</Tooltip>
    </TooltipTrigger>
  ) : (
    button
  );
}
