import { PhoneAndroidIcon, LaptopIcon, TabletAndroidIcon } from "../components/MaterialIcons";
import type { FilterOption } from "../types/components";

export const DEVICE_OPTIONS: FilterOption[] = [
  { value: "phone",      label: "Phone",      icon: <PhoneAndroidIcon size={14} /> },
  { value: "chromebook", label: "Chromebook", icon: <LaptopIcon size={14} /> },
  { value: "tablet",     label: "Tablet",     icon: <TabletAndroidIcon size={14} /> },
];

export const SORT_OPTIONS: FilterOption[] = [
  { value: "relevant", label: "Most relevant" },
  { value: "newest",   label: "Newest" },
  { value: "rating",   label: "Rating" },
];

export const STAR_OPTIONS: FilterOption[] = [
  { value: "all", label: "Star rating" },
  { value: "1",   label: "1-star" },
  { value: "2",   label: "2-star" },
  { value: "3",   label: "3-star" },
  { value: "4",   label: "4-star" },
  { value: "5",   label: "5-star" },
];
