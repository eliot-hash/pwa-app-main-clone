import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from "@nestjs/common";
import { Observable, throwError } from "rxjs";
import { catchError } from "rxjs/operators";
import { mapGrpcError } from "../grpc-exception.map";

@Injectable()
export class GrpcErrorInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<any> {
    return next
      .handle()
      .pipe(
        catchError((err) => {
          console.error('[GrpcErrorInterceptor] code=%s details=%s message=%s', err?.code, err?.details, err?.message);
          return throwError(() => mapGrpcError(err));
        }),
      );
  }
}
