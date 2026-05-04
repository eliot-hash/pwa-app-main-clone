import { GOOGLE_PLAY } from "../../constants";

import { memo } from "react";
import { classNames } from "@/utils/classNames";

import { CloseIcon, SmartImage, IconButton } from "../ui";

interface AboutModalHeaderProps {
  name: string;
  iconUrl: string;
  isScrolled: boolean;
  onClose: () => void;
}

const AboutModalHeader = memo(({ name, iconUrl, isScrolled, onClose }: AboutModalHeaderProps) => (
  <div
    className={classNames(
      "shrink-0 transition-shadow duration-300 z-10 bg-white",
      isScrolled ? "shadow-md" : ""
    )}
  >
    <div className="flex items-center gap-4 px-6 md:px-8 py-4 md:py-6">
      <div className="w-10 h-10 rounded-lg overflow-hidden bg-zinc-50 shrink-0 border border-zinc-100">
        <SmartImage
          src={iconUrl}
          alt={name}
          width={40}
          height={40}
          className="w-full h-full object-cover"
        />
      </div>
      <div className="flex-1 min-w-0">
        <h4
          style={{ color: GOOGLE_PLAY.textDark }}
          className="text-sm font-medium truncate leading-tight"
        >
          {name}
        </h4>
        <p className="text-xs text-zinc-500 font-light">About this app</p>
      </div>
      <IconButton onClick={onClose} ariaLabel="Close about modal">
        <CloseIcon size={20} className="text-zinc-600" />
      </IconButton>
    </div>
  </div>
));

AboutModalHeader.displayName = "AboutModalHeader";

export default AboutModalHeader;
