import { memo, useEffect, useState, type ImgHTMLAttributes } from "react";

import { classNames } from "@/utils/classNames";
import { isValidImageUrl } from "@/helpers/isValidImageUrl";

interface SmartImageProps extends ImgHTMLAttributes<HTMLImageElement> {
  src: string | undefined;
  fallback?: string;
}

const SmartImage = memo(
  ({
    src,
    fallback = "/placeholder.webp",
    alt = "image",
    className = "",
    ...props
  }: SmartImageProps) => {
    const getInitialSource = () => (isValidImageUrl(src) ? src! : fallback);

    const [imageSource, setImageSource] = useState<string>(getInitialSource);
    const [isImageLoaded, setIsImageLoaded] = useState(false);

    useEffect(() => {
      setImageSource(isValidImageUrl(src) ? src! : fallback);
      setIsImageLoaded(false);
    }, [src, fallback]);

    const handleImageError = () => {
      if (imageSource !== fallback) {
        setImageSource(fallback);
      }
    };

    const handleImageLoad = () => {
      setIsImageLoaded(true);
    };

    return (
      <img
        {...props}
        src={imageSource}
        alt={alt}
        className={classNames(
          className,
          "transition-opacity duration-300",
          !isImageLoaded && imageSource !== fallback ? "opacity-0" : "opacity-100"
        )}
        onError={handleImageError}
        onLoad={handleImageLoad}
      />
    );
  }
);

SmartImage.displayName = "SmartImage";

export default SmartImage;
