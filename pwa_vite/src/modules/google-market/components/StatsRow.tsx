import { useState } from "react";
import { InfoIcon } from "./MaterialIcons";
import { GOOGLE_PLAY } from "../constants/colors";
import { SharpStar } from "./comments/Stars";
import { getPWAData } from "../../../helpers/getPWAData";
import { formatCount } from "../../../helpers/numbersHelper";
import StatsDivider from "./ui/StatsDivider";
import AgeRatingModal from "./AgeRatingModal";

const StatsRow = () => {
  const [ageModalOpen, setAgeModalOpen] = useState(false);

  const rating = getPWAData("rating");
  const reviewsCount = formatCount(getPWAData("reviewsCount"));
  const reviewsCountLabel = getPWAData("reviewsCountLabel");
  const installCount = formatCount(getPWAData("installCount"));
  const ageLimit = getPWAData("ageLimit");
  const ageLimitLabel = getPWAData("ageLimitLabel");

  return (
    <>
      <div className="flex items-stretch mt-4 md:mt-6">
        <div className="flex flex-col items-center gap-1 pr-4">
          <div className="h-7 flex items-center gap-0.5">
            <span style={{ fontSize: "14px", color: GOOGLE_PLAY.textDark, fontWeight: 400 }}>
              {rating}
            </span>
            <SharpStar size={14} filled className="text-zinc-800" />
          </div>
          <span className="text-xs text-zinc-500 whitespace-nowrap">
            {reviewsCount} {reviewsCountLabel}
          </span>
        </div>

        <StatsDivider />

        <div className="flex flex-col items-center gap-1 px-6">
          <div className="h-7 flex items-center">
            <span style={{ fontSize: "14px", color: GOOGLE_PLAY.textDark, fontWeight: 500 }}>
              {installCount}+
            </span>
          </div>
          <span className="text-xs text-zinc-500 whitespace-nowrap">Downloads</span>
        </div>

        <StatsDivider />

        <div className="flex flex-col items-center gap-1 pl-6 cursor-pointer group">
          <div className="h-7 flex items-center">
            <span
              className="inline-flex items-center justify-center border border-black rounded-[1px] leading-none tracking-tight overflow-hidden shrink-0"
              style={{
                fontSize: "13px",
                fontStretch: "condensed",
                width: "24px",
                height: "16px",
              }}
            >
              <span
                style={{
                  fontWeight: 900,
                  transform: "scaleY(1.1)",
                  display: "inline-block",
                  fontFamily: "'Product Sans', sans-serif",
                }}
              >
                {ageLimit}
              </span>
              <span
                style={{
                  fontWeight: 500,
                  transform: "scale(1.1) translateY(-1px)",
                  display: "inline-block",
                }}
              >
                {ageLimitLabel}
              </span>
            </span>
          </div>
          <span className="flex items-center gap-0.5 text-xs text-zinc-500 whitespace-nowrap">
            Rated for {ageLimit}
            {ageLimitLabel}
            <button onClick={() => setAgeModalOpen(true)} className="cursor-pointer leading-none">
              <InfoIcon size={12} style={{ color: GOOGLE_PLAY.textMuted }} />
            </button>
          </span>
        </div>
      </div>

      {ageModalOpen && <AgeRatingModal onClose={() => setAgeModalOpen(false)} />}
    </>
  );
};

export default StatsRow;
