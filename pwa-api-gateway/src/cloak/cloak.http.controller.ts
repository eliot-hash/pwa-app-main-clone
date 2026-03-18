import { Body, Controller, HttpCode, Post, Get, Put, Delete, Req, Param, UseGuards, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { CloakGrpcClient } from './cloak.grpc.client';
import { buildGrpcMetadata } from '../common/jwt-to-metadata';
import {
    PaginationQueryDto,
    CloakFiltersQueryDto,
    CreateCloakDto,
    UpdateCloakDto
} from '../../../pwa-shared/src';
import { JwtAuthGuard } from 'pwa-api-gateway/src/common/jwt-auth.guard';

@ApiBearerAuth()
@Controller('cloaks')
@UseGuards(JwtAuthGuard)
@ApiTags('Cloak Manager')
export class CloakHttpController {
    constructor(private readonly client: CloakGrpcClient) { }

    @Post()
    @HttpCode(200)
    @ApiOperation({ summary: 'Creates a new Cloak configuration.' })
    async create(@Body() data: CreateCloakDto, @Req() req: any) {
        const grpcData = {
            ...data,
            segmentsJson: data.segments ? JSON.stringify(data.segments) : undefined
        };
        return this.client.create(grpcData as any, buildGrpcMetadata(req));
    }

    @Get()
    @HttpCode(200)
    @ApiOperation({ summary: 'Retrieves all Cloak configurations with filters and pagination.' })
    async findAll(
        @Query() pagination: PaginationQueryDto,
        @Query() filters: CloakFiltersQueryDto,
        @Req() req: any
    ) {
        return this.client.findAll(pagination, filters, buildGrpcMetadata(req));
    }

    @Get(':id')
    @HttpCode(200)
    @ApiOperation({ summary: 'Retrieves a single Cloak configuration by ID.' })
    async findOne(@Param('id') id: string, @Req() req: any) {
        return this.client.findOne(id, buildGrpcMetadata(req));
    }

    @Put(':id')
    @HttpCode(200)
    @ApiOperation({ summary: 'Updates an existing Cloak configuration.' })
    async update(@Param('id') id: string, @Body() data: any, @Req() req: any) {
        const grpcData = {
            ...data,
            id,
            segmentsJson: data.segments ? JSON.stringify(data.segments) : undefined
        };
        return this.client.update(id, grpcData, buildGrpcMetadata(req));
    }

    @Delete(':id')
    @HttpCode(200)
    @ApiOperation({ summary: 'Deletes a Cloak configuration.' })
    async delete(@Param('id') id: string, @Req() req: any) {
        return this.client.delete(id, buildGrpcMetadata(req));
    }
}
