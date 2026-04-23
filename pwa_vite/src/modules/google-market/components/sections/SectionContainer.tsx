import { GOOGLE_PLAY } from "../../constants";

import { memo, type ReactNode, type MouseEvent } from "react";

import { ArrowForwardIcon, IconButton } from "../ui";

interface SectionContainerProps {
  title: string;
  showArrow?: boolean;
  onArrowClick?: () => void;
  headerRight?: ReactNode;
  children: ReactNode;
  contentGap?: number;
  paddingTop?: number;
  paddingBottom?: number;
  className?: string;
}

const SectionContainer = memo(
  ({
    title,
    showArrow = false,
    onArrowClick,
    headerRight,
    children,
    contentGap = 16,
    paddingTop = 24,
    paddingBottom = 24,
    className = "",
  }: SectionContainerProps) => {
    const handleArrowClick = (event: MouseEvent<HTMLButtonElement>) => {
      event.stopPropagation();
      onArrowClick?.();
    };

    const sectionTitleId = `section-title-${title.replace(/\s+/g, "-").toLowerCase()}`;

    return (
      <section
        style={{ paddingTop, paddingBottom }}
        className={`w-full ${className}`}
        aria-labelledby={sectionTitleId}
      >
        <div className="flex items-center justify-between md:justify-start">
          <h2
            id={sectionTitleId}
            style={{ color: GOOGLE_PLAY.textDark }}
            className="text-[18px] md:text-[22px] font-medium tracking-tight"
          >
            {title}
          </h2>

          {showArrow && (
            <IconButton
              ariaLabel={`View more about ${title}`}
              onClick={handleArrowClick}
              className="ml-2"
            >
              <ArrowForwardIcon size={20} className="text-zinc-700" />
            </IconButton>
          )}

          {headerRight && (
            <div className="hidden md:flex items-center md:ml-auto">{headerRight}</div>
          )}
        </div>

        {headerRight && <div className="md:hidden mt-4">{headerRight}</div>}

        <div style={{ marginTop: contentGap }}>{children}</div>
      </section>
    );
  }
);

SectionContainer.displayName = "SectionContainer";

export default SectionContainer;
