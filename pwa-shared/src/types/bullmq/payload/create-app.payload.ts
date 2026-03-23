export interface CloakBranchConfig {
    platform?: string;
    direction?: string;
    redirectType?: string;
    pwaId?: string | null;
    finalUrl?: string | null;
    prelanderId?: string | null;
    internalLander?: boolean;
    split?: any;
    sticky?: any;
    paramsTemplate?: any;
    carryUtms?: boolean;
}

export interface CloakSegmentConfig {
    name: string;
    geo: string;
    branches?: CloakBranchConfig[];
}

export interface CloakConfig {
    id: string;
    name: string;
    segments: CloakSegmentConfig[];
}

export interface AppConfig {
    name: string;
    lang: string;
    description?: string;
    terms: { text: string }[];
    comments: { author: string; text: string }[];
    tags: { text: string }[];
    events: string[];
    destinationUrl?: string;
    productUrl?: string;
    author?: string;
    rating?: string;
    adsText?: string;
    category?: string;
    categorySubtitle?: string;
    reviewsCount?: number;
    reviewsCountLabel?: string;
    appSize?: number;
    appSizeLabel?: string;
    installCount?: number;
    installCountLabel?: string;
    ageLimit?: number;
    ageLimitLabel?: string;
    iconUrl?: string;
    galleryUrls?: string[];
    cloak?: CloakConfig | null;
}

export class CreateAppPayload {
    domain!: string;
    domainId?: string;
    appId?: string;
    config?: AppConfig;
}

export interface BuildFinishedPayload {
    appId: string;
    status: string;
    error?: string;
}

export interface DeleteAppPayload {
    appId: string;
    domain: string;
    domainId?: string;
}