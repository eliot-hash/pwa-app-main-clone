import { useState } from "react";
import { InfoIcon } from "./MaterialIcons";
import Modal from "./ui/Modal";
import { GOOGLE_PLAY } from "../constants/colors";

const RatingsVerifiedBadge = () => {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="flex items-center gap-1 text-[12px] md:text-[14px] text-zinc-500 shrink-0 cursor-pointer transition-colors h-12 px-2 py-0 rounded-lg hover:bg-[rgb(249,249,249)]"
        style={{ color: GOOGLE_PLAY.textMuted, fontWeight: 400 }}
      >
        Ratings and reviews are verified
        <InfoIcon size={14} style={{ color: GOOGLE_PLAY.textMuted }} />
      </button>

      {open && (
        <Modal
          onClose={() => setOpen(false)}
          className="w-[398px] h-[240px] md:w-[480px] md:h-[220px] p-[24px_24px_18px_24px]"
        >
          <h3 className="text-base font-medium mb-4" style={{ color: GOOGLE_PLAY.textDark }}>
            About ratings and reviews
          </h3>
          <p
            className="text-sm leading-relaxed mb-[10px]"
            style={{ color: GOOGLE_PLAY.textMuted, fontWeight: 300, lineHeight: 1.5 }}
          >
            Ratings are based on recent reviews from people in your region who use the same type of
            device that you use. Reviews are provided by people with a verified Google Account based
            on their experience with apps they have downloaded.
          </p>
          <div className="flex justify-end items-center h-12 mr-4">
            <span className="flex items-center text-sm font-medium text-emerald-600 rounded-md px-3 py-2 md:hover:bg-[rgb(247,250,254)]">
              Learn more
            </span>

            <button
              onClick={() => setOpen(false)}
              className="flex items-center text-sm font-medium text-emerald-600 rounded-md px-3 py-2 -mr-3 md:hover:bg-[rgb(247,250,254)] cursor-pointer"
            >
              Got it
            </button>
          </div>
        </Modal>
      )}
    </>
  );
};

export default RatingsVerifiedBadge;
