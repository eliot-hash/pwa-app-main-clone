import { memo } from "react";
import { classNames } from "@/utils/classNames";

import SharpStar from "./SharpStar";
import GradientStar from "./GradientStar";

interface StarsProps {
  className?: string;
  size: number;
  rating?: number;
  gradient?: boolean;
  uniqueId?: string;
}

const Stars = memo(
  ({ className, size, rating = 5, gradient = false, uniqueId = "rating-stars" }: StarsProps) => {
    const roundedRating = Math.floor(rating * 2) / 2;

    return (
      <div className={classNames("flex items-center", className)}>
        {Array.from({ length: 5 }).map((_, index) => {
          if (!gradient) {
            return (
              <SharpStar
                key={`sharp-star-${index}`}
                size={size}
                isFilled={index < Math.floor(roundedRating)}
              />
            );
          }

          const fillPercentage = Math.min(100, Math.max(0, (roundedRating - index) * 100));
          return (
            <GradientStar
              key={`gradient-star-${index}`}
              size={size}
              fillPercentage={fillPercentage}
              id={`${uniqueId}-${index}`}
            />
          );
        })}
      </div>
    );
  }
);

Stars.displayName = "Stars";

export default Stars;
