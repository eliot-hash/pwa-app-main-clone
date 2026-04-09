import { memo, useState } from "react";

import { reviews } from "../constants";
import { classNames } from "../../../utils/classNames";
import { getPWAData } from "../../../helpers/getPWAData";

import Stars from "./comments/Stars";
import { formatCount } from "../../../helpers/numbersHelper";
import { PhoneAndroidIcon, LaptopIcon, TabletAndroidIcon } from "./MaterialIcons";

type DeviceTab = "Phone" | "Chromebook" | "Tablet";

const TABS: { id: DeviceTab; icon: React.ReactNode; width: number }[] = [
  { id: "Phone", icon: <PhoneAndroidIcon size={14} />, width: 104 },
  { id: "Chromebook", icon: <LaptopIcon size={14} />, width: 147 },
  { id: "Tablet", icon: <TabletAndroidIcon size={14} />, width: 101 },
];

const reviewCount = formatCount(Number(getPWAData("reviewsCount"))) || "0";

const Reviews = memo(() => {
  const [activeTab, setActiveTab] = useState<DeviceTab>("Phone");

  const { percentA, percentB, percentC, percentD, percentE } = reviews;
  const percents = [percentA, percentB, percentC, percentD, percentE];

  return (
    <div className="flex flex-col gap-5 mt-4">
      {/* Device filter tabs */}
      <div className="flex gap-2 flex-wrap">
        {TABS.map(({ id, icon, width }) => (
          <button
            key={id}
            onClick={() => setActiveTab(id)}
            style={{ width }}
            className={classNames(
              "flex items-center justify-center gap-1.5 py-1.5 rounded-full text-sm border transition-colors outline-none",
              activeTab === id
                ? "border-transparent bg-[rgb(230,243,239)] text-emerald-700 font-medium focus:bg-[rgb(189,199,196)]"
                : "border-zinc-300 text-zinc-600 hover:bg-[rgb(245,245,245)]"
            )}
          >
            {icon}
            {id}
          </button>
        ))}
      </div>

      {/* Rating number + bars */}
      <div className="w-full flex items-center gap-10">
        <div className="flex flex-col items-center shrink-0">
          <span className="text-6xl font-light text-[#202124]">{getPWAData("rating")}</span>
          <Stars size={14} className="gap-0.5" rating={Number(getPWAData("rating"))} gradient uid="rev" />
          <span className="font-light text-sm text-[#5C5C5C] mt-3">
            {reviewCount} {getPWAData("reviewsCountLabel")}
          </span>
        </div>

        <div className="w-full flex flex-col justify-end gap-3">
          {percents.map((percent, index) => (
            <div key={index} className="relative w-full h-2.5 rounded-full bg-[#D9D9D9]">
              <span
                className={classNames(
                  "absolute -left-4 top-1/2 -translate-y-1/2",
                  "text-xs text-[#5C5C5C]"
                )}
              >
                {5 - index}
              </span>
              <div
                className="h-full rounded-full bg-[#3B8562]"
                style={{ width: `${percent}%` }}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
});

export default Reviews;
