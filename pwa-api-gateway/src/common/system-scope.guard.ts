import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";

@Injectable()
export class SystemScopeGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<any>();
    if (req.user?.scope !== "SYSTEM") {
      throw new ForbiddenException("Requires SYSTEM scope");
    }
    return true;
  }
}
