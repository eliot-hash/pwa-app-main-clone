import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { AuthGrpcClient } from "../auth/auth.grpc.client";

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly authClient: AuthGrpcClient) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req: any = ctx.switchToHttp().getRequest();
    const auth = req.headers?.authorization as string | undefined;
    if (!auth?.startsWith("Bearer "))
      throw new UnauthorizedException("Missing bearer token");

    const token = auth.slice(7);
    try {
      const user = await this.authClient.validateToken(token);
      req.user = { id: user.id, ...user };
      return true;
    } catch {
      throw new UnauthorizedException("Invalid or expired access token");
    }
  }
}
