import { Logger } from "@nestjs/common";
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  SubscribeMessage,
  WebSocketGateway,
} from "@nestjs/websockets";
import { IncomingMessage } from "http";
import { WebSocket } from "ws";
import { PrismaService } from "../../../pwa-prisma/src";

const MAX_BATCH = 100;
const MAX_OUTPUT_LEN = 20_000;
const MAX_SESSION_ID_LEN = 64;
const MAX_LEVEL_LEN = 16;

type DebugSocket = WebSocket & { sessionId?: string };

export interface ConsoleEntry {
  sessionId?: string;
  level?: string;
  output?: unknown;
  ts?: number | string;
}

// Staging-only debug sink (PWA_WS_DEBUG): the store page streams its console
// output here as {"event":"console","data":{...}} frames; one row per entry.
@WebSocketGateway({ path: "/ws/debug-console" })
export class DebugConsoleGateway implements OnGatewayConnection {
  private readonly logger = new Logger(DebugConsoleGateway.name);

  constructor(private readonly prisma: PrismaService) {}

  handleConnection(client: DebugSocket, req: IncomingMessage) {
    // ?sessionId= on the upgrade URL becomes the fallback for entries
    // that don't carry their own sessionId.
    const url = new URL(req.url ?? "/", "ws://placeholder");
    client.sessionId =
      url.searchParams.get("sessionId")?.slice(0, MAX_SESSION_ID_LEN) ||
      undefined;
  }

  @SubscribeMessage("console")
  async handleConsole(
    @MessageBody() body: ConsoleEntry | ConsoleEntry[],
    @ConnectedSocket() client: DebugSocket,
  ) {
    const entries = (Array.isArray(body) ? body : [body]).slice(0, MAX_BATCH);
    const rows = entries
      .filter((e) => e && e.output !== undefined && e.output !== null)
      .map((e) => ({
        sessionId:
          (typeof e.sessionId === "string" &&
            e.sessionId.trim().slice(0, MAX_SESSION_ID_LEN)) ||
          client.sessionId ||
          null,
        level:
          typeof e.level === "string" && e.level
            ? e.level.slice(0, MAX_LEVEL_LEN)
            : "log",
        output: this.stringify(e.output).slice(0, MAX_OUTPUT_LEN),
        clientTs: this.toDate(e.ts),
      }));
    if (!rows.length) return;

    try {
      await this.prisma.pwaClientConsoleLog.createMany({ data: rows });
    } catch (err) {
      // The debug sink must never affect the store page.
      this.logger.warn(
        `failed to store console batch: ${(err as Error).message}`,
      );
    }
  }

  private stringify(output: unknown): string {
    if (typeof output === "string") return output;
    try {
      return JSON.stringify(output);
    } catch {
      return String(output);
    }
  }

  private toDate(ts?: number | string): Date | null {
    if (ts === undefined || ts === null) return null;
    const date = new Date(typeof ts === "number" ? ts : String(ts));
    return Number.isNaN(date.getTime()) ? null : date;
  }
}
