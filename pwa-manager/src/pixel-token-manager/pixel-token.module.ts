import { Module } from '@nestjs/common';
import { PixelTokenController } from './pixel-token.controller';
import { PixelTokenRepository } from './pixel-token.repository';
import { PixelTokenService } from "./pixel-token.core.service";
import { PrismaModule, PrismaService } from "../../../pwa-prisma/src";
import { GrpcAuthModule } from "../../../pwa-shared/src/modules/auth/grpc-auth.module";
import { GrpcAuthInterceptor } from "../../../pwa-shared/src";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { ClientsModule, Transport } from "@nestjs/microservices";
import { join, isAbsolute } from "path";
import { IsPixelTokenExistsInterceptor } from "../common/interceptors/is-pxiel-token-exists.interceptor";


const PROTO_DIR = process.env.PROTO_DIR ? (isAbsolute(process.env.PROTO_DIR) ? process.env.PROTO_DIR : join(process.cwd(), process.env.PROTO_DIR)) : join(process.cwd(), '..', 'pwa-protos');
const AUTH_PROTO_DIR = join(PROTO_DIR, 'protos', 'auth.proto');
@Module({
    imports: [
        GrpcAuthModule,
        PrismaModule,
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
    controllers: [PixelTokenController],
    providers: [
        IsPixelTokenExistsInterceptor,
        { provide: APP_INTERCEPTOR, useClass: GrpcAuthInterceptor },
        PixelTokenService,
        PixelTokenRepository
    ],
    exports: [PixelTokenService],
})
export class PixelTokenModule { }