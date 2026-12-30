import { Map } from "lucide-react";
import { bannerOf } from "./banners";
type Props = { map: string };
/** Use when a tile shows a map before its name. Not every map has a picture. */
export function MapPicture({ map }: Props) {
  const banner = bannerOf(map);
  return banner ? <img src={banner} alt="" /> : <Map size={20} />;
}
