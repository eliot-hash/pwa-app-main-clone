import { GOOGLE_PLAY } from "../../constants";

import { memo } from "react";
import { useMarketData } from "../../hooks";

import { Modal } from "../ui";

interface AgeRatingModalProps {
  onClose: () => void;
}

const AgeRatingModal = memo(({ onClose }: AgeRatingModalProps) => {
  const { ageLimit, ageLimitLabel } = useMarketData();

  return (
    <Modal onClose={onClose} className="w-[90vw] md:w-[480px] p-6 rounded-2xl flex flex-col gap-6">
      <div className="flex items-center gap-5">
        <div className="w-14 h-10 border-2 border-zinc-900 rounded-[4px] flex items-center justify-center shrink-0">
          <div className="flex items-baseline translate-x-0.5">
            <span
              style={{
                fontWeight: 700,
                fontSize: "24px",
                fontFamily: "inherit",
              }}
              className="scale-y-125"
            >
              {ageLimit}
            </span>

            <span
              style={{
                fontWeight: 900,
                fontSize: "20px",
                marginLeft: "2px",
              }}
              className="translate-y-[-2px]"
            >
              {ageLimitLabel}
            </span>
          </div>
        </div>

        <h3 className="text-zinc-900 text-2xl font-normal">
          Rated for {ageLimit}
          {ageLimitLabel}
        </h3>
      </div>

      <div className="flex flex-col gap-4 flex-1">
        <p className="text-sm font-normal" style={{ color: GOOGLE_PLAY.textMuted }}>
          Parental guidance recommended
        </p>

        <p className="text-sm font-normal" style={{ color: GOOGLE_PLAY.textMuted }}>
          In-app purchases
        </p>
      </div>

      <div className="flex items-center justify-end gap-2 mt-2">
        <button
          className="text-sm font-medium text-emerald-700 rounded-md px-3 py-2 hover:bg-zinc-50 active:bg-zinc-100 transition-colors"
          aria-label="Learn more about content ratings"
        >
          Learn more
        </button>

        <button
          onClick={onClose}
          className="text-sm font-medium text-emerald-700 rounded-md px-3 py-2 hover:bg-zinc-50 active:bg-zinc-100 transition-colors cursor-pointer"
        >
          Got it
        </button>
      </div>
    </Modal>
  );
});

AgeRatingModal.displayName = "AgeRatingModal";

export default AgeRatingModal;
