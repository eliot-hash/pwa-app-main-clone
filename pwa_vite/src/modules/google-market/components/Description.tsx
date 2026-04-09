import { useState } from "react";
import { Info } from "lucide-react";
import { DevicesIcon, BookmarkAddIcon, BookmarkCheckIcon } from "./MaterialIcons";
import { SharpStar } from "./comments/Stars";

import { classNames } from "../../../utils/classNames";
import { getPWAData } from "../../../helpers/getPWAData";

import CircularProgress from "./CircularProgress";
import SmartImage from "./SmartImage";
import PWAInstallContainer from "../../pwa-installation/components/PWAInstallContainer";
import { usePWAInstallContext } from "../../pwa-installation/context/PWAInstallContext";
import { formatCount } from "../../../helpers/numbersHelper";

const Description = () => {
  const { isInstalling } = usePWAInstallContext();
  const [ageModalOpen, setAgeModalOpen] = useState(false);
  const [inWishlist, setInWishlist] = useState(false);
  const scale = isInstalling ? 0.5 : 1;

  const rating = getPWAData("rating");
  const reviewsCount = formatCount(getPWAData("reviewsCount"));
  const reviewsCountLabel = getPWAData("reviewsCountLabel");
  const installCount = formatCount(getPWAData("installCount"));
  const ageLimit = getPWAData("ageLimit");
  const ageLimitLabel = getPWAData("ageLimitLabel");
  const author = getPWAData("author");
  const adsText = getPWAData("adsText");

  return (
    <div className="w-full">

      {/* ── MOBILE logo + name row ── */}
      <div className="flex gap-4 md:hidden mb-4">
        <div className="w-[72px] h-[72px] shrink-0 bg-white border border-zinc-200 rounded-2xl overflow-hidden relative">
          {isInstalling && <CircularProgress />}
          <SmartImage
            src={getPWAData("iconUrl")}
            alt={getPWAData("name")}
            width={72}
            height={72}
            loading="eager"
            fetchPriority="high"
            style={{ transform: `scale(${scale})` }}
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full h-full object-cover"
          />
        </div>
        <div className="flex flex-col justify-center min-w-0">
          <h1 className="text-xl font-bold leading-tight text-zinc-900 truncate">
            {getPWAData("name")}
          </h1>
          <p className="text-sm font-medium text-emerald-600">{author}</p>
          <p className="text-xs text-zinc-500">
            {adsText}{adsText ? " · " : ""}In-app purchases
          </p>
        </div>
      </div>

      {/* ── DESKTOP text column ── */}
      <div className="hidden md:block max-w-[860px]">
        <h1 className="text-[clamp(2.5rem,6vw,4.5rem)] font-bold leading-tight text-zinc-900">
          {getPWAData("name")}
        </h1>
        <p className="mt-2 text-sm font-medium text-emerald-600 hover:underline cursor-pointer">
          {author}
        </p>
        <p className="mt-0.5 text-sm text-zinc-500">
          {adsText}{adsText ? " · " : ""}In-app purchases
        </p>
      </div>

      {/* ── Stats row (both) ── */}
      <div className="flex items-stretch mt-4 md:mt-6">
        <div className="flex flex-col items-center gap-1 pr-4">
          <div className="h-7 flex items-center gap-0.5">
            <span className="text-base font-semibold text-zinc-900">{rating}</span>
            <SharpStar size={14} filled className="text-zinc-800" />
          </div>
          <span className="text-xs text-zinc-500 whitespace-nowrap">
            {reviewsCount} {reviewsCountLabel}
          </span>
        </div>

        <Divider />

        <div className="flex flex-col items-center gap-1 px-6">
          <div className="h-7 flex items-center">
            <span className="text-base font-medium text-zinc-900">{installCount}+</span>
          </div>
          <span className="text-xs text-zinc-500 whitespace-nowrap">Downloads</span>
        </div>

        <Divider />

        <div className="flex flex-col items-center gap-1 pl-6 cursor-pointer group">
          <div className="h-7 flex items-center">
            <span
              className="inline-flex items-center justify-center w-[22px] h-[16px] border border-zinc-800 rounded-[1px] leading-none"
              style={{ fontSize: "11px", fontWeight: 900, fontStretch: "condensed", letterSpacing: "-0.03em" }}
            >
              {ageLimit}{ageLimitLabel}
            </span>
          </div>
          <span className="flex items-center gap-0.5 text-xs text-zinc-500 whitespace-nowrap">
            Rated for {ageLimit}{ageLimitLabel}
            <Info size={12} className="text-zinc-400" onClick={() => setAgeModalOpen(true)} />
          </span>
        </div>
      </div>

      {/* ── Install button: full-width mobile, inline desktop ── */}
      <div className="mt-5">
        <PWAInstallContainer />
      </div>

      {/* ── Wishlist row ── */}
      <div className="flex items-center justify-center md:justify-start gap-6 mt-3">
        <button
          aria-label={inWishlist ? "Remove from wishlist" : "Add to wishlist"}
          onClick={() => setInWishlist((v) => !v)}
          className="flex items-center gap-2 text-sm font-medium cursor-pointer transition-colors text-emerald-600 rounded-md px-3 py-2 hover:bg-[rgb(240,250,254)]"
        >
          {inWishlist ? (
            <BookmarkCheckIcon size={24} className="shrink-0" />
          ) : (
            <BookmarkAddIcon size={24} className="shrink-0" />
          )}
          {inWishlist ? "Remove from wishlist" : "Add to wishlist"}
        </button>
      </div>

      {/* ── Device notice ── */}
      <div className="flex items-center gap-1.5 mt-3">
        <DevicesIcon size={16} className="text-zinc-400 shrink-0" />
        <span className="text-xs text-zinc-500">You don't have any devices.</span>
      </div>

      {/* Age rating modal */}
      {ageModalOpen && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/40"
          onClick={() => setAgeModalOpen(false)}
        >
          <div
            className="bg-white rounded-lg shadow-2xl w-full max-w-md mx-4 px-8 py-7"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center gap-3 mb-4">
              <span className="text-2xl font-bold border-2 border-zinc-800 px-0.5 py-0.4 rounded-sm leading-none">
                {ageLimit}
                {ageLimitLabel}
              </span>
              <span className="text-xl font-light text-zinc-800">
                Rated for {ageLimit}
                {ageLimitLabel}
              </span>
            </div>

            {/* Body */}
            <p className="text-zinc-600 font-light text-sm mb-2">Parental guidance required</p>
            <p className="text-zinc-600 font-light text-sm mb-8">In-app purchases</p>

            {/* Actions */}
            <div className="flex items-center justify-end gap-6">
              <span className="text-sm font-medium text-zinc-400 cursor-not-allowed select-none px-3 py-2">
                Learn more
              </span>
              <button
                onClick={() => setAgeModalOpen(false)}
                className="text-sm font-medium text-emerald-600 rounded-lg px-3 py-2 -mr-3 hover:bg-[rgb(240,250,254)] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* App icon — absolute relative to <main> */}
      <div className="hidden md:block absolute top-10 right-10">
        <div className="w-[240px] h-[240px] bg-white border border-zinc-200 rounded-2xl shadow-sm overflow-hidden relative">
          {isInstalling && <CircularProgress />}
          <SmartImage
            src={getPWAData("iconUrl")}
            alt={getPWAData("name")}
            width={240}
            height={240}
            loading="eager"
            fetchPriority="high"
            style={{ transform: `scale(${scale})` }}
            className={classNames(
              "absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2",
              "w-full h-full object-cover z-[30]",
              "transition-transform duration-200"
            )}
          />
        </div>
      </div>
    </div>
  );
};

const Divider = () => (
  <div className="relative self-stretch w-px shrink-0">
    <div className="absolute left-0 w-px h-6 bg-[rgb(232,234,237)] top-1/2 -translate-y-1/2" />
  </div>
);

export default Description;
