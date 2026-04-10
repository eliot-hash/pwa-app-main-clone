import Modal from "./ui/Modal";
import { getPWAData } from "../../../helpers/getPWAData";

interface AgeRatingModalProps {
  onClose: () => void;
}

const AgeRatingModal = ({ onClose }: AgeRatingModalProps) => {
  const ageLimit = getPWAData("ageLimit");
  const ageLimitLabel = getPWAData("ageLimitLabel");

  return (
    <Modal onClose={onClose} className="max-w-md px-8 py-7">
      {/* Header */}
      <div className="flex items-center gap-3 mb-4">
        <span className="text-2xl font-bold border-2 border-zinc-800 px-0.5 py-0.4 rounded-sm leading-none">
          {ageLimit}
          {ageLimitLabel}
        </span>
        <span className="text-xl font-light text-zinc-800">
          Rated for {ageLimit}
          {ageLimitLabel}
        </span>
      </div>

      {/* Body */}
      <p className="text-zinc-600 font-light text-sm mb-2">Parental guidance required</p>
      <p className="text-zinc-600 font-light text-sm mb-8">In-app purchases</p>

      {/* Actions */}
      <div className="flex items-center justify-end gap-6">
        <span className="text-sm font-medium text-zinc-400 cursor-not-allowed select-none px-3 py-2">
          Learn more
        </span>
        <button
          onClick={onClose}
          className="text-sm font-medium text-emerald-600 rounded-lg px-3 py-2 -mr-3 hover:bg-[rgb(240,250,254)] cursor-pointer"
        >
          Close
        </button>
      </div>
    </Modal>
  );
};

export default AgeRatingModal;
