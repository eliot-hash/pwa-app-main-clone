import { GOOGLE_PLAY } from "../../constants";
import type { PermissionGroup } from "../../types";

import { memo } from "react";

import {
  ArrowBackIcon,
  IconButton,
  LocationOnIcon,
  PermMediaIcon,
  StorageIcon,
  CameraIcon,
  PermCameraMicIcon,
  SignalWifi4BarIcon,
  QuizIcon,
} from "../ui";
import { PermissionGroupBlock } from "../sections";

const LEFT_PERMS: PermissionGroup[] = [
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

const RIGHT_PERMS: PermissionGroup[] = [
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

interface AboutModalPermissionsViewProps {
  onBack: () => void;
}

const AboutModalPermissionsView = memo(({ onBack }: AboutModalPermissionsViewProps) => (
  <div className="flex flex-col gap-6 animate-in fade-in slide-in-from-right-2 duration-300">
    <div className="flex items-center gap-1 -ml-3">
      <IconButton onClick={onBack} ariaLabel="Go back to about view">
        <ArrowBackIcon size={20} className="text-zinc-700" />
      </IconButton>

      <h3 style={{ color: GOOGLE_PLAY.textDark }} className="text-lg font-medium">
        App permissions
      </h3>
    </div>

    <div className="flex flex-col gap-2">
      <p className="text-sm text-zinc-500 font-light">
        Showing permissions for all versions of this app
      </p>

      <p className="text-sm text-zinc-700 font-medium">This app has access to:</p>
    </div>

    <div className="flex flex-col md:grid md:grid-cols-2 gap-8 md:gap-x-12">
      <div className="flex flex-col gap-8">
        {LEFT_PERMS.map((permissionGroup, index) => (
          <PermissionGroupBlock key={`left-perm-${index}`} group={permissionGroup} />
        ))}
      </div>

      <div className="flex flex-col gap-8">
        {RIGHT_PERMS.map((permissionGroup, index) => (
          <PermissionGroupBlock key={`right-perm-${index}`} group={permissionGroup} />
        ))}
      </div>
    </div>
  </div>
));

AboutModalPermissionsView.displayName = "AboutModalPermissionsView";

export default AboutModalPermissionsView;
