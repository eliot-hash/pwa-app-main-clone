import { GOOGLE_PLAY } from "../../constants/colors";

const STAR_PATH =
  "M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z";

interface SharpStarProps {
  size: number;
  filled: boolean;
  className?: string;
}

const SharpStar = ({ size, filled, className }: SharpStarProps) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    style={{ color: className ? undefined : filled ? GOOGLE_PLAY.greenStar : GOOGLE_PLAY.starEmpty }}
    className={className}
  >
    <path d="M0 0h24v24H0z" fill="none" />
    <path d={STAR_PATH} fill="currentColor" />
  </svg>
);

export default SharpStar;
