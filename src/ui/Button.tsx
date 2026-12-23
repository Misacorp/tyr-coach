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
  action: () => void;
  variant?: "primary" | "quiet" | "regular";
  pressed?: boolean;
  disabled?: boolean;
};
/** Use when an action or toggle needs keyboard and pointer support. */
export function Button({
  children,
  label,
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
  return label ? (
    <TooltipTrigger delay={350}>
      {button}
      <Tooltip className={styles.tip}>{label}</Tooltip>
    </TooltipTrigger>
  ) : (
    button
  );
}
