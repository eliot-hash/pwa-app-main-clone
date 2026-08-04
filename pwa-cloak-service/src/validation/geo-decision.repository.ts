import { Injectable } from "@nestjs/common";
import { PrismaService } from "@pwa/prisma";

@Injectable()
export class GeoDecisionRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The allowed geos (ISO country codes) of the CloakConfig selected for the
   * host's PWA at create time. This is the ONLY geo source for the cloak
   * decision — PwaApp.geos is store-listing metadata and must not gate
   * traffic. Returns null when no live PWA is bound to the host — the caller
   * then does NOT geo-block (unknown host = let the template serve its
   * default). An empty array means no cloak config (or a config with no geos):
   * allow every country.
   */
  async allowedGeosForHost(host: string): Promise<string[] | null> {
    const domain = await this.prisma.domain.findUnique({
      where: { hostname: host },
      select: {
        pwaApp: {
          select: {
            isDeleted: true,
            cloakConfig: { select: { allowedGeos: true, isDeleted: true } },
          },
        },
      },
    });
    if (!domain?.pwaApp || domain.pwaApp.isDeleted) return null;
    const config = domain.pwaApp.cloakConfig;
    if (!config || config.isDeleted) return [];
    return (config.allowedGeos ?? []).map((g) => g.toUpperCase());
  }
}
