import { SlidersHorizontal } from "lucide-react";
import { msg } from "./messages";
import { TankIcon } from "./TankIcon";
import { isTank } from "./tanks";
import { Picker } from "./ui/Picker";
type Props = {
  tank?: string;
  tanks: string[];
  change: (tank?: string) => void;
};
/** Use when the tank is the only filter of a page, so it needs no panel. */
export function TankChoice({ tank, tanks, change }: Props) {
  const picture = (name?: string) =>
    isTank(name) ? (
      <TankIcon tank={name} large />
    ) : (
      <SlidersHorizontal size={16} />
    );
  return (
    <Picker
      label={msg.filters.tank}
      value={tank ?? msg.allTanks}
      names={[msg.allTanks, ...tanks]}
      mark={picture(tank)}
      whole
      show={(name) => (
        <>
          {picture(name)}
          <span>{name}</span>
        </>
      )}
      change={(name) => change(name === msg.allTanks ? undefined : name)}
    />
  );
}
