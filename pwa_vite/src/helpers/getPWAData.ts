/* eslint-disable @typescript-eslint/no-explicit-any */
import dataRaw from "../pwa-data.json";
import type { PwaAppData } from "../types/pwa-app";

const data = dataRaw as PwaAppData;

export function getPWAData(): PwaAppData;
export function getPWAData<K extends keyof PwaAppData>(key: K): PwaAppData[K];
export function getPWAData<K extends keyof PwaAppData>(key?: K): any {
  if (!key) return data;
  return data[key];
}
