import type { PermGroup } from "../types/market";
import {
  LocationOnIcon,
  PermMediaIcon,
  StorageIcon,
  CameraIcon,
  PermCameraMicIcon,
  SignalWifi4BarIcon,
  QuizIcon,
} from "../components/MaterialIcons";

export const LEFT_PERMS: PermGroup[] = [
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
    icon: <PermCameraMicIcon size={18} className="text-zinc-500" />,
    name: "Microphone",
    items: ["record audio"],
  },
];

export const RIGHT_PERMS: PermGroup[] = [
  {
    icon: <SignalWifi4BarIcon size={18} className="text-zinc-500" />,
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
