import { existsSync, readdirSync, readFileSync } from "fs";
import { basename, extname, join } from "path";
import * as grpc from "@grpc/grpc-js";
import * as protoLoader from "@grpc/proto-loader";
import { PrismaClient, Prisma } from "../../../pwa-prisma/src";
import { GAME_TYPE_REGISTRY } from "../../../pwa-shared/src";

const prisma = new PrismaClient();

const PROTO_DIR = join(process.env.PROTO_DIR || process.cwd(), "protos");
const CATALOG_ASSETS_DIR =
  process.env.CATALOG_ASSETS_DIR || join(process.cwd(), "bonus-catalog-assets");
const ASSETS_GRPC_URL =
  process.env.ASSETS_SERVICE_GRPC_URL || "localhost:50062";

// Image bytes ride the gRPC `bytes` field — same limit the api-gateway uses.
const MAX_MESSAGE_BYTES = 16 * 1024 * 1024;
const CATALOG_ONLY_ASSET_SLOTS = ["thumbnail"] as const;

interface AssetsClient extends grpc.Client {
  Upload(
    payload: { file: Buffer; filename: string },
    callback: (
      err: grpc.ServiceError | null,
      res: { url: string; key: string },
    ) => void,
  ): void;
}

const createAssetsClient = (): AssetsClient => {
  const definition = protoLoader.loadSync(join(PROTO_DIR, "assets.proto"), {
    includeDirs: [PROTO_DIR],
    keepCase: false,
    longs: String,
    enums: String,
    defaults: true,
    oneofs: true,
  });
  const pkg = grpc.loadPackageDefinition(definition).assets as any;
  return new pkg.v1.AssetsService(
    ASSETS_GRPC_URL,
    grpc.credentials.createInsecure(),
    {
      "grpc.max_send_message_length": MAX_MESSAGE_BYTES,
      "grpc.max_receive_message_length": MAX_MESSAGE_BYTES,
    },
  ) as AssetsClient;
};

const upload = (client: AssetsClient, file: Buffer, filename: string) =>
  new Promise<string>((resolve, reject) => {
    client.Upload({ file, filename }, (err, res) =>
      err ? reject(err) : resolve(res.url),
    );
  });

const waitForReady = (client: AssetsClient) =>
  new Promise<void>((resolve, reject) => {
    client.waitForReady(Date.now() + 30_000, (error) =>
      error ? reject(error) : resolve(),
    );
  });

// "Classic Fortune Wheel" -> "classic-fortune-wheel"
const toSlug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const readSlotFiles = (
  presetName: string,
  allowedSlots: string[],
): Record<string, string> => {
  const dir = join(CATALOG_ASSETS_DIR, toSlug(presetName));
  if (!existsSync(dir)) return {};

  const bySlot: Record<string, string> = {};
  for (const file of readdirSync(dir)) {
    if (file.startsWith(".") || !extname(file)) continue;
    const slot = basename(file, extname(file));
    if (!allowedSlots.includes(slot)) {
      throw new Error(
        `Unknown asset slot "${slot}" (${dir}/${file}) — expected one of: ${allowedSlots.join(", ")}`,
      );
    }
    bySlot[slot] = join(dir, file);
  }
  return bySlot;
};

const provisionPreset = async (
  preset: { id: string; name: string; gameType: string; assetSlots: unknown },
  client: AssetsClient,
): Promise<number> => {
  const allowedSlots = [
    ...(GAME_TYPE_REGISTRY[preset.gameType]?.assetSlots ?? []),
    ...CATALOG_ONLY_ASSET_SLOTS,
  ];
  const slots: Record<string, string> = {
    ...((preset.assetSlots ?? {}) as Record<string, string>),
  };
  const slotFiles = readSlotFiles(preset.name, allowedSlots);
  // `thumbnail` was introduced with the packaged catalog artwork. If it is
  // absent, refresh every packaged slot once so legacy template rows replace
  // their old background/character instead of retaining a mixed theme. Once the
  // thumbnail exists, later idempotent runs upload only genuinely missing slots.
  const isLegacyArtwork = Boolean(slotFiles.thumbnail) && !slots.thumbnail;
  const pending = Object.keys(slotFiles).filter(
    (slot) => isLegacyArtwork || !slots[slot],
  );

  if (!Object.keys(slotFiles).length) {
    console.log(
      `  ${preset.name}: no artwork directory (${toSlug(preset.name)}/) — skipped`,
    );
    return 0;
  }
  if (!pending.length) {
    console.log(
      `  ${preset.name}: all ${Object.keys(slotFiles).length} slot(s) already provisioned — skipped`,
    );
    return 0;
  }

  for (const slot of pending) {
    const filePath = slotFiles[slot];
    slots[slot] = await upload(
      client,
      readFileSync(filePath),
      basename(filePath),
    );
    console.log(`  ${preset.name}: ${slot} -> ${slots[slot]}`);
  }

  // isTemplate stays in the WHERE as a guard: this script must never be able to
  // rewrite the assets of a real, customer-owned preset.
  await prisma.bonusPreset.update({
    where: { id: preset.id, isTemplate: true },
    data: { assetSlots: slots as Prisma.InputJsonValue },
  });

  return pending.length;
};

const main = async () => {
  console.log("[bonus-catalog-assets] Provisioning catalog artwork...");
  console.log(`  assets: ${ASSETS_GRPC_URL}`);
  console.log(`  source: ${CATALOG_ASSETS_DIR}`);

  const presets = await prisma.bonusPreset.findMany({
    where: { isTemplate: true, isDeleted: false },
    orderBy: { createdAt: "asc" },
  });

  if (!presets.length) {
    console.log(
      "[bonus-catalog-assets] No catalog presets found — run pwa-prisma/seed-bonus-templates.js first.",
    );
    return;
  }

  const client = createAssetsClient();
  try {
    await waitForReady(client);

    let uploaded = 0;
    for (const preset of presets) {
      uploaded += await provisionPreset(preset, client);
    }

    console.log(
      `[bonus-catalog-assets] Done. ${uploaded} file(s) uploaded across ${presets.length} preset(s).`,
    );
  } finally {
    client.close();
  }
};

main()
  .catch((e) => {
    console.error("[bonus-catalog-assets] Error:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
