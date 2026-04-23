import { useRef, useEffect, useCallback, useState, memo } from "react";
import ReactDOM from "react-dom";
import { classNames } from "@/utils/classNames";

import { ArrowBackIcon, ChevronLeftIcon, ChevronRightIcon, SmartImage } from "../ui";

interface ExpandedGalleryProps {
  images: string[];
  selectedImage: string;
  onClose: () => void;
}

/**
 * Full-screen gallery view for screenshots with swipe support and navigation arrows.
 */
const ExpandedGallery = memo(({ images, selectedImage, onClose }: ExpandedGalleryProps) => {
  const scrollContainerReference = useRef<HTMLDivElement>(null);

  const [currentImageIndex, setCurrentImageIndex] = useState(() => {
    const foundIndex = images.indexOf(selectedImage);
    return foundIndex !== -1 ? foundIndex : 0;
  });

  // Initial scroll to the selected image
  useEffect(() => {
    const foundIndex = images.indexOf(selectedImage);
    const containerElement = scrollContainerReference.current;

    if (containerElement && foundIndex !== -1) {
      const containerWidth = containerElement.offsetWidth;
      containerElement.scrollTo({ left: foundIndex * containerWidth });
    }
  }, [images, selectedImage]);

  // Lock body scroll
  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = originalOverflow || "unset";
    };
  }, []);

  const handleScroll = useCallback(() => {
    const containerElement = scrollContainerReference.current;
    if (!containerElement) return;

    const calculatedIndex = Math.round(containerElement.scrollLeft / containerElement.offsetWidth);
    setCurrentImageIndex(Math.min(Math.max(calculatedIndex, 0), images.length - 1));
  }, [images.length]);

  const handleNextImage = useCallback(() => {
    const containerElement = scrollContainerReference.current;

    if (containerElement) {
      containerElement.scrollBy({ left: containerElement.offsetWidth, behavior: "smooth" });
    }
  }, []);

  const handlePreviousImage = useCallback(() => {
    const containerElement = scrollContainerReference.current;

    if (containerElement) {
      containerElement.scrollBy({ left: -containerElement.offsetWidth, behavior: "smooth" });
    }
  }, []);

  const isFirstImage = currentImageIndex === 0;
  const isLastImage = currentImageIndex === images.length - 1;

  return ReactDOM.createPortal(
    <div className="fixed inset-0 z-[9999] flex flex-col bg-zinc-900/90 animate-in fade-in duration-300">
      <button
        onClick={onClose}
        aria-label="Close gallery"
        className="absolute top-5 left-5 z-20 p-3 cursor-pointer text-white hover:bg-white/10 rounded-full transition-colors outline-none"
      >
        <ArrowBackIcon size={28} className="text-white" />
      </button>

      <div
        ref={scrollContainerReference}
        onScroll={handleScroll}
        className="flex w-full h-full items-center overflow-x-auto snap-x snap-mandatory no-scrollbar"
      >
        {images.map((image, index) => (
          <div
            key={`expanded-screenshot-${index}`}
            className="w-full h-full flex-shrink-0 flex items-center justify-center snap-center px-4 py-12 md:px-16 md:py-16"
          >
            <div className="relative h-full max-h-[80vh] aspect-[9/16] bg-white overflow-hidden shadow-2xl rounded-lg">
              <SmartImage
                src={image}
                alt={`Screenshot ${index + 1}`}
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        ))}
      </div>

      {images.length > 1 && (
        <div className="absolute inset-x-4 top-1/2 -translate-y-1/2 flex justify-between pointer-events-none">
          <button
            onClick={handlePreviousImage}
            aria-label="Previous screenshot"
            className={classNames(
              "pointer-events-auto cursor-pointer",
              "w-12 h-12 flex items-center justify-center",
              "bg-white rounded-full shadow-xl",
              "hover:bg-zinc-100 active:bg-zinc-200 transition-colors outline-none",
              isFirstImage ? "invisible opacity-0" : "visible opacity-100"
            )}
          >
            <ChevronLeftIcon size={22} className="text-zinc-800" />
          </button>

          <button
            onClick={handleNextImage}
            aria-label="Next screenshot"
            className={classNames(
              "pointer-events-auto cursor-pointer",
              "w-12 h-12 flex items-center justify-center",
              "bg-white rounded-full shadow-xl",
              "hover:bg-zinc-100 active:bg-zinc-200 transition-colors outline-none",
              isLastImage ? "invisible opacity-0" : "visible opacity-100"
            )}
          >
            <ChevronRightIcon size={22} className="text-zinc-800" />
          </button>
        </div>
      )}
    </div>,
    document.body
  );
});

ExpandedGallery.displayName = "ExpandedGallery";

export default ExpandedGallery;
