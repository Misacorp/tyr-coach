import styles from "./ui.module.css";
type Props = {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  choose: (value: string) => void;
};
/** Use when choosing one value from a short list. */
export function Picker({ label, value, options, choose }: Props) {
  return (
    <select
      className={styles.select}
      aria-label={label}
      value={value}
      onChange={(event) => choose(event.target.value)}
    >
      {options.map((item) => (
        <option key={item.value} value={item.value}>
          {item.label}
        </option>
      ))}
    </select>
  );
}
