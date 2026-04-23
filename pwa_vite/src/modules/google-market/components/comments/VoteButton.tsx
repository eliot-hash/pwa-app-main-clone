import { memo } from "react";
import { classNames } from "@/utils/classNames";

interface VoteButtonProps {
  label: string;
  width: number;
  isSelected: boolean;
  onClick: () => void;
}

const VoteButton = memo(({ label, width, isSelected, onClick }: VoteButtonProps) => (
  <button
    aria-pressed={isSelected}
    onClick={onClick}
    style={{ width, background: isSelected ? "rgb(230, 243, 239)" : undefined }}
    className={classNames(
      "h-[22px] rounded-full border text-[14px] font-normal text-center transition-all outline-none cursor-pointer leading-none",
      isSelected
        ? "border-transparent text-emerald-700 font-medium"
        : "border-zinc-300 text-zinc-600 hover:bg-zinc-50 active:bg-zinc-100"
    )}
  >
    {label}
  </button>
));

VoteButton.displayName = "VoteButton";

export default VoteButton;
