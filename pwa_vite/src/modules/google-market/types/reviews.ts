import type { ReactNode } from "react";

export type DeviceTab = "Phone" | "Tablet" | "TV" | "Chromebook";

export interface FilterOption {
  value: string;
  label: string;
  icon?: ReactNode;
}

export type DeviceValue = "phone" | "tablet" | "laptop";
export type SortValue = "relevant" | "newest" | "rating";
export type StarValue = "all" | "1" | "2" | "3" | "4" | "5";

export interface ReviewsData {
  rating: number;
  reviews: string;
  percentA: number;
  percentB: number;
  percentC: number;
  percentD: number;
  percentE: number;
}
