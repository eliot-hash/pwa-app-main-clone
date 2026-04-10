import { ChevronLeft, ChevronRight } from "lucide-react";
import { classNames } from "../../../utils/classNames";

interface SliderNavArrowsProps {
  canScrollLeft: boolean;
  canScrollRight: boolean;
  onLeft: () => void;
  onRight: () => void;
}

const SliderNavArrows = ({ canScrollLeft, canScrollRight, onLeft, onRight }: SliderNavArrowsProps) => (
  <>
    <button
      onClick={onLeft}
      className={classNames(
        "absolute -left-7 top-1/2 -translate-y-1/2",
        "w-14 h-14 items-center justify-center rounded-full bg-white shadow-xl z-10",
        "hover:bg-gray-50 transition-colors cursor-pointer",
        canScrollLeft ? "hidden lg:flex" : "hidden"
      )}
    >
      <ChevronLeft size={28} />
    </button>
    <button
      onClick={onRight}
      className={classNames(
        "absolute -right-7 top-1/2 -translate-y-1/2",
        "w-14 h-14 items-center justify-center rounded-full bg-white shadow-xl z-10",
        "hover:bg-gray-50 transition-colors cursor-pointer",
        canScrollRight ? "hidden lg:flex" : "hidden"
      )}
    >
      <ChevronRight size={28} />
    </button>
  </>
);

export default SliderNavArrows;
