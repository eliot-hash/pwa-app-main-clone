import { memo, useRef, useEffect, useState, useCallback } from "react";

import { SmartImage } from "../ui";
import SliderNavigationArrows from "./SliderNavigationArrows";

interface ImageSliderProps {
  variant?: "google" | "apple";
  images: string[];
  onSelectImage: (image: string) => void;
}

const ImageSlider = memo(({ variant = "google", images = [], onSelectImage }: ImageSliderProps) => {
  const scrollContainerReference = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(images.length > 1);

  const updateScrollState = useCallback(() => {
    const element = scrollContainerReference.current;
    if (!element) return;

    const { scrollLeft, scrollWidth, clientWidth } = element;
    setCanScrollLeft(scrollLeft > 5);
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 5);
  }, []);

  useEffect(() => {
    updateScrollState();
    const element = scrollContainerReference.current;
    if (!element) return;

    const resizeObserver = new ResizeObserver(updateScrollState);
    resizeObserver.observe(element);

    return () => resizeObserver.disconnect();
  }, [images, updateScrollState]);

  const handleScroll = useCallback((direction: "left" | "right") => {
    const element = scrollContainerReference.current;

    if (element) {
      const scrollAmount = element.clientWidth * 0.8;
      const finalAmount = direction === "left" ? -scrollAmount : scrollAmount;
      element.scrollBy({ left: finalAmount, behavior: "smooth" });
    }
  }, []);

  if (images.length === 0) {
    return (
      <div className="w-full aspect-[9/16] bg-zinc-50 rounded-lg flex items-center justify-center text-zinc-400">
        No screenshots available
      </div>
    );
  }

  return (
    <div className="relative w-full group">
      <div
        ref={scrollContainerReference}
        onScroll={updateScrollState}
        className="flex overflow-x-auto no-scrollbar gap-3 px-0.5 py-1"
        style={{ scrollSnapType: "x proximity" }}
      >
        {images.map((image, index) => (
          <div
            key={`screenshot-${index}`}
            onClick={() => onSelectImage(image)}
            style={{
              borderRadius: "8px",
              boxShadow: "0 1px 2px 0 rgba(60,64,67,.3), 0 1px 3px 1px rgba(60,64,67,.15)",
              minWidth: "92px",
              scrollSnapAlign: "start",
            }}
            className="relative w-[114px] md:w-[166px] aspect-[9/16] flex-shrink-0 overflow-hidden cursor-pointer bg-zinc-100 transition-transform active:scale-95"
          >
            <SmartImage
              src={image}
              alt={`Screenshot ${index + 1}`}
              loading="lazy"
              className="w-full h-full object-cover"
            />
          </div>
        ))}
      </div>

      {variant === "google" && images.length > 1 && (
        <SliderNavigationArrows
          canScrollLeft={canScrollLeft}
          canScrollRight={canScrollRight}
          onLeft={() => handleScroll("left")}
          onRight={() => handleScroll("right")}
        />
      )}
    </div>
  );
});

ImageSlider.displayName = "ImageSlider";

export default ImageSlider;
