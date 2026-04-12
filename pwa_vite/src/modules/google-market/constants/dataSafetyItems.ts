import { DATA_SAFETY_ICONS } from "./dataSafetyIcons";

export type DataSafetyItem = {
  icon: { src: string; srcSet: string };
  text: string;
  sub?: string;
};

export const DATA_SAFETY_ITEMS: DataSafetyItem[] = [
  {
    icon: DATA_SAFETY_ICONS.share,
    text: "This app may share these data types with third parties",
    sub: "Device or other IDs",
  },
  {
    icon: DATA_SAFETY_ICONS.cloud,
    text: "This app may collect these data types",
    sub: "Location, Personal info and 3 others",
  },
  { icon: DATA_SAFETY_ICONS.lock, text: "Data is encrypted in transit" },
  { icon: DATA_SAFETY_ICONS.trash, text: "You can request that data be deleted" },
];
