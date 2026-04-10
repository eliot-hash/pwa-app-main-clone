import { useState } from "react";
import { InfoIcon } from "./MaterialIcons";
import Modal from "./ui/Modal";

const RatingsVerifiedBadge = () => {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="flex items-center gap-1 text-[14px] text-zinc-500 shrink-0 cursor-pointer hover:text-zinc-700 transition-colors"
      >
        Ratings and reviews are verified
        <InfoIcon size={14} className="text-zinc-400" />
      </button>

      {open && (
        <Modal onClose={() => setOpen(false)} className="max-w-md px-8 py-7">
          <h3 className="text-lg font-semibold text-zinc-900 mb-4">About ratings and reviews</h3>
          <p className="text-sm text-zinc-600 leading-relaxed mb-8">
            Ratings are based on recent reviews from people in your region who use the same type
            of device that you use. Reviews are provided by people with a verified Google Account
            based on their experience with apps they have downloaded.
          </p>
          <div className="flex items-center justify-end gap-6">
            <span className="text-sm font-medium text-zinc-400 cursor-not-allowed select-none px-3 py-2">
              Learn more
            </span>
            <button
              onClick={() => setOpen(false)}
              className="text-sm font-medium text-emerald-600 rounded-lg px-3 py-2 -mr-3 hover:bg-[rgb(240,250,254)] cursor-pointer" /* GP.hoverBlue */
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
