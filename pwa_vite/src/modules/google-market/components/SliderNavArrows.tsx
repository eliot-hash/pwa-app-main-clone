import { ChevronLeftIcon, ChevronRightIcon } from "./MaterialIcons";
import { classNames } from "../../../utils/classNames";
import { GOOGLE_PLAY } from "../constants/colors";

interface SliderNavArrowsProps {
  canScrollLeft: boolean;
  canScrollRight: boolean;
  onLeft: () => void;
  onRight: () => void;
}

const btnClass = classNames(
  "absolute top-1/2 -translate-y-1/2",
  "w-14 h-14 items-center justify-center rounded-full bg-white",
  "shadow-[0_1px_12px_rgba(0,0,0,0.16)]",
  "hover:bg-gray-50 transition-colors cursor-pointer"
);

const SliderNavArrows = ({ canScrollLeft, canScrollRight, onLeft, onRight }: SliderNavArrowsProps) => (
  <>
    <button
      onClick={onLeft}
      className={classNames(btnClass, "-left-7", canScrollLeft ? "hidden lg:flex" : "hidden")}
    >
      <ChevronLeftIcon size={24} style={{ color: GOOGLE_PLAY.textMuted }} />
    </button>
    <button
      onClick={onRight}
      className={classNames(btnClass, "-right-7", canScrollRight ? "hidden lg:flex" : "hidden")}
    >
      <ChevronRightIcon size={24} style={{ color: GOOGLE_PLAY.textMuted }} />
    </button>
  </>
);

export default SliderNavArrows;
