import { Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CLIENT } from './redis.provider';
import { TelegramSession } from 'src/common/dto/telegram-session.dto';

const SESSION_TTL = 300; // 5 minutes

@Injectable()
export class TelegramSessionService {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  private key(token: string): string {
    return `tg:session:${token}`;
  }

  async create(token: string, session: TelegramSession): Promise<void> {
    await this.redis.set(this.key(token), JSON.stringify(session), 'EX', SESSION_TTL);
  }

  async get(token: string): Promise<TelegramSession | null> {
    const raw = await this.redis.get(this.key(token));
    return raw ? (JSON.parse(raw) as TelegramSession) : null;
  }

  async update(token: string, patch: Partial<TelegramSession>): Promise<void> {
    const existing = await this.get(token);
    if (!existing) return;
    const ttl = await this.redis.ttl(this.key(token));
    const updated = { ...existing, ...patch };
    await this.redis.set(this.key(token), JSON.stringify(updated), 'EX', Math.max(ttl, 1));
  }

  async delete(token: string): Promise<void> {
    await this.redis.del(this.key(token));
  }
}
