import { GOOGLE_PLAY } from "../constants/colors";
import { CloseIcon } from "./MaterialIcons";
import SmartImage from "./SmartImage";
import CircleBtn from "./ui/CircleBtn";

interface AboutModalHeaderProps {
  name: string;
  iconUrl: string;
  scrolled: boolean;
  onClose: () => void;
}

const AboutModalHeader = ({ name, iconUrl, scrolled, onClose }: AboutModalHeaderProps) => (
  <div
    className={`shrink-0 transition-shadow duration-200 ${scrolled ? "shadow-[0_1px_4px_rgba(0,0,0,0.12)]" : ""}`}
  >
    <div className="flex items-center gap-3 px-8 py-6">
      <div className="w-10 h-10 rounded-lg overflow-hidden bg-zinc-100 shrink-0">
        <SmartImage
          src={iconUrl}
          alt={name}
          width={40}
          height={40}
          className="w-full h-full object-cover"
        />
      </div>
      <div className="flex-1 min-w-0">
        <p style={{ color: GOOGLE_PLAY.textDark }} className="text-sm font-medium truncate">
          {name}
        </p>
        <p className="text-xs text-zinc-500">About this app</p>
      </div>
      <CircleBtn onClick={onClose}>
        <CloseIcon size={20} className="text-zinc-700" />
      </CircleBtn>
    </div>
  </div>
);

export default AboutModalHeader;
