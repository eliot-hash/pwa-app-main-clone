import type { ReactNode } from "react";
import type { DeviceTab } from "../types/reviews";
import { PhoneAndroidIcon, LaptopIcon, TabletAndroidIcon } from "../components/MaterialIcons";

export type ReviewTab = { id: DeviceTab; icon: ReactNode; width: number };

export const REVIEW_TABS: ReviewTab[] = [
  { id: "Phone", icon: <PhoneAndroidIcon size={14} />, width: 104 },
  { id: "Chromebook", icon: <LaptopIcon size={14} />, width: 147 },
  { id: "Tablet", icon: <TabletAndroidIcon size={14} />, width: 101 },
];
