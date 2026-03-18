import { Module } from '@nestjs/common';
import { CloakGrpcClient } from './cloak.grpc.client';
import { CloakHttpController } from './cloak.http.controller';
import { ClientsModule } from '@nestjs/microservices';
import { cloakClient } from '../common/grpc.factory';

@Module({
    providers: [CloakGrpcClient],
    controllers: [CloakHttpController],
    exports: [CloakGrpcClient],
})
export class CloakModule { }
