import { memo, useRef, useEffect, useState } from "react";

import SmartImage from "./SmartImage";
import SliderNavArrows from "./SliderNavArrows";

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
            style={{
              borderRadius: "8px",
              boxShadow: "0 1px 2px 0 rgba(60,64,67,.3),0 1px 3px 1px rgba(60,64,67,.15)",
              minWidth: "92px",
            }}
            className="relative w-[114px] md:w-[166px] aspect-[9/16] flex-shrink-0 overflow-hidden cursor-pointer bg-zinc-100"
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
        <SliderNavArrows
          canScrollLeft={canScrollLeft}
          canScrollRight={canScrollRight}
          onLeft={() => handleScroll("left")}
          onRight={() => handleScroll("right")}
        />
      )}
    </div>
  );
});

export default ImageSlider;
