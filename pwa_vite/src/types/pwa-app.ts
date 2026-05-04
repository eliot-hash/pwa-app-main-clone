import type { CloackConfigData } from "../modules/cloaking";

export type ApplicayionStatusType = "draft" | "published" | "archived";

export type ApplicationEventsType = "page_view" | "registration" | "deposit";

export interface Comment {
  author: string;
  text: string;
  rating: number;
  date: string;
}

export interface LabelItem {
  text: string;
}

export interface PwaAppData {
  domainId: string;
  pwaAppId?: string;
  vapidPublicKey?: string;
  pushApiUrl?: string;
  status: ApplicayionStatusType;
  lang: string;

  destinationUrl: string;
  productUrl: string;

  name: string;
  description: string;
  author: string;

  iconUrl?: string;
  galleryUrls?: string[];

  rating: string;
  adsText: string;
  category: string;
  categorySubtitle: string;

  reviewsCount: number;
  reviewsCountLabel: string;

  appSize: number;
  appSizeLabel: string;

  installCount: number;
  installCountLabel: string;

  ageLimit: number;
  ageLimitLabel: string;

  comments: Comment[];
  terms: LabelItem[];
  tags: LabelItem[];

  galleryCaptions?: string[];
  lastUpdated?: string;
  helpfulCounts?: number[];

  events: ApplicationEventsType[];

  cloak: CloackConfigData;
}
