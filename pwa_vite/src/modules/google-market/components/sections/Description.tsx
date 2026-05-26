import { GOOGLE_PLAY } from "../../constants";

import { memo } from "react";
import { classNames } from "@/utils/classNames";

import { usePWAInstallContext } from "@/modules/pwa-installation/context/PWAInstallContext";
import { useMarketData } from "../../hooks";

import { CircularProgress, SmartImage } from "../ui";
import PWAInstallContainer from "@/modules/pwa-installation/components/PWAInstallContainer";
import WishlistButton from "./WishlistButton";
import StatsRow from "./StatsRow";
import { SubscribeButton } from "@/modules/notifications";

const Description = memo(() => {
  const { isInstalling } = usePWAInstallContext();
  const { name, author, adsText, iconUrl } = useMarketData();

  const iconScale = isInstalling ? 0.5 : 1;
  const subtextLabel = `${adsText}${adsText ? " · " : ""}In-app purchases`;

  return (
    <div className="w-full relative">
      <div className="flex gap-4 md:hidden mb-4">
        <div
          style={
            isInstalling
              ? { boxShadow: "0 1px 2px 0 rgba(60,64,67,.3), 0 1px 3px 1px rgba(60,64,67,.15)" }
              : undefined
          }
          className="w-[72px] h-[72px] shrink-0 bg-white rounded-2xl overflow-hidden relative"
        >
          {isInstalling && <CircularProgress />}

          <SmartImage
            src={iconUrl}
            alt={name}
            width={72}
            height={72}
            loading="eager"
            fetchPriority="high"
            style={{ transform: `scale(${iconScale})` }}
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full h-full object-cover transition-transform duration-200 rounded-lg"
          />
        </div>

        <div className="flex flex-col justify-center min-w-0">
          <h1
            style={{ fontSize: "24px", color: GOOGLE_PLAY.textDark }}
            className="font-medium leading-tight truncate"
          >
            {name}
          </h1>

          <p style={{ fontSize: "16px" }} className="font-medium text-emerald-600 truncate">
            {author}
          </p>

          <p className="text-xs text-zinc-500 font-light">{subtextLabel}</p>
        </div>
      </div>

      <div className="hidden md:block max-w-[860px]">
        <h1
          style={{ fontSize: "64px", color: GOOGLE_PLAY.textDark }}
          className="font-medium leading-tight"
        >
          {name}
        </h1>

        <p style={{ fontSize: "16px", marginTop: "20px" }} className="font-medium text-emerald-600">
          <span className="cursor-pointer hover:underline decoration-1 underline-offset-2">
            {author}
          </span>
        </p>

        <p style={{ fontSize: "12px", color: GOOGLE_PLAY.textMuted }} className="mt-0.5 font-light">
          {subtextLabel}
        </p>
      </div>

      <StatsRow />

      <div className="mt-5 flex flex-col sm:flex-row sm:items-center sm:gap-5">
        <PWAInstallContainer />

        <div className="absolute top-0 right-0 sm:relative">
          <SubscribeButton />
        </div>

        <div className="flex justify-center md:block mt-3 sm:mt-0">
          <WishlistButton />
        </div>
      </div>

      <div className="hidden md:block absolute top-10 right-0">
        <div
          style={
            isInstalling
              ? { boxShadow: "0 1px 2px 0 rgba(60,64,67,.3), 0 1px 3px 1px rgba(60,64,67,.15)" }
              : undefined
          }
          className="w-[180px] h-[180px] xl:w-[240px] xl:h-[240px] rounded-4xl overflow-hidden relative"
        >
          {isInstalling && <CircularProgress />}

          <SmartImage
            src={iconUrl}
            alt={name}
            width={240}
            height={240}
            loading="eager"
            fetchPriority="high"
            style={{ transform: `scale(${iconScale})` }}
            className={classNames(
              "absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2",
              "w-full h-full object-cover z-[30]",
              "transition-transform duration-200",
              "rounded-4xl"
            )}
          />
        </div>
      </div>
    </div>
  );
});

Description.displayName = "Description";

export default Description;
