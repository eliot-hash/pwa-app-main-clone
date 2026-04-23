import { GOOGLE_PLAY } from "../../constants";

import { memo, Fragment } from "react";

import { formatCount } from "@/helpers/numbersHelper";
import { useMarketData } from "../../hooks";

import { StatsDivider } from "../ui";
import { SharpStar } from "../comments";

const StatsRow = memo(() => {
  const { rating, reviewsCount, reviewsCountLabel, installCount } = useMarketData();

  const formattedReviews = `${formatCount(reviewsCount)} ${reviewsCountLabel}`;
  const formattedInstalls = `${formatCount(installCount)}+`;

  return (
    <Fragment>
      <div className="flex items-stretch mt-4 md:mt-6 overflow-x-auto no-scrollbar pb-1">
        <div className="flex flex-col items-center gap-1 pr-4 shrink-0">
          <div className="h-7 flex items-center gap-0.5">
            <span className="text-sm font-normal" style={{ color: GOOGLE_PLAY.textDark }}>
              {rating}
            </span>

            <SharpStar size={14} isFilled className="text-zinc-800" />
          </div>

          <span className="text-xs text-zinc-500 whitespace-nowrap font-light">
            {formattedReviews}
          </span>
        </div>

        <StatsDivider />

        <div className="flex flex-col items-center gap-1 px-6 shrink-0">
          <div className="h-7 flex items-center">
            <span className="text-sm font-medium" style={{ color: GOOGLE_PLAY.textDark }}>
              {formattedInstalls}
            </span>
          </div>

          <span className="text-xs text-zinc-500 whitespace-nowrap font-light">Downloads</span>
        </div>
      </div>
    </Fragment>
  );
});

StatsRow.displayName = "StatsRow";

export default StatsRow;
