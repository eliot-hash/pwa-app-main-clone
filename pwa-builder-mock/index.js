'use strict';

const { Kafka, logLevel } = require('kafkajs');

const KAFKA_BROKERS = (process.env.KAFKA_BROKERS || 'kafka:9092').split(',');

const kafka = new Kafka({ clientId: 'pwa-builder-mock', brokers: KAFKA_BROKERS, logLevel: logLevel.WARN });
const consumer = kafka.consumer({ groupId: 'pwa-builder-mock-group' });
const producer = kafka.producer();

const unwrapNestJs = (raw) => {
  try {
    const parsed = JSON.parse(raw);
    // NestJS wraps Kafka messages as { pattern, data }
    return parsed.data ?? parsed;
  } catch {
    return null;
  }
};

const run = async () => {
  await producer.connect();
  await consumer.connect();
  await consumer.subscribe({ topic: 'pwa.build.requested', fromBeginning: false });

  console.log('[mock-builder] Listening on pwa.build.requested...');

  await consumer.run({
    eachMessage: async ({ message }) => {
      const raw = message.value?.toString();
      const data = unwrapNestJs(raw);
      if (!data) return;

      const pwaId = data.pwaId || data.appId;
      if (!pwaId) {
        console.warn('[mock-builder] No pwaId in message:', raw);
        return;
      }

      console.log(`[mock-builder] Build requested pwaId=${pwaId} — emitting pwa.built`);

      await producer.send({
        topic: 'pwa.built',
        messages: [{ value: JSON.stringify({ pwaId }) }],
      });
    },
  });
};

run().catch((err) => {
  console.error('[mock-builder] Fatal:', err);
  process.exit(1);
});
