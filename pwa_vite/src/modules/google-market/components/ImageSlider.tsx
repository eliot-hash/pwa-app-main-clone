import { memo, useRef, useEffect, useState, Fragment } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import SmartImage from "./SmartImage";
import { classNames } from "../../../utils/classNames";

interface ImageSliderProps {
  variant?: "google" | "apple";
  images: string[];
  onSelectImage: (image: string) => void;
}

const ImageSlider = memo(({ variant = "google", images, onSelectImage }: ImageSliderProps) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(images.length > 1);

  const updateScrollState = () => {
    const el = scrollRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanScrollLeft(scrollLeft > 1);
    // Only update right state when content is actually wider than the container
    // (avoids resetting to false before images have loaded)
    if (scrollWidth > clientWidth + 1) {
      setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 1);
    }
  };

  useEffect(() => {
    updateScrollState();
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(updateScrollState);
    ro.observe(el);
    return () => ro.disconnect();
  }, [images]);

  const handleScroll = (direction: "left" | "right") => {
    if (scrollRef.current) {
      const amount = direction === "left" ? -300 : 300;
      scrollRef.current.scrollBy({ left: amount, behavior: "smooth" });
    }
  };

  return (
    <div className="relative w-full">
      <div
        ref={scrollRef}
        onScroll={updateScrollState}
        className="flex overflow-x-auto no-scrollbar gap-3 px-0.5"
      >
        {images.map((image, index) => (
          <div
            key={index}
            onClick={() => onSelectImage(image)}
            className="relative w-[114px] md:w-[166px] aspect-[9/16] flex-shrink-0 rounded-2xl overflow-hidden shadow-md cursor-pointer bg-zinc-100"
          >
            <SmartImage
              src={image}
              alt={`Screenshot ${index}`}
              loading="lazy"
              className="w-full h-full object-cover"
            />
          </div>
        ))}
      </div>

      {variant === "google" && (
        <Fragment>
          <button
            onClick={() => handleScroll("left")}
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
            onClick={() => handleScroll("right")}
            className={classNames(
              "absolute -right-7 top-1/2 -translate-y-1/2",
              "w-14 h-14 items-center justify-center rounded-full bg-white shadow-xl z-10",
              "hover:bg-gray-50 transition-colors cursor-pointer",
              canScrollRight ? "hidden lg:flex" : "hidden"
            )}
          >
            <ChevronRight size={28} />
          </button>
        </Fragment>
      )}
    </div>
  );
});

export default ImageSlider;
