import { CapabilityId } from "./ids";

/**
 * Правило 4 принципу L: результат нормалізується завжди.
 * Споживач бачить тільки наш ref — ніколи провайдерський URL/base64.
 */
export interface ArtifactRef {
  /** `art:<uuid>` у нашому сховищі */
  ref: string;
  mimeType: string;
  sizeBytes: number;
}

/**
 * Нормалізовані одиниці обліку (розділ 7). Кожен виклик зобовʼязаний
 * заповнити usage — контракт-сюїта це перевіряє.
 */
export interface Usage {
  tokensIn: number;
  tokensOut: number;
  cachedTokens: number;
  reasoningTokens: number;
  /** зображення, секунди аудіо тощо */
  units: number;
  costUsd: number;
}

export interface ImageGenerateInput {
  prompt: string;
  aspectRatio?: string;
  seed?: number;
  negativePrompt?: string;
}

export interface ImageGenerateOutput {
  artifact: ArtifactRef;
  usage: Usage;
}

export interface TextGenerateInput {
  /** Версія промпту з реєстру платформи — збірка промпту живе тут, не у споживача (розділ 3.1). */
  promptVersion?: string;
  prompt: string;
  maxOutputTokens?: number;
  temperature?: number;
  jsonSchema?: object;
}

export interface TextGenerateOutput {
  text: string;
  usage: Usage;
}

export interface TranslateItem {
  key: string;
  text: string;
}

export interface TextTranslateInput {
  items: TranslateItem[];
  sourceLocale: string;
  targetLocale: string;
  glossaryVersion?: string;
}

export interface TranslatedItem {
  key: string;
  text: string;
  /** збій одного елемента не валить пачку (розділ 9) */
  error?: string;
}

export interface TextTranslateOutput {
  items: TranslatedItem[];
  usage: Usage;
}

/**
 * ADR-07 (та сама логіка, що й text.translate): генерація коментарів —
 * окрема вузька capability зі своєю постумовою (N нормалізованих
 * коментарів), а не "text.generate з особливим промптом".
 */
export interface CommentsGenerateInput {
  /** до чого коментарі: назва застосунку/продукту */
  subject: string;
  locale: string;
  count: number;
  tone?: "positive" | "neutral" | "mixed";
}

export interface GeneratedComment {
  author?: string;
  rating?: number;
  /** ISO-дата "публікації", якщо провайдер її генерує */
  date?: string;
  text: string;
}

export interface CommentsGenerateOutput {
  comments: GeneratedComment[];
  usage: Usage;
}

export type CapabilityInput<C extends CapabilityId> = C extends "image.generate"
  ? ImageGenerateInput
  : C extends "text.generate"
    ? TextGenerateInput
    : C extends "text.translate"
      ? TextTranslateInput
      : C extends "comments.generate"
        ? CommentsGenerateInput
        : never;

export type CapabilityOutput<C extends CapabilityId> =
  C extends "image.generate"
    ? ImageGenerateOutput
    : C extends "text.generate"
      ? TextGenerateOutput
      : C extends "text.translate"
        ? TextTranslateOutput
        : C extends "comments.generate"
          ? CommentsGenerateOutput
          : never;
