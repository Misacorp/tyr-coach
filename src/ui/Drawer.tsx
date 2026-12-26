import type { ReactNode } from "react";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { X } from "lucide-react";
import { Button } from "./Button";
import styles from "./ui.module.css";
type Props = {
  title: string;
  // Before the title, for what has a sign of its own.
  mark?: ReactNode;
  shut: string;
  open: boolean;
  close: () => void;
  // For a table.
  wide?: boolean;
  children: ReactNode;
};
/** Use when a list should wait at the side until someone asks for it. */
export function Drawer({
  title,
  mark,
  shut,
  open,
  close,
  wide,
  children,
}: Props) {
  return (
    <ModalOverlay
      isOpen={open}
      onOpenChange={(on) => !on && close()}
      isDismissable
      className={styles.overlay}
    >
      <Modal className={wide ? styles.wideDrawer : styles.drawer}>
        <Dialog className={styles.dialog}>
          <header>
            <Heading slot="title">
              {mark}
              {title}
            </Heading>
            <Button variant="quiet" label={shut} action={close}>
              <X size={18} />
            </Button>
          </header>
          {children}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
