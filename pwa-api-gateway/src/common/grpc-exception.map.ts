import { HttpException, HttpStatus } from "@nestjs/common";
import { status } from "@grpc/grpc-js";

export function mapGrpcError(e: any): HttpException {
  const code = e?.code || e?.status;
  const msg = e?.details || e?.response || e?.message || "Upstream error";

  switch (code) {
    case status.UNKNOWN:
      return new HttpException(msg, HttpStatus.BAD_REQUEST);
    case status.UNAUTHENTICATED:
      return new HttpException(msg, HttpStatus.UNAUTHORIZED);
    case status.PERMISSION_DENIED:
      return new HttpException(msg, HttpStatus.FORBIDDEN);
    case status.INVALID_ARGUMENT:
      return new HttpException(msg, HttpStatus.BAD_REQUEST);
    case status.NOT_FOUND:
      return new HttpException(msg, HttpStatus.NOT_FOUND);
    case status.ALREADY_EXISTS:
      return new HttpException(msg, HttpStatus.CONFLICT);
    case status.FAILED_PRECONDITION:
      return new HttpException(msg, HttpStatus.UNPROCESSABLE_ENTITY);
    case status.RESOURCE_EXHAUSTED:
      return new HttpException(msg, HttpStatus.TOO_MANY_REQUESTS);
    case status.DEADLINE_EXCEEDED:
      return new HttpException("Upstream timeout", HttpStatus.GATEWAY_TIMEOUT);
    case status.UNAVAILABLE:
      return new HttpException(
        "Upstream unavailable",
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    case 400:
      return new HttpException(msg, HttpStatus.BAD_REQUEST);
    default:
      return new HttpException(
        msg || "Internal server error",
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
  }
}
