import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Observable, throwError } from "rxjs";
import { catchError, tap } from "rxjs/operators";
import { AUDIT_META, AuditMeta } from "../decorators/audit.decorator";
import { AuditLogKafkaProducer } from "../kafka/audit-log.kafka.producer";
import { AuditLogPayload } from "../../types/kafka/payload/audit-log.payload";

/**
 * Emits an audit-log event to Kafka for every gRPC handler annotated with
 * @Audit(). Handlers without the decorator pass through untouched. Audit
 * emission failures are swallowed and never break the main request flow.
 */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  private readonly logger = new Logger(AuditInterceptor.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly producer: AuditLogKafkaProducer,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const meta = this.reflector.get<AuditMeta>(AUDIT_META, context.getHandler());
    if (!meta) return next.handle();

    const rpc = context.switchToRpc();
    const data = rpc.getData() ?? {};
    const metadata = context.getArgByIndex(1);
    const user = data.user ?? rpc.getContext()?.user ?? null;

    const getMeta = (key: string): string | null => {
      try {
        return (metadata?.get?.(key)?.[0] as string | undefined) ?? null;
      } catch {
        return null;
      }
    };

    const base: Omit<AuditLogPayload, "status"> = {
      action: meta.action,
      entityType: meta.entityType ?? null,
      entityId: meta.entityIdFrom === "arg" ? (data?.id ?? null) : null,
      // user is set by GrpcAuthInterceptor; services that pass the actor in the
      // payload (e.g. push scenarios) expose it as `userId`.
      userId: user?.id ?? data?.userId ?? null,
      scope: user?.scope ?? null,
      contextId: user?.contextId ?? null,
      ip: getMeta("x-client-ip"),
      userAgent: getMeta("x-client-ua"),
      requestId: getMeta("x-request-id"),
    };

    return next.handle().pipe(
      tap((result) => {
        const resultObj =
          result && typeof result === "object" ? result : undefined;
        const entityId =
          base.entityId ?? resultObj?.id ?? resultObj?.userId ?? null;
        const userId = base.userId ?? resultObj?.userId ?? resultObj?.id ?? null;
        this.safeEmit({ ...base, userId, entityId, status: "success" });
      }),
      catchError((err) => {
        this.safeEmit({
          ...base,
          status: "error",
          errorMessage: err?.message ?? String(err),
        });
        return throwError(() => err);
      }),
    );
  }

  private safeEmit(payload: AuditLogPayload): void {
    // Audit must never break the main flow.
    this.producer.emit(payload).catch((e) => {
      this.logger.error(`audit.emit.error action=${payload.action}`, e);
    });
  }
}
