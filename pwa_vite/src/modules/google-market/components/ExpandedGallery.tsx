import ReactDOM from "react-dom";
import { useRef, useEffect, useCallback, useState } from "react";
import { ArrowBackIcon, ChevronLeftIcon, ChevronRightIcon } from "./MaterialIcons";
import { classNames } from "../../../utils/classNames";

import SmartImage from "./SmartImage";

interface ExpandedGalleryProps {
  images: string[];
  selectedImage: string;
  onClose: () => void;
}

const ExpandedGallery = ({ images, selectedImage, onClose }: ExpandedGalleryProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [currentIndex, setCurrentIndex] = useState(() => {
    const i = images.indexOf(selectedImage);
    return i !== -1 ? i : 0;
  });

  useEffect(() => {
    const index = images.indexOf(selectedImage);
    if (containerRef.current && index !== -1) {
      const width = containerRef.current.offsetWidth;
      containerRef.current.scrollTo({ left: index * width });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = originalOverflow || "unset";
    };
  }, []);

  const handleScroll = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const index = Math.round(el.scrollLeft / el.offsetWidth);
    setCurrentIndex(Math.min(Math.max(index, 0), images.length - 1));
  }, [images.length]);

  const handleNext = useCallback(() => {
    containerRef.current?.scrollBy({ left: containerRef.current.offsetWidth, behavior: "smooth" });
  }, []);

  const handlePrev = useCallback(() => {
    containerRef.current?.scrollBy({ left: -containerRef.current.offsetWidth, behavior: "smooth" });
  }, []);

  const isFirst = currentIndex === 0;
  const isLast = currentIndex === images.length - 1;

  return ReactDOM.createPortal(
    <div className="fixed inset-0 z-[9999] flex flex-col bg-zinc-800/85">
      {/* Back button */}
      <button
        onClick={onClose}
        className="absolute top-5 left-5 z-10 p-2 cursor-pointer text-white hover:text-zinc-300 transition-colors"
      >
        <ArrowBackIcon size={28} className="text-white" />
      </button>

      {/* Slides */}
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="flex w-full h-full items-center overflow-x-auto snap-x snap-mandatory no-scrollbar"
      >
        {images.map((image, index) => (
          <div
            key={index}
            className="w-full h-full flex-shrink-0 flex items-center justify-center snap-center px-6 py-8 sm:px-16 sm:py-10"
          >
            <div className="relative h-full max-h-[611px] md:max-h-[790px] aspect-[9/16] bg-white overflow-hidden shadow-2xl">
              <SmartImage
                src={image}
                alt={`Screenshot ${index + 1}`}
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        ))}
      </div>

      {/* Navigation arrows */}
      {images.length > 1 && (
        <div className="absolute inset-x-3 top-1/2 -translate-y-1/2 flex justify-between pointer-events-none">
          <button
            onClick={handlePrev}
            className={classNames(
              "pointer-events-auto cursor-pointer",
              "w-12 h-12 flex items-center justify-center",
              "bg-white rounded-full shadow-lg",
              "hover:bg-zinc-100 transition-colors",
              isFirst ? "invisible" : "visible"
            )}
          >
            <ChevronLeftIcon size={22} className="text-zinc-700" />
          </button>

          <button
            onClick={handleNext}
            className={classNames(
              "pointer-events-auto cursor-pointer",
              "w-12 h-12 flex items-center justify-center",
              "bg-white rounded-full shadow-lg",
              "hover:bg-zinc-100 transition-colors",
              isLast ? "invisible" : "visible"
            )}
          >
            <ChevronRightIcon size={22} className="text-zinc-700" />
          </button>
        </div>
      )}
    </div>,
    document.body
  );
};

export default ExpandedGallery;
