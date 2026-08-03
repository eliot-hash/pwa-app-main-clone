export interface BonusCatalogContent {
  locale: string;
  isDefault: boolean;
  bonus: Record<string, unknown>;
}

export interface BonusCatalogEntry {
  name: string;
  legacyNames?: string[];
  gameType: string;
  config: Record<string, unknown>;
  contents: BonusCatalogContent[];
}

export declare const DEFAULT_GAME_TYPE: string;
export declare const CATALOG: BonusCatalogEntry[];
