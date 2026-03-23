import { Injectable, Logger } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import * as grpc from '@grpc/grpc-js';
import { CloakRepository } from './cloak.repository';
import { UserPayload } from '@pwa/shared';

@Injectable()
export class CloakService {
    private readonly logger = new Logger(CloakService.name);

    constructor(private readonly repo: CloakRepository) { }

    async resolveCloak(payload: any) {
        this.logger.log(`Resolving Cloak: ${payload.cloak_id}`);

        try {
            const cloak = await this.repo.findUnique(payload.cloak_id);

            if (!cloak) {
                throw new RpcException({
                    code: grpc.status.NOT_FOUND,
                    message: "Cloak not found."
                });
            }

            return {
                cloakId: cloak.id,
                segments: cloak.segments
            };

        } catch (error: any) {
            this.logger.error(`Failed resolving cloak: ${error.message}`);
            throw error;
        }
    }

    async createCloak(data: any, user: UserPayload) {
        try {
            this.validateSegments(data);
            return await this.repo.create(data, user);
        } catch (error: any) {
            this.logger.error(`Failed creating cloak: ${error.message}`);
            throw new RpcException({
                code: error instanceof RpcException ? (error as any).getError().code : grpc.status.INTERNAL,
                message: error.message
            });
        }
    }

    async updateCloak(data: any, user: UserPayload) {
        try {
            this.validateSegments(data);
            return await this.repo.update(data.id, data, user);
        } catch (error: any) {
            this.logger.error(`Failed updating cloak: ${error.message}`);
            throw new RpcException({
                code: error instanceof RpcException ? (error as any).getError().code : grpc.status.INTERNAL,
                message: error.message
            });
        }
    }

    private validateSegments(data: any) {
        const segmentsJson = data.segmentsJson ?? data.segments_json;
        if (!segmentsJson || segmentsJson === "") return;

        let segments: any[];
        try {
            segments = JSON.parse(segmentsJson);
        } catch (e) {
            return; // Repository will handle malformed JSON
        }

        const geos = segments
            .map(s => typeof s.geo === 'string' ? s.geo : (s.conditions?.geo || ''))
            .filter(g => g !== "");

        const uniqueGeos = new Set(geos);
        if (uniqueGeos.size !== geos.length) {
            throw new RpcException({
                code: grpc.status.INVALID_ARGUMENT,
                message: "Each segment must have a unique region (geo)."
            });
        }
    }

    async findOne(data: any) {
        const cloak = await this.repo.findUnique(data.id);
        if (!cloak) {
            throw new RpcException({
                code: grpc.status.NOT_FOUND,
                message: "Cloak not found"
            });
        }
        return cloak;
    }

    async findAll(data: any, user: UserPayload) {
        const where: any = {};
        if (data.campaign_id && data.campaign_id !== "") where.campaignId = data.campaign_id;
        if (data.team_id && data.team_id !== "") where.teamId = data.team_id;
        if (data.name && data.name !== "") where.name = { contains: data.name, mode: 'insensitive' };

        // If not system admin, restrict by user scope
        if (user.scope === 'CAMPAIGN') {
            where.campaignId = user.contextId;
        } else if (user.scope === 'TEAM') {
            where.teamId = user.contextId;
        }

        const limit = Number(data.limit) || 10;
        const offset = Number(data.offset) || 0;

        const [items, total] = await Promise.all([
            this.repo.findMany(where, limit, offset),
            this.repo.count(where)
        ]);

        return { items, total };
    }

    async deleteCloak(data: any) {
        try {
            await this.repo.delete(data.id);
            return {};
        } catch (error: any) {
            this.logger.error(`Failed deleting cloak: ${error.message}`);
            throw new RpcException({
                code: grpc.status.INTERNAL,
                message: error.message
            });
        }
    }
}
