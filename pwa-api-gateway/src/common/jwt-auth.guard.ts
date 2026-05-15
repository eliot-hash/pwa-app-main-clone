import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { RefreshStore } from "../../../pwa-shared/src/modules/auth/common/refresh.store";

const JWKS = createRemoteJWKSet(
  new URL(
    process.env.AUTH_JWKS_URL ?? "http://localhost:4000/.well-known/jwks.json",
  ),
);
const ISS = process.env.AUTH_ISSUER ?? "https://auth.local/";
const AUD = process.env.AUTH_AUDIENCE ?? "api";

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly blacklist: RefreshStore) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req: any = ctx.switchToHttp().getRequest();
    const auth = req.headers?.authorization as string | undefined;
    if (!auth?.startsWith("Bearer "))
      throw new UnauthorizedException("Missing bearer token");

    const token = auth.slice(7);
    try {
      const { payload } = await jwtVerify(token, JWKS, {
        issuer: ISS,
        audience: AUD,
        algorithms: ["RS256"],
      });

      if (payload.jti && (await this.blacklist.isBlacklisted(payload.jti))) {
        throw new UnauthorizedException("Token has been revoked");
      }

      req.user = { id: payload.sub, ...payload };
      return true;
    } catch (e: any) {
      if (e instanceof UnauthorizedException) throw e;
      throw new UnauthorizedException("Invalid or expired access token");
    }
  }
}
