import { GOOGLE_PLAY } from "../../constants";

import { memo } from "react";

interface RatingBarProps {
  value: number;
  percentage: number;
}

const RatingBar = memo(({ value, percentage }: RatingBarProps) => (
  <div className="flex items-center gap-4">
    <span
      style={{ fontSize: "12px", color: GOOGLE_PLAY.textMuted }}
      className="w-2 text-right shrink-0 font-light"
    >
      {value}
    </span>

    <div
      className="relative flex-1 h-2.5 rounded-full overflow-hidden"
      style={{ background: GOOGLE_PLAY.barBg }}
      role="progressbar"
      aria-valuenow={percentage}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={`${value} star reviews percentage`}
    >
      <div
        className="h-full rounded-full transition-all duration-500 ease-out"
        style={{ width: `${percentage}%`, background: GOOGLE_PLAY.green }}
      />
    </div>
  </div>
));

RatingBar.displayName = "RatingBar";

export default RatingBar;
