import { classNames } from "../../../../utils/classNames";

const STAR_PATH =
  "M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z";

// Simple filled/empty star — used in comments and description stat
export const SharpStar = ({
  size,
  filled,
  className,
}: {
  size: number;
  filled: boolean;
  className?: string;
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    className={className ?? (filled ? "text-[#3B8562]" : "text-zinc-300")}
  >
    <path d="M0 0h24v24H0z" fill="none" />
    <path d={STAR_PATH} fill="currentColor" />
  </svg>
);

// Gradient star — used in reviews rating row (supports half-stars)
const GradientStar = ({
  size,
  fillPercent,
  id,
}: {
  size: number;
  fillPercent: number; // 0–100
  id: string;
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24">
    <defs>
      <linearGradient id={id}>
        <stop offset={`${fillPercent}%`} stopColor="#3B8562" />
        <stop offset={`${fillPercent}%`} stopColor="#D1D5DB" />
      </linearGradient>
    </defs>
    <path d="M0 0h24v24H0z" fill="none" />
    <path d={STAR_PATH} fill={`url(#${id})`} />
  </svg>
);

interface StarsProps {
  className?: string;
  size: number;
  rating?: number;
  gradient?: boolean; // use gradient half-stars
  uid?: string; // unique prefix for gradient IDs
}

const Stars = ({ className, size, rating = 5, gradient = false, uid = "s" }: StarsProps) => {
  return (
    <div className={classNames("flex items-center", className)}>
      {Array.from({ length: 5 }).map((_, index) => {
        if (!gradient) {
          return <SharpStar key={index} size={size} filled={index < Math.floor(rating)} />;
        }

        const fillPercent = Math.min(100, Math.max(0, (rating - index) * 100));
        return (
          <GradientStar key={index} size={size} fillPercent={fillPercent} id={`${uid}-${index}`} />
        );
      })}
    </div>
  );
};

export default Stars;
