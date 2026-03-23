import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { CloakController } from './cloak.controller';
import { CloakService } from './cloak.service';
import { CloakRepository } from './cloak.repository';
import { PrismaModule } from '@pwa/prisma';
import { GrpcAuthModule } from '@pwa/shared';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { join, isAbsolute } from 'path';
import { ValidationModule } from '../validation/validation.module';

const BASE_DIR = process.env.PROTO_DIR || process.cwd();
const AUTH_PROTO_DIR = join(BASE_DIR, 'protos', 'auth.proto');
const INCLUDE_DIR = join(BASE_DIR, 'protos');

@Module({
    imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        PrismaModule,
        GrpcAuthModule,
        ValidationModule,
        ClientsModule.register([
            {
                name: 'AUTH_PACKAGE',
                transport: Transport.GRPC,
                options: {
                    package: 'auth.v1',
                    protoPath: AUTH_PROTO_DIR,
                    url: process.env.AUTH_SERVICE_GRPC_URL || 'localhost:50051',
                    loader: {
                        includeDirs: [INCLUDE_DIR],
                        keepCase: false,
                        longs: String,
                        enums: String,
                        defaults: true,
                        oneofs: true,
                    },
                },
            },
        ]),
    ],
    controllers: [CloakController],
    providers: [CloakService, CloakRepository],
    exports: [CloakService],
})
export class CloakModule { }
