import { Injectable } from '@nestjs/common';
import { PrismaService } from '@pwa/prisma';
import { UserPayload, ScopeType } from '@pwa/shared';

export const cloakInclude = {
    segments: {
        include: {
            branches: true
        }
    }
} as any;

@Injectable()
export class CloakRepository {
    constructor(private readonly prisma: PrismaService) { }

    private mapToProto(cloak: any) {
        if (!cloak) return null;
        return {
            ...cloak,
            campaignId: cloak.campaignId || undefined,
            teamId: cloak.teamId || undefined,
            ownerId: cloak.ownerId || undefined,
            domainId: cloak.domainId || undefined,
            segments: (cloak.segments || []).map((seg: any) => ({
                ...seg,
                geo: seg.geo,
                branches: (seg.branches || []).map((br: any) => ({
                    ...br,
                    paramsTemplateJson: br.paramsTemplate ? JSON.stringify(br.paramsTemplate) : undefined,
                    splitJson: br.split ? JSON.stringify(br.split) : undefined,
                    stickyJson: br.sticky ? JSON.stringify(br.sticky) : undefined,
                }))
            }))
        };
    }

    async findUnique(id: string) {
        const cloak = await this.prisma.cloak.findUnique({
            where: { id },
            include: cloakInclude
        });
        return this.mapToProto(cloak);
    }

    async findMany(where: any, limit: number, offset: number) {
        const items = await this.prisma.cloak.findMany({
            where,
            take: limit,
            skip: offset,
            orderBy: { createdAt: 'desc' },
            include: cloakInclude
        });
        return items.map(item => this.mapToProto(item));
    }

    async count(where: any) {
        return this.prisma.cloak.count({ where });
    }

    async create(data: any, user: UserPayload) {
        console.log('DEBUG: Repository.create raw data:', JSON.stringify(data, null, 2));

        const segmentsJson = data.segmentsJson ?? data.segments_json;
        const segments = (segmentsJson && segmentsJson !== "") ? JSON.parse(segmentsJson) : [];

        let campaignId = data.campaignId ?? data.campaign_id;
        let teamId = data.teamId ?? data.team_id;
        let ownerId = data.ownerId ?? data.owner_id;
        const domainId = data.domainId ?? data.domain_id;

        // Auto-inject from user context if missing
        if (!ownerId && user.id) ownerId = user.id;

        if (user.scope === ScopeType.CAMPAIGN && user.contextId && !campaignId) {
            campaignId = user.contextId;
        } else if (user.scope === ScopeType.TEAM && user.contextId && !teamId) {
            teamId = user.contextId;
            // Often campaignId is also needed/present in team context in this system? 
            // In many cases team is under campaign.
        }

        const createData: any = {
            name: data.name,
            domainId: (domainId && domainId !== "") ? domainId : undefined,
            segments: {
                create: segments.map((seg: any) => {
                    const geo = typeof seg.geo === 'string' ? seg.geo : (seg.conditions?.geo || '');
                    return {
                        name: seg.name,
                        geo: geo,
                        branches: {
                            create: (seg.branches || []).map((br: any) => ({
                                platform: br.platform,
                                direction: br.direction,
                                pwaId: (br.pwaId && br.pwaId !== "") ? br.pwaId : (br.pwa_id && br.pwa_id !== "" ? br.pwa_id : undefined),
                                finalUrl: br.finalUrl || br.final_url || undefined,
                                prelanderId: br.prelanderId || br.prelander_id || undefined,
                                internalLander: br.internalLander ?? br.internal_lander ?? false,
                                redirectType: br.redirectType || br.redirect_type || 'no_redirect',
                                split: br.split || br.split_json || undefined,
                                sticky: br.sticky || br.sticky_json || undefined,
                                paramsTemplate: br.paramsTemplate || br.params_template_json || undefined,
                                carryUtms: br.carryUtms ?? br.carry_utms ?? true
                            }))
                        }
                    };
                })
            }
        };

        if (campaignId && campaignId !== "") createData.campaign = { connect: { id: campaignId } };
        if (teamId && teamId !== "") createData.team = { connect: { id: teamId } };
        if (ownerId && ownerId !== "") createData.owner = { connect: { id: ownerId } };

        console.log('DEBUG: Final createData to Prisma with User Context:', JSON.stringify(createData, null, 2));

        const created = await this.prisma.cloak.create({
            data: createData,
            include: cloakInclude
        });

        return this.mapToProto(created);
    }

    async update(id: string, data: any, user: UserPayload) {
        const rawSegments = data.segmentsJson || data.segments_json;
        const segments = rawSegments ? JSON.parse(rawSegments) : null;

        return this.prisma.$transaction(async (tx) => {
            if (segments) {
                await tx.cloakSegment.deleteMany({ where: { cloakId: id } });
            }

            const domainId = data.domainId || data.domain_id;
            let campaignId = data.campaignId || data.campaign_id;

            const updateData: any = {
                name: data.name,
                domainId: (domainId && domainId !== "") ? domainId : undefined,
            };

            if (segments) {
                updateData.segments = {
                    create: segments.map((seg: any) => {
                        const geo = typeof seg.geo === 'string' ? seg.geo : (seg.conditions?.geo || '');
                        return {
                            name: seg.name,
                            geo: geo,
                            branches: {
                                create: (seg.branches || []).map((br: any) => ({
                                    platform: br.platform,
                                    direction: br.direction,
                                    pwaId: (br.pwaId && br.pwaId !== "") ? br.pwaId : (br.pwa_id && br.pwa_id !== "" ? br.pwa_id : undefined),
                                    finalUrl: br.finalUrl || br.final_url || undefined,
                                    prelanderId: br.prelanderId || br.prelander_id || undefined,
                                    internalLander: br.internalLander ?? br.internal_lander ?? false,
                                    redirectType: br.redirectType || br.redirect_type || 'no_redirect',
                                    split: br.split || br.split_json || undefined,
                                    sticky: br.sticky || br.sticky_json || undefined,
                                    paramsTemplate: br.paramsTemplate || br.params_template_json || undefined,
                                    carryUtms: br.carryUtms ?? br.carry_utms ?? true
                                }))
                            }
                        };
                    })
                };
            }

            if (campaignId && campaignId !== "") {
                updateData.campaign = { connect: { id: campaignId } };
            }

            const updated = await tx.cloak.update({
                where: { id },
                data: updateData,
                include: cloakInclude
            });

            return this.mapToProto(updated);
        });
    }

    async delete(id: string) {
        return this.prisma.cloak.delete({ where: { id } });
    }
}
