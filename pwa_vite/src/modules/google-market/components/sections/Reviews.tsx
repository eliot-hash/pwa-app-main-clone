import { type ReactNode, memo, useState, useCallback, useMemo } from "react";

import { reviews as reviewsData, GOOGLE_PLAY } from "../../constants";
import type { DeviceTab } from "../../types";
import { useMarketData } from "../../hooks";

import { classNames } from "@/utils/classNames";
import { formatCount } from "@/helpers/numbersHelper";

import { PhoneAndroidIcon, LaptopIcon, TabletAndroidIcon } from "../ui";
import { Stars } from "../comments";
import RatingBar from "./RatingBar";

interface ReviewTab {
  id: DeviceTab;
  icon: ReactNode;
  width: number;
}

const REVIEW_TABS: ReviewTab[] = [
  { id: "Phone", icon: <PhoneAndroidIcon size={14} />, width: 104 },
  { id: "Chromebook", icon: <LaptopIcon size={14} />, width: 147 },
  { id: "Tablet", icon: <TabletAndroidIcon size={14} />, width: 101 },
];

const Reviews = memo(() => {
  const { rating, reviewsCount, reviewsCountLabel } = useMarketData();
  const [activeTab, setActiveTab] = useState<DeviceTab>("Phone");

  const formattedReviewsCount = useMemo(() => {
    return `${formatCount(reviewsCount)} ${reviewsCountLabel}`;
  }, [reviewsCount, reviewsCountLabel]);

  const starDistributionPercentages = useMemo(() => {
    return [
      reviewsData.percentA,
      reviewsData.percentB,
      reviewsData.percentC,
      reviewsData.percentD,
      reviewsData.percentE,
    ];
  }, []);

  const handleTabClick = useCallback((tabId: string) => {
    setActiveTab(tabId as DeviceTab);
  }, []);

  return (
    <div className="flex flex-col gap-10">
      <div className="flex gap-2.5 flex-wrap">
        {REVIEW_TABS.map(({ id, icon, width }) => (
          <button
            key={id}
            aria-pressed={activeTab === id}
            onClick={() => handleTabClick(id)}
            style={{ width }}
            className={classNames(
              "flex items-center justify-center gap-1.5 py-1.5 rounded-full text-sm border transition-all outline-none",
              activeTab === id
                ? "border-transparent bg-emerald-50 text-emerald-700 font-medium"
                : "border-zinc-300 text-zinc-600 hover:bg-zinc-50 active:bg-zinc-100"
            )}
          >
            {icon}
            <span>{id}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-3">
        <div className="w-full flex items-center md:items-end gap-8 md:gap-12">
          <div className="flex flex-col items-center shrink-0">
            <span
              style={{ color: GOOGLE_PLAY.textDark }}
              className="text-5xl md:text-6xl font-normal leading-none"
            >
              {rating}
            </span>

            <Stars
              size={14}
              className="gap-0.5 mt-2"
              rating={Number(rating)}
              gradient
              uniqueId="reviews-main-rating-stars"
            />
          </div>

          <div className="flex-1 flex flex-col gap-0.5 max-w-sm md:max-w-none">
            {starDistributionPercentages.map((percentage, index) => (
              <RatingBar key={`${5 - index}-stars-row`} value={5 - index} percentage={percentage} />
            ))}
          </div>
        </div>

        <span className="text-xs font-light mt-1" style={{ color: GOOGLE_PLAY.textMuted }}>
          {formattedReviewsCount}
        </span>
      </div>
    </div>
  );
});

Reviews.displayName = "Reviews";

export default Reviews;
