import { Input, Label, TextField } from "react-aria-components";
import styles from "./ui.module.css";
type Props = {
  label: string;
  value: string;
  // Without this, the text is only there to be copied.
  change?: (value: string) => void;
};
/** Use when somebody types one line, or takes one to another program. */
export function TextLine({ label, value, change }: Props) {
  return (
    <TextField
      className={styles.search}
      value={value}
      onChange={change}
      isReadOnly={!change}
      // It took the place of the button that made it.
      autoFocus={!change}
    >
      <Label>{label}</Label>
      <Input
        autoComplete="off"
        spellCheck={false}
        maxLength={change && 64}
        onFocus={(e) => !change && e.currentTarget.select()}
      />
    </TextField>
  );
}
