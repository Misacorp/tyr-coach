import type { ReactNode } from "react";
import { Slider, SliderTrack, SliderThumb } from "react-aria-components";
import { msg } from "../messages";
import styles from "./ui.module.css";
type Props = {
  value: number;
  start: number;
  end: number;
  seek: (t: number) => void;
  children?: ReactNode;
};
/** Use when scrubbing a replay in seconds. The whole track can be dragged. */
export function TimelineSlider({ value, start, end, seek, children }: Props) {
  const part = (value - start) / (Math.ceil(end) - start);
  return (
    <Slider
      className={styles.slider}
      aria-label={msg.time}
      value={Math.floor(value)}
      minValue={start}
      maxValue={Math.ceil(end)}
      onChange={seek}
      formatOptions={{ style: "unit", unit: "second" }}
    >
      <SliderTrack className={styles.track}>
        {children}
        <SliderThumb
          className={styles.thumb}
          /* frontend-ignore token -- exact playback position between whole seconds */
          style={{ left: 100 * part + "%" }}
        />
      </SliderTrack>
    </Slider>
  );
}
