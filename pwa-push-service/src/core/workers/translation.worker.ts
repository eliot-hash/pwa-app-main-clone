import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { ScenarioRepository } from '../scenario.repository';
import { QUEUE_PUSH_TRANSLATION } from '../constants';

const COMMON_LANGUAGES = ['en', 'ru', 'uk', 'pt', 'es', 'de', 'fr', 'tr', 'pl', 'id'];

@Processor(QUEUE_PUSH_TRANSLATION)
@Injectable()
export class TranslationWorker extends WorkerHost {
  private readonly logger = new Logger(TranslationWorker.name);
  private prisma = new PrismaClient();

  constructor(private readonly repo: ScenarioRepository) {
    super();
  }

  async process(job: Job<{ ruleId: string }>) {
    const rule = await this.prisma.pushScenarioRule.findUnique({
      where: { id: job.data.ruleId },
    });
    if (!rule) return;

    for (const lang of COMMON_LANGUAGES) {
      if (lang === rule.baseLanguage) {
        // Store original as-is
        await this.repo.upsertTranslation(rule.id, lang, rule.titleTemplate, rule.bodyTemplate);
        continue;
      }

      const existing = await this.repo.getTranslation(rule.id, lang);
      if (existing?.status === 'done') continue;

      // Placeholder: store base text until real translation API is wired in
      // Replace this block with an actual translation API call (e.g. DeepL, LibreTranslate)
      await this.repo.upsertTranslation(rule.id, lang, rule.titleTemplate, rule.bodyTemplate);
    }

    this.logger.debug(`Translations seeded for rule ${rule.id}`);
  }
}
