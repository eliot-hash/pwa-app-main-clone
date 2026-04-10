import { classNames } from "../../../../utils/classNames";

interface VoteButtonProps {
  label: string;
  width: number;
  selected: boolean;
  onClick: () => void;
}

const VoteButton = ({ label, width, selected, onClick }: VoteButtonProps) => (
  <button
    onClick={onClick}
    style={{ width }}
    className={classNames(
      "h-[22px] rounded-full border text-sm font-light text-center transition-colors outline-none cursor-pointer",
      selected
        ? "border-transparent bg-[rgb(230,243,239)] text-emerald-700 focus:bg-[rgb(189,199,196)]"
        : "border-zinc-300 text-zinc-700 hover:bg-[rgb(245,245,245)]"
    )}
  >
    {label}
  </button>
);

export default VoteButton;
