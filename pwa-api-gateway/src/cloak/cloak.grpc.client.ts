import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { ClientGrpc } from '@nestjs/microservices';
import { firstValueFrom } from 'rxjs';
import { Metadata } from '@grpc/grpc-js';

@Injectable()
export class CloakGrpcClient implements OnModuleInit {
    private cloakService: any;

    constructor(@Inject('CLOAK_SERVICE_GRPC') private client: ClientGrpc) { }

    onModuleInit() {
        this.cloakService = this.client.getService<any>('CloakService');
    }

    async create(data: any, metadata: Metadata): Promise<any> {
        return firstValueFrom(this.cloakService.CreateCloak(data, metadata));
    }

    async findAll(pagination: any, filters: any, metadata: Metadata): Promise<any> {
        return firstValueFrom(this.cloakService.FindAll({ ...pagination, ...filters }, metadata));
    }

    async findOne(id: string, metadata: Metadata): Promise<any> {
        return firstValueFrom(this.cloakService.FindOne({ id }, metadata));
    }

    async update(id: string, data: any, metadata: Metadata): Promise<any> {
        return firstValueFrom(this.cloakService.UpdateCloak({ id, ...data }, metadata));
    }

    async delete(id: string, metadata: Metadata): Promise<any> {
        return firstValueFrom(this.cloakService.DeleteCloak({ id }, metadata));
    }

    async resolveCloak(data: any, metadata: Metadata): Promise<any> {
        return firstValueFrom(this.cloakService.ResolveCloak(data, metadata));
    }
}
