import { type ReactNode } from "react";
import { GOOGLE_PLAY } from "../../constants/colors";

interface CircleBtnProps {
  onClick: () => void;
  children: ReactNode;
  className?: string;
}

const CircleBtn = ({ onClick, children, className = "" }: CircleBtnProps) => (
  <button
    onClick={onClick}
    className={`w-12 h-12 flex items-center justify-center rounded-full hover:bg-[rgb(245,245,245)] transition-colors cursor-pointer shrink-0 ${className}`} /* GP.hoverGrey */
  >
    {children}
  </button>
);

export default CircleBtn;
