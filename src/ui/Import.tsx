import {
  Button as Primitive,
  FileTrigger,
  Tooltip,
  TooltipTrigger,
} from "react-aria-components";
import { FolderOpen } from "lucide-react";
import styles from "./ui.module.css";
type Props = { label: string; open: (files: File[]) => void; wide: boolean };
/** Use when picking replays or reports without uploading them. */
export function Import({ label, open, wide }: Props) {
  return (
    <FileTrigger
      allowsMultiple
      acceptedFileTypes={[".replay", ".json", "application/json"]}
      onSelect={(files) => files?.length && open([...files])}
    >
      <TooltipTrigger delay={350} isDisabled={wide}>
        <Primitive aria-label={label} className={styles.nav}>
          <FolderOpen size={20} />
          {wide && <span>{label}</span>}
        </Primitive>
        <Tooltip className={styles.tip}>{label}</Tooltip>
      </TooltipTrigger>
    </FileTrigger>
  );
}
