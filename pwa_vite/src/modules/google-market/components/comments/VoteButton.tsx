import { classNames } from "../../../../utils/classNames";
import { GOOGLE_PLAY } from "../../constants/colors";

interface VoteButtonProps {
  label: string;
  width: number;
  selected: boolean;
  onClick: () => void;
}

const VoteButton = ({ label, width, selected, onClick }: VoteButtonProps) => (
  <button
    onClick={onClick}
    style={{ width, background: selected ? GOOGLE_PLAY.activeBg : undefined }}
    className={classNames(
      "h-[22px] rounded-full border text-[14px] font-light text-center transition-colors outline-none cursor-pointer",
      selected
        ? "border-transparent text-emerald-700"
        : "border-zinc-300 text-zinc-700 hover:bg-[rgb(245,245,245)]" /* GP.hoverGrey */
    )}
  >
    {label}
  </button>
);

export default VoteButton;
