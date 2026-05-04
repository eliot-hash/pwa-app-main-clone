import { memo, useState, useCallback } from "react";

import { BookmarkAddIcon, BookmarkCheckIcon } from "../ui";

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
      className="flex items-center gap-2 text-sm font-medium cursor-pointer transition-colors text-emerald-700 rounded-md px-3 py-2 hover:bg-emerald-50/50 active:bg-emerald-100/50 shrink-0 outline-none"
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
