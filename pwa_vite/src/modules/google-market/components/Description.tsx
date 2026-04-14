import { DevicesIcon } from "./MaterialIcons";
import WishlistButton from "./WishlistButton";

import { classNames } from "../../../utils/classNames";
import { getPWAData } from "../../../helpers/getPWAData";

import CircularProgress from "./CircularProgress";
import SmartImage from "./SmartImage";
import PWAInstallContainer from "../../pwa-installation/components/PWAInstallContainer";
import { usePWAInstallContext } from "../../pwa-installation/context/PWAInstallContext";
import StatsRow from "./StatsRow";
import { GOOGLE_PLAY } from "../constants/colors";

const Description = () => {
  const { isInstalling } = usePWAInstallContext();
  const scale = isInstalling ? 0.5 : 1;

  const author = getPWAData("author");
  const adsText = getPWAData("adsText");

  return (
    <div className="w-full">
      <div className="flex gap-4 md:hidden mb-4">
        <div style={{ boxShadow: "0 1px 2px 0 rgba(60,64,67,.3), 0 1px 3px 1px rgba(60,64,67,.15)" }} className="w-[72px] h-[72px] shrink-0 bg-white rounded-2xl overflow-hidden relative">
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
          <h1
            style={{ fontSize: "24px", fontWeight: 500, color: GOOGLE_PLAY.textDark }}
            className="leading-tight truncate"
          >
            {getPWAData("name")}
          </h1>
          <p
            style={{ fontSize: "16px", textDecoration: "none" }}
            className="font-medium text-emerald-600 no-underline hover:no-underline"
          >
            {author}
          </p>
          <p className="text-xs text-zinc-500">
            {adsText}
            {adsText ? " · " : ""}In-app purchases
          </p>
        </div>
      </div>

      <div className="hidden md:block max-w-[860px]">
        <h1
          style={{ fontSize: "64px", color: GOOGLE_PLAY.textDark }}
          className="font-medium leading-tight"
        >
          {getPWAData("name")}
        </h1>
        <p style={{ fontSize: "16px", marginTop: "20px" }} className="font-medium text-emerald-600">
          <span className="cursor-pointer">{author}</span>
        </p>
        <p
          style={{ fontSize: "12px", color: GOOGLE_PLAY.textMuted, fontWeight: 300 }}
          className="mt-0.5"
        >
          {adsText}
          {adsText ? " · " : ""}In-app purchases
        </p>
      </div>

      <StatsRow />

      <div className="mt-5 flex flex-col md:flex-row md:items-center md:gap-7">
        <PWAInstallContainer />
        <div className="flex justify-center md:block mt-3 md:mt-0">
          <WishlistButton />
        </div>
      </div>

      <div className="flex items-center gap-1.5 mt-6">
        <DevicesIcon size={20} style={{ color: GOOGLE_PLAY.textMuted }} className="shrink-0" />
        <span style={{ fontSize: "14px", color: GOOGLE_PLAY.textMuted, fontWeight: 300 }}>
          You don't have any devices.
        </span>
      </div>

      <div className="hidden md:block absolute top-10 right-10">
        <div
          style={{ boxShadow: "0 1px 2px 0 rgba(60,64,67,.3), 0 1px 3px 1px rgba(60,64,67,.15)" }}
          className="w-[180px] h-[180px] xl:w-[240px] xl:h-[240px] bg-white rounded-2xl overflow-hidden relative"
        >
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
