import { memo, useState, useCallback } from "react";

import { BookmarkAddIcon, BookmarkCheckIcon } from "../ui";
import { classNames } from "@/utils/classNames";

const WishlistButton = memo(() => {
  const [isInWishlist, setIsInWishlist] = useState(false);

  const handleToggleWishlist = useCallback(() => {
    setIsInWishlist((previousState) => !previousState);
  }, []);

  const buttonLabel = isInWishlist ? "Remove from wishlist" : "Add to wishlist";

  return (
    <button
      aria-label={buttonLabel}
      onClick={handleToggleWishlist}
      className={classNames(
        "h-9 xl:h-11",
        "flex items-center shrink-0 gap-2",
        "text-sm font-medium text-emerald-700",
        "rounded-md outline-none px-3 py-2 cursor-pointer",
        "transition-colors hover:bg-emerald-50/50 active:bg-emerald-100/50"
      )}
    >
      {isInWishlist ? (
        <BookmarkCheckIcon size={20} className="shrink-0" />
      ) : (
        <BookmarkAddIcon size={20} className="shrink-0" />
      )}

      <span>{buttonLabel}</span>
    </button>
  );
});

WishlistButton.displayName = "WishlistButton";

export default WishlistButton;
