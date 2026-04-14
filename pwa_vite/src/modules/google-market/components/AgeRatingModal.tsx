import Modal from "./ui/Modal";
import { getPWAData } from "../../../helpers/getPWAData";
import { GOOGLE_PLAY } from "../constants/colors";
import type { AgeRatingModalProps } from "../types/components";

const AgeRatingModal = ({ onClose }: AgeRatingModalProps) => {
  const ageLimit = getPWAData("ageLimit");
  const ageLimitLabel = getPWAData("ageLimitLabel");

  return (
    <Modal onClose={onClose} className="w-[398px] md:w-[480px] h-[206px] pt-6 px-6 pb-[18px] flex flex-col">
      <div className="flex items-center gap-[18px] mb-5">
        <span className="w-[56px] h-[40px] relative inline-block border-[2px] border-zinc-800 rounded-[3px] shrink-0 overflow-hidden">
          <span
            className="absolute inset-0 flex items-center justify-center leading-none"
            style={{ left: "6px" }}
          >
            <span
              style={{
                fontWeight: 700,
                transform: "scale(1.5, 1.7)",
                display: "inline-block",
                fontSize: "22px",
                fontFamily: "'Product Sans', sans-serif",
              }}
            >
              {ageLimit}
            </span>
            <span
              style={{
                fontWeight: 800,
                fontSize: "22px",
                marginLeft: "4px",
                transform: "scale(1.1) translateY(-2px)",
                display: "inline-block",
              }}
            >
              {ageLimitLabel}
            </span>
          </span>
        </span>
        <span className="text-zinc-800" style={{ fontSize: "22px", fontWeight: 400 }}>
          Rated for {ageLimit}
          {ageLimitLabel}
        </span>
      </div>

      <div className="flex flex-col gap-[18px] flex-1">
        <p style={{ fontSize: "14px", color: GOOGLE_PLAY.textMuted, fontWeight: 400 }}>
          Parental guidance required
        </p>
        <p style={{ fontSize: "14px", color: GOOGLE_PLAY.textMuted, fontWeight: 400 }}>
          In-app purchases
        </p>
      </div>

      <div className="flex items-center justify-end gap-1">
        <span className="text-sm font-medium text-emerald-600 rounded-md select-none px-3 py-2 hover:bg-[rgb(247,250,254)]">
          Learn more
        </span>
        <button
          onClick={onClose}
          className="text-sm font-medium text-emerald-600 rounded-md px-3 py-2 -mr-3 hover:bg-[rgb(247,250,254)] cursor-pointer"
        >
          Got it
        </button>
      </div>
    </Modal>
  );
};

export default AgeRatingModal;
