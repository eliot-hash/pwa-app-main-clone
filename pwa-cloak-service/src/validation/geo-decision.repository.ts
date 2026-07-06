import { Injectable } from "@nestjs/common";
import { PrismaService } from "@pwa/prisma";

@Injectable()
export class GeoDecisionRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The PWA's allowed target geos for a host (ISO country codes). Returns null
   * when no live PWA is bound to the host — the caller then does NOT geo-block
   * (unknown host = let the template serve its default). An empty array means
   * the PWA has no geo restriction (allow every country).
   */
  async allowedGeosForHost(host: string): Promise<string[] | null> {
    const domain = await this.prisma.domain.findUnique({
      where: { hostname: host },
      select: { pwaApp: { select: { geos: true, isDeleted: true } } },
    });
    if (!domain?.pwaApp || domain.pwaApp.isDeleted) return null;
    return (domain.pwaApp.geos ?? []).map((g) => g.toUpperCase());
  }
}
