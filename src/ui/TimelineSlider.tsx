import { Slider, SliderTrack, SliderThumb } from "react-aria-components";
import { msg } from "../messages";
import styles from "./ui.module.css";
type Props = { value: number; end: number; seek: (t: number) => void };
/** Use when scrubbing a replay in seconds. */
export function TimelineSlider({ value, end, seek }: Props) {
  return (
    <Slider
      className={styles.slider}
      aria-label={msg.time}
      value={value}
      maxValue={end}
      onChange={seek}
      formatOptions={{ style: "unit", unit: "second" }}
    >
      <SliderTrack className={styles.track}>
        <SliderThumb className={styles.thumb} />
      </SliderTrack>
    </Slider>
  );
}
