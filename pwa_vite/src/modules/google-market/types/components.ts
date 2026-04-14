import type { ReactNode, RefObject } from "react";

export interface SectionContainerProps {
  title: string;
  showArrow?: boolean;
  onArrowClick?: () => void;
  headerRight?: ReactNode;
  children: ReactNode;
  contentGap?: number;
  pt?: number;
  pb?: number;
  className?: string;
}

export interface ImageSliderProps {
  variant?: "google" | "apple";
  images: string[];
  onSelectImage: (image: string) => void;
}

export interface RatingBarProps {
  value: number;
  percent: number;
}

export interface AboutModalProps {
  onClose: () => void;
}

export interface AgeRatingModalProps {
  onClose: () => void;
}

export interface CommentItemProps {
  type: string;
  author: string;
  text: string;
  rating: number;
  date: string;
  index: number;
  helpfulCount?: number;
  onVote?: (delta: number) => void;
}

export type ModalView = "about" | "permissions";

export interface FilterOption {
  value: string;
  label: string;
  icon?: ReactNode;
}

export interface ReviewFilterDropdownProps {
  options: FilterOption[];
  value: string;
  onChange: (value: string) => void;
  showIcon?: boolean;
  alwaysActive?: boolean;
  scrollContainerRef?: RefObject<HTMLDivElement | null>;
}

export interface FooterLinkColumnProps {
  title: string;
  links: { label: string }[];
}

export interface FooterBottomBarProps {
  links: string[];
}
