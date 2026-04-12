import { memo, useState } from "react";

import { reviews } from "../constants";
import { classNames } from "../../../utils/classNames";
import { getPWAData } from "../../../helpers/getPWAData";
import { GOOGLE_PLAY } from "../constants/colors";
import { REVIEW_TABS } from "../constants/reviewTabs";
import type { DeviceTab } from "../types/reviews";

import Stars from "./comments/Stars";
import RatingBar from "./RatingBar";
import { formatCount } from "../../../helpers/numbersHelper";

const reviewCount = formatCount(Number(getPWAData("reviewsCount"))) || "0";

const Reviews = memo(() => {
  const [activeTab, setActiveTab] = useState<DeviceTab>("Phone");

  const { percentA, percentB, percentC, percentD, percentE } = reviews;
  const percents = [percentA, percentB, percentC, percentD, percentE];

  return (
    <div className="flex flex-col" style={{ gap: "39px" }}>
      {/* Device filter tabs */}
      <div className="flex gap-3 flex-wrap">
        {REVIEW_TABS.map(({ id, icon, width }) => (
          <button
            key={id}
            onClick={() => setActiveTab(id)}
            style={{ width }}
            className={classNames(
              "flex items-center justify-center gap-1.5 py-1.5 rounded-full text-sm border transition-colors outline-none",
              activeTab === id
                ? "border-transparent bg-[rgb(230,243,239)] text-emerald-700 font-medium focus:bg-[rgb(189,199,196)]" /* GP.activeBg / GP.focusBg */
                : "border-zinc-300 text-zinc-600 hover:bg-[rgb(245,245,245)]" /* GP.hoverGrey */
            )}
          >
            {icon}
            {id}
          </button>
        ))}
      </div>

      {/* Rating number + bars */}
      <div className="flex flex-col gap-2">
        <div className="w-full flex items-end" style={{ gap: "32px" }}>
          {/* Left: number + stars — bottom edge of stars = bottom edge of bar-1 */}
          <div className="flex flex-col items-center shrink-0">
            <span style={{ fontSize: "56px", color: GOOGLE_PLAY.textDark, fontWeight: 400, lineHeight: 1 }}>
              {getPWAData("rating")}
            </span>
            <Stars size={14} className="gap-0.5 mt-1" rating={Number(getPWAData("rating"))} gradient uid="rev" />
          </div>

          {/* Right: bars — items-end aligns bar-1 bottom with stars bottom */}
          <div className="w-full flex flex-col">
            {percents.map((percent, index) => (
              <RatingBar key={index} value={5 - index} percent={percent} />
            ))}
          </div>
        </div>

        {/* Reviews count below the row */}
        <span style={{ fontSize: "12px", color: GOOGLE_PLAY.textMuted }}>
          {reviewCount} {getPWAData("reviewsCountLabel")}
        </span>
      </div>
    </div>
  );
});

export default Reviews;
