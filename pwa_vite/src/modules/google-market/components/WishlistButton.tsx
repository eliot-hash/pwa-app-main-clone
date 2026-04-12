import { useState } from "react";
import { BookmarkAddIcon, BookmarkCheckIcon } from "./MaterialIcons";
import { GOOGLE_PLAY } from "../constants/colors";

const WishlistButton = () => {
  const [inWishlist, setInWishlist] = useState(false);

  return (
    <button
      aria-label={inWishlist ? "Remove from wishlist" : "Add to wishlist"}
      onClick={() => setInWishlist((v) => !v)}
      className="flex items-center gap-2 text-sm font-medium cursor-pointer transition-colors text-emerald-600 rounded-md px-3 py-2 hover:bg-[rgb(240,250,254)] shrink-0" /* GP.hoverBlue */
    >
      {inWishlist ? (
        <BookmarkCheckIcon size={24} className="shrink-0" />
      ) : (
        <BookmarkAddIcon size={24} className="shrink-0" />
      )}
      {inWishlist ? "Remove from wishlist" : "Add to wishlist"}
    </button>
  );
};

export default WishlistButton;
