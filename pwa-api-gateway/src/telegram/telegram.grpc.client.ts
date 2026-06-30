import { Inject, Injectable } from '@nestjs/common';
import { ClientGrpc } from '@nestjs/microservices';
import { Metadata } from '@grpc/grpc-js';
import { lastValueFrom, Observable } from 'rxjs';

interface TelegramGrpcService {
    InitSession(data: any, md?: Metadata): Observable<any>;
    GetSessionStatus(data: any, md?: Metadata): Observable<any>;
    HandleWebhook(data: any, md?: Metadata): Observable<any>;
    UnlinkTelegram(data: any, md?: Metadata): Observable<any>;
}

@Injectable()
export class TelegramGrpcClient {
    private svc!: TelegramGrpcService;

    constructor(@Inject('TELEGRAM_GRPC') private client: ClientGrpc) {}

    onModuleInit() {
        this.svc = this.client.getService<TelegramGrpcService>('TelegramService');
    }

    // All four methods are called from HTTP handlers without request metadata —
    // new Metadata() to prevent grpc-js callOptions.interceptors crash
    async initSession(token: string, mode: string, userId?: string, inviteToken?: string): Promise<{ botUrl: string }> {
        return lastValueFrom(this.svc.InitSession({ token, mode, userId: userId ?? '', inviteToken: inviteToken ?? '' }, new Metadata()));
    }

    async getSessionStatus(token: string): Promise<any> {
        return lastValueFrom(this.svc.GetSessionStatus({ token }, new Metadata()));
    }

    async handleWebhook(body: string): Promise<{ ok: boolean }> {
        return lastValueFrom(this.svc.HandleWebhook({ body }, new Metadata()));
    }

    async unlinkTelegram(userId: string): Promise<{ success: boolean; message: string }> {
        return lastValueFrom(this.svc.UnlinkTelegram({ userId }, new Metadata()));
    }
}
