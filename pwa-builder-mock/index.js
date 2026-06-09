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
  await consumer.subscribe({ topics: ['pwa.build.requested', 'pwa.delete.requested'], fromBeginning: false });

  console.log('[mock-builder] Listening on pwa.build.requested and pwa.delete.requested...');

  await consumer.run({
    eachMessage: async ({ topic, message }) => {
      const raw = message.value?.toString();
      const data = unwrapNestJs(raw);
      if (!data) return;

      const pwaId = data.pwaId || data.appId;

      if (topic === 'pwa.build.requested') {
        if (!pwaId) { console.warn('[mock-builder] No pwaId in build message:', raw); return; }
        console.log(`[mock-builder] Build requested pwaId=${pwaId} — emitting pwa.built`);
        await producer.send({
          topic: 'pwa.built',
          messages: [{ value: JSON.stringify({ pwaId }) }],
        });
      }

      if (topic === 'pwa.delete.requested') {
        if (!pwaId) { console.warn('[mock-builder] No pwaId in delete message:', raw); return; }
        const domainId = data.domainId;
        console.log(`[mock-builder] Delete requested appId=${pwaId} — emitting pwa.deleted`);
        await producer.send({
          topic: 'pwa.deleted',
          messages: [{ value: JSON.stringify({ appId: pwaId, domainId }) }],
        });
      }
    },
  });
};

run().catch((err) => {
  console.error('[mock-builder] Fatal:', err);
  process.exit(1);
});
