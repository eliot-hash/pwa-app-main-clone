import { useState, useEffect, useRef } from "react";

import { getPWAData } from "../../../helpers/getPWAData";
import SmartImage from "./SmartImage";
import {
  ArrowBackIcon,
  CloseIcon,
  LocationOnIcon,
  PermMediaIcon,
  StorageIcon,
  CameraIcon,
  MicIcon,
  WifiIcon,
  QuizIcon,
} from "./MaterialIcons";
import { formatCount } from "../../../helpers/numbersHelper";
import Modal from "./ui/Modal";
import CircleBtn from "./ui/CircleBtn";
import PermGroupBlock, { type PermGroup } from "./PermGroupBlock";
import DetailItem from "./DetailItem";

type View = "about" | "permissions";

const LEFT_PERMS: PermGroup[] = [
  {
    icon: <LocationOnIcon size={18} className="text-zinc-500" />,
    name: "Location",
    items: ["approximate location (network-based)", "precise location (GPS and network-based)"],
  },
  {
    icon: <PermMediaIcon size={18} className="text-zinc-500" />,
    name: "Photos/Media/Files",
    items: ["read the contents of your USB storage"],
  },
  {
    icon: <StorageIcon size={18} className="text-zinc-500" />,
    name: "Storage",
    items: ["read the contents of your USB storage"],
  },
  {
    icon: <CameraIcon size={18} className="text-zinc-500" />,
    name: "Camera",
    items: ["take pictures and videos"],
  },
  {
    icon: <MicIcon size={18} className="text-zinc-500" />,
    name: "Microphone",
    items: ["record audio"],
  },
];

const RIGHT_PERMS: PermGroup[] = [
  {
    icon: <WifiIcon size={18} className="text-zinc-500" />,
    name: "Wi-Fi connection information",
    items: ["view Wi-Fi connections"],
  },
  {
    icon: <QuizIcon size={18} className="text-zinc-500" />,
    name: "Other",
    items: [
      "receive data from Internet",
      "view network connections",
      "pair with Bluetooth devices",
      "change network connectivity",
      "full network access",
      "change your audio settings",
      "run at startup",
      "control vibration",
      "prevent device from sleeping",
      "Google Play license check",
    ],
  },
];

interface AboutModalProps {
  onClose: () => void;
}

const AboutModal = ({ onClose }: AboutModalProps) => {
  const [view, setView] = useState<View>("about");
  const [scrolled, setScrolled] = useState(false);
  const [notAtBottom, setNotAtBottom] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const orig = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = orig || "";
    };
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = 0;
    setScrolled(false);
    requestAnimationFrame(() => {
      setNotAtBottom(el.scrollHeight > el.clientHeight + 1);
    });
  }, [view]);

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    setScrolled(el.scrollTop > 0);
    setNotAtBottom(el.scrollTop + el.clientHeight < el.scrollHeight - 1);
  };

  const name = getPWAData("name");
  const description = getPWAData("description");
  const lastUpdated = getPWAData("lastUpdated");
  const ageLimit = getPWAData("ageLimit");
  const ageLimitLabel = getPWAData("ageLimitLabel");
  const author = getPWAData("author");
  const installCount = getPWAData("installCount");

  return (
    <Modal
      onClose={onClose}
      className="max-w-[400px] md:max-w-[720px] flex flex-col max-h-[90vh] md:h-[720px] overflow-hidden"
    >
      {/* Fixed header — shadow only when content is scrolled */}
      <div
        className={`shrink-0 transition-shadow duration-200 ${scrolled ? "shadow-[0_1px_4px_rgba(0,0,0,0.12)]" : ""}`}
      >
        <div className="flex items-center gap-3 px-8 py-6">
          <div className="w-10 h-10 rounded-lg overflow-hidden bg-zinc-100 shrink-0">
            <SmartImage
              src={getPWAData("iconUrl")}
              alt={name}
              width={40}
              height={40}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-zinc-900 truncate">{name}</p>
            <p className="text-xs text-zinc-500">About this app</p>
          </div>
          <CircleBtn onClick={onClose}>
            <CloseIcon size={20} className="text-zinc-700" />
          </CircleBtn>
        </div>
      </div>

      {/* Scrollable content */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="overflow-y-auto flex-1 min-h-0 px-6 py-5"
      >
        {view === "about" ? (
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-3">
              {description.split("\n").map((line, i) => (
                <p key={i} className="text-sm text-zinc-600 leading-relaxed">
                  {line}
                </p>
              ))}
            </div>

            <hr className="border-zinc-200" />

            <div className="grid grid-cols-2 gap-x-8 gap-y-5">
              <DetailItem label="Version" value="1.0.0" />
              <DetailItem label="Last updated" value={lastUpdated ?? "—"} />
              <DetailItem label="Required Android" value="7.1 and above" />
              <DetailItem label="Downloads" value={`${formatCount(installCount)}`} />
              <DetailItem label="In-app purchases" value="From $0.99 to $99.99 per item" />
              <DetailItem
                label="Age rating"
                value={`${ageLimit}${ageLimitLabel} · Parental supervision required`}
              />
              <div className="flex flex-col gap-1">
                <span className="text-xs text-zinc-500">Permissions</span>
                <button
                  onClick={() => setView("permissions")}
                  className="text-sm text-emerald-600 hover:underline text-left cursor-pointer w-fit"
                >
                  View details
                </button>
              </div>
              <DetailItem label="Interactive elements" value="In-app purchases" />
              <DetailItem label="Released" value="Jul 28, 2023" />
              <DetailItem label="Developer" value={author ?? "—"} />
            </div>

            <hr className="border-zinc-200" />
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            <div className="flex items-center gap-1 -ml-3">
              <CircleBtn onClick={() => setView("about")}>
                <ArrowBackIcon size={20} className="text-zinc-700" />
              </CircleBtn>
              <span className="text-lg font-medium text-zinc-900">App permissions</span>
            </div>

            <p className="text-sm text-zinc-500">
              Showing permissions for all versions of this app
            </p>
            <p className="text-sm text-zinc-700">This app has access to:</p>

            <div className="flex flex-col md:grid md:grid-cols-2 gap-6 md:gap-x-8">
              <div className="flex flex-col gap-6">
                {LEFT_PERMS.map((g, i) => (
                  <PermGroupBlock key={i} group={g} />
                ))}
              </div>
              <div className="flex flex-col gap-6">
                {RIGHT_PERMS.map((g, i) => (
                  <PermGroupBlock key={i} group={g} />
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Fixed footer — permissions view only, shadow when content not at bottom */}
      {view === "permissions" && (
        <div
          className={`shrink-0 px-8 py-6 flex items-center justify-between gap-6 transition-shadow duration-200 ${notAtBottom ? "shadow-[0_-1px_4px_rgba(0,0,0,0.12)]" : ""}`}
        >
          <p className="text-[0.75rem] leading-[1rem] tracking-[0.025em] font-normal text-zinc-500 font-[Roboto,Arial,sans-serif] flex items-center flex-1">
            You can disable access for these permissions in your device settings. Updates to {name}{" "}
            may automatically add additional capabilities within each group.
          </p>
          <button className="text-sm font-medium text-emerald-600 hover:underline cursor-pointer shrink-0">
            Learn more
          </button>
        </div>
      )}
    </Modal>
  );
};

export default AboutModal;
