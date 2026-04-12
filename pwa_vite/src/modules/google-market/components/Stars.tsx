import { classNames } from "../../../utils/classNames";
import { GOOGLE_PLAY } from "../constants/colors";

import { FaStar } from "react-icons/fa";

interface StarsProps {
  className?: string;
  size: number;
  rating?: number;
}

const Stars = ({ className, size, rating = 5 }: StarsProps) => {
  return (
    <div className={classNames("flex items-center", className)}>
      {Array.from({ length: 5 }).map((_, index) => (
        <FaStar
          key={index}
          size={size}
          style={{ color: index < Math.floor(rating) ? GOOGLE_PLAY.greenStar : GOOGLE_PLAY.starEmpty }}
        />
      ))}
    </div>
  );
};

export default Stars;
