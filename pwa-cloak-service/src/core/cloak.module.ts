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

const PROTO_DIR = process.env.PROTO_DIR
    ? (isAbsolute(process.env.PROTO_DIR) ? process.env.PROTO_DIR : join(process.cwd(), process.env.PROTO_DIR))
    : join(process.cwd(), '..', 'pwa-protos');
const AUTH_PROTO_DIR = join(PROTO_DIR, 'protos', 'auth.proto');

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
                        includeDirs: [join(PROTO_DIR, 'protos')],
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
