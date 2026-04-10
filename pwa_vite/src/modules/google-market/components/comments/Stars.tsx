import { classNames } from "../../../../utils/classNames";
import SharpStar from "./SharpStar";
import GradientStar from "./GradientStar";

export { SharpStar };

interface StarsProps {
  className?: string;
  size: number;
  rating?: number;
  gradient?: boolean; // use gradient half-stars
  uid?: string; // unique prefix for gradient IDs
}

const Stars = ({ className, size, rating = 5, gradient = false, uid = "s" }: StarsProps) => {
  // Google Play rounds to nearest 0.5 before rendering stars
  // e.g. 4.8 → 4.5 → 4 full + 1 half star at 50%
  const rounded = Math.floor(rating * 2) / 2;

  return (
    <div className={classNames("flex items-center", className)}>
      {Array.from({ length: 5 }).map((_, index) => {
        if (!gradient) {
          return <SharpStar key={index} size={size} filled={index < Math.floor(rounded)} />;
        }

        const fillPercent = Math.min(100, Math.max(0, (rounded - index) * 100));
        return (
          <GradientStar key={index} size={size} fillPercent={fillPercent} id={`${uid}-${index}`} />
        );
      })}
    </div>
  );
};

export default Stars;
