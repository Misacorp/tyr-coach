import { Button as Primitive, FileTrigger } from "react-aria-components";
import { FolderOpen } from "lucide-react";
import styles from "./ui.module.css";
type Props = { label: string; open: (file: File) => void; disabled: boolean };
/** Use when picking a local JSON report without uploading it. */
export function Import({ label, open, disabled }: Props) {
  return (
    <FileTrigger
      acceptedFileTypes={[".json", "application/json"]}
      onSelect={(files) => {
        if (files?.[0]) open(files[0]);
      }}
    >
      <Primitive isDisabled={disabled} className={styles.regular}>
        <FolderOpen size={17} />
        {label}
      </Primitive>
    </FileTrigger>
  );
}
