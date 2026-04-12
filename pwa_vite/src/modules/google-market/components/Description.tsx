import { DevicesIcon } from "./MaterialIcons";
import WishlistButton from "./WishlistButton";

import { classNames } from "../../../utils/classNames";
import { getPWAData } from "../../../helpers/getPWAData";

import CircularProgress from "./CircularProgress";
import SmartImage from "./SmartImage";
import PWAInstallContainer from "../../pwa-installation/components/PWAInstallContainer";
import { usePWAInstallContext } from "../../pwa-installation/context/PWAInstallContext";
import StatsRow from "./StatsRow";

const Description = () => {
  const { isInstalling } = usePWAInstallContext();
  const scale = isInstalling ? 0.5 : 1;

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
          <h1 style={{ fontSize: "24px", fontWeight: 500 }} className="leading-tight text-zinc-900 truncate">
            {getPWAData("name")}
          </h1>
          <p style={{ fontSize: "16px" }} className="font-medium text-emerald-600">{author}</p>
          <p className="text-xs text-zinc-500">
            {adsText}{adsText ? " · " : ""}In-app purchases
          </p>
        </div>
      </div>

      {/* ── DESKTOP text column ── */}
      <div className="hidden md:block max-w-[860px]">
        <h1 style={{ fontSize: "64px" }} className="font-medium leading-tight text-zinc-900">
          {getPWAData("name")}
        </h1>
        <p style={{ fontSize: "16px", marginTop: "20px" }} className="font-medium text-emerald-600 hover:underline cursor-pointer">
          {author}
        </p>
        <p style={{ fontSize: "12px" }} className="mt-0.5 text-zinc-500">
          {adsText}{adsText ? " · " : ""}In-app purchases
        </p>
      </div>

      {/* ── Stats row (both) ── */}
      <StatsRow />

      {/* ── Install + Wishlist ── */}
      {/* mobile: stacked; desktop: side by side with 28px gap */}
      <div className="mt-5 flex flex-col md:flex-row md:items-center md:gap-7">
        <PWAInstallContainer />
        <div className="flex justify-center md:block mt-3 md:mt-0">
          <WishlistButton />
        </div>
      </div>

      {/* ── Device notice ── */}
      <div className="flex items-center gap-1.5 mt-6">
        <DevicesIcon size={20} style={{ color: "#5f6368" }} className="shrink-0" />
        <span style={{ fontSize: "14px" }} className="text-zinc-500">You don't have any devices.</span>
      </div>

      {/* App icon — absolute relative to <main> */}
      <div className="hidden md:block absolute top-10 right-10">
        <div className="w-[180px] h-[180px] xl:w-[240px] xl:h-[240px] bg-white border border-zinc-200 rounded-2xl shadow-sm overflow-hidden relative">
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

export default Description;
