import { msg } from "./messages";
import { Button } from "./ui/Button";
import { Drawer } from "./ui/Drawer";
type Props = { names?: string[]; answer: (name?: string) => void };
/** Use when a dropped replay does not say who recorded it. */
export function AskPlayer({ names, answer }: Props) {
  return (
    <Drawer
      title={msg.whoAreYou}
      shut={msg.close}
      open={!!names}
      close={() => answer()}
    >
      {names?.map((name) => (
        <Button key={name} variant="row" action={() => answer(name)}>
          {name}
        </Button>
      ))}
    </Drawer>
  );
}
