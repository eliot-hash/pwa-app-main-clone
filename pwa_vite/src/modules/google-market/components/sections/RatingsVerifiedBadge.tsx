import { GOOGLE_PLAY } from "../../constants";

import { useState, memo, useCallback } from "react";

import { InfoIcon, Modal } from "../ui";

const RatingsVerifiedBadge = memo(() => {
  const [isModalOpen, setIsModalOpen] = useState(false);

  const toggleInformationModal = useCallback((isOpen: boolean) => {
    setIsModalOpen(isOpen);
  }, []);

  return (
    <>
      <button
        onClick={() => toggleInformationModal(true)}
        className="flex items-center gap-1.5 text-xs md:text-sm text-zinc-500 shrink-0 cursor-pointer transition-colors px-3 py-2 rounded-full hover:bg-zinc-100 active:bg-zinc-200"
        style={{ color: GOOGLE_PLAY.textMuted }}
        aria-label="Information about ratings and reviews verification"
      >
        <span>Ratings and reviews are verified</span>
        <InfoIcon size={14} className="opacity-80" />
      </button>

      {isModalOpen && (
        <Modal
          onClose={() => toggleInformationModal(false)}
          className="w-[90vw] md:w-[480px] p-6 rounded-2xl"
        >
          <div className="flex flex-col gap-4">
            <h3 className="text-lg font-medium" style={{ color: GOOGLE_PLAY.textDark }}>
              About ratings and reviews
            </h3>

            <p
              className="text-sm font-light leading-relaxed"
              style={{ color: GOOGLE_PLAY.textMuted }}
            >
              Ratings are based on recent reviews from people in your region who use the same type
              of device that you use. Reviews are provided by people with a verified Google Account
              based on their experience with apps they have downloaded.
            </p>

            <div className="flex justify-end items-center gap-2 mt-2">
              <button
                className="text-sm font-medium text-emerald-600 px-3 py-2 rounded-md hover:bg-zinc-50 active:bg-zinc-100 transition-colors"
                aria-label="Learn more about reviews"
              >
                Learn more
              </button>

              <button
                onClick={() => toggleInformationModal(false)}
                className="text-sm font-medium text-emerald-600 px-3 py-2 rounded-md hover:bg-zinc-50 active:bg-zinc-100 transition-colors cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
});

RatingsVerifiedBadge.displayName = "RatingsVerifiedBadge";

export default RatingsVerifiedBadge;
