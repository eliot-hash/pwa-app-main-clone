import { GOOGLE_PLAY } from "../../constants";

import { memo } from "react";

const STAR_SVG_PATH =
  "M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z";

interface GradientStarProps {
  size: number;
  fillPercentage: number;
  id: string;
}

const GradientStar = memo(({ size, fillPercentage, id }: GradientStarProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <defs>
      <linearGradient id={id}>
        <stop offset={`${fillPercentage}%`} stopColor={GOOGLE_PLAY.greenStar} />
        <stop offset={`${fillPercentage}%`} stopColor={GOOGLE_PLAY.starEmpty} />
      </linearGradient>
    </defs>

    <path d="M0 0h24v24H0z" fill="none" />
    <path d={STAR_SVG_PATH} fill={`url(#${id})`} />
  </svg>
));

GradientStar.displayName = "GradientStar";

export default GradientStar;
