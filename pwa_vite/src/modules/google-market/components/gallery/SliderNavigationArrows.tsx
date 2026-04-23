import { GOOGLE_PLAY } from "../../constants";

import { memo } from "react";
import { classNames } from "@/utils/classNames";

import { ChevronLeftIcon, ChevronRightIcon } from "../ui";

interface SliderNavigationArrowsProps {
  canScrollLeft: boolean;
  canScrollRight: boolean;
  onLeft: () => void;
  onRight: () => void;
}

const NAVIGATION_BUTTON_BASE_CLASS = classNames(
  "absolute top-1/2 -translate-y-1/2",
  "w-14 h-14 items-center justify-center rounded-full bg-white",
  "shadow-[0_1px_12px_rgba(0,0,0,0.16)]",
  "hover:bg-gray-50 active:bg-gray-100 transition-all cursor-pointer z-10"
);

const SliderNavigationArrows = memo(
  ({ canScrollLeft, canScrollRight, onLeft, onRight }: SliderNavigationArrowsProps) => (
    <>
      <button
        onClick={onLeft}
        aria-label="Scroll screenshots left"
        className={classNames(
          NAVIGATION_BUTTON_BASE_CLASS,
          "-left-7",
          canScrollLeft ? "hidden lg:flex" : "hidden"
        )}
      >
        <ChevronLeftIcon size={24} style={{ color: GOOGLE_PLAY.textMuted }} />
      </button>

      <button
        onClick={onRight}
        aria-label="Scroll screenshots right"
        className={classNames(
          NAVIGATION_BUTTON_BASE_CLASS,
          "-right-7",
          canScrollRight ? "hidden lg:flex" : "hidden"
        )}
      >
        <ChevronRightIcon size={24} style={{ color: GOOGLE_PLAY.textMuted }} />
      </button>
    </>
  )
);

SliderNavigationArrows.displayName = "SliderNavigationArrows";

export default SliderNavigationArrows;
