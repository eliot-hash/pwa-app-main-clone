import type { CSSProperties, ReactNode } from "react";

export interface ImageData {
  src: string;
  alt: string;
}

export interface SummaryData {
  id: number;
  value: string | null;
  label: string;
  icon: string | null;
  description?: string;
}

export interface IconProps {
  size?: number;
  className?: string;
  style?: CSSProperties;
}

export interface PermGroup {
  icon: ReactNode;
  name: string;
  items: string[];
}
