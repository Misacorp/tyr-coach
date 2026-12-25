import { Label, TextArea, TextField } from "react-aria-components";
import styles from "./ui.module.css";
type Props = {
  label: string;
  value: string;
  change: (value: string) => void;
  most: number;
};
/** Use when somebody answers in their own words. */
export function TextBox({ label, value, change, most }: Props) {
  return (
    <TextField
      className={styles.search}
      value={value}
      onChange={change}
      maxLength={most}
    >
      <Label>{label}</Label>
      <TextArea rows={6} />
    </TextField>
  );
}
