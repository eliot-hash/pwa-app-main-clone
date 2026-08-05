import { Injectable, Logger, HttpException, HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class CloudflareService {
  private readonly logger = new Logger(CloudflareService.name);
  private readonly apiToken: string;
  private readonly accountId: string;
  private readonly baseUrl = 'https://api.cloudflare.com/client/v4';

  constructor(private readonly configService: ConfigService) {
    this.apiToken = this.configService.get<string>('CLOUDFLARE_API_TOKEN') as string;
    this.accountId = this.configService.get<string>('CLOUDFLARE_ACCOUNT_ID') as string;
  }

  private async request(method: string, path: string, body?: any): Promise<any> {
    if (!this.apiToken) {
      throw new HttpException('Cloudflare API Token missing', HttpStatus.INTERNAL_SERVER_ERROR);
    }

    const url = `${this.baseUrl}${path}`;
    const headers = {
      'Authorization': `Bearer ${this.apiToken}`,
      'Content-Type': 'application/json',
    };

    try {
      const response = await fetch(url, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
      });

      const data = await response.json();

      if (!data.success) {
        this.logger.error(`Cloudflare API error (${path}): \n${JSON.stringify(data.errors)}`);
        throw new HttpException(
          data.errors?.[0]?.message || 'Cloudflare API error',
          HttpStatus.BAD_REQUEST,
        );
      }

      return data.result;
    } catch (error) {
      if (error instanceof HttpException) throw error;
      this.logger.error(`Failed to call Cloudflare API ${path}`, error);
      throw new HttpException('Cloudflare communication failure', HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  async createZone(domain: string): Promise<{ id: string; name_servers: string[] }> {
    this.logger.log(`Creating Cloudflare zone for ${domain}...`);
    try {
      return await this.request('POST', '/zones', {
        name: domain,
        account: { id: this.accountId },
        jump_start: true,
      });
    } catch (error) {
      // A zone left over from a previously failed purchase makes Cloudflare
      // reject the create with 1061 "already exists" — reuse that zone so a
      // retry can proceed instead of dying here.
      const existing = await this.getZone(domain).catch(() => null);
      if (existing) {
        this.logger.warn(`Zone for ${domain} already exists, reusing it`);
        return existing;
      }
      throw error;
    }
  }

  async getZone(domain: string): Promise<{ id: string; name_servers: string[] } | null> {
    const zones = await this.request('GET', `/zones?name=${domain}`);
    return zones?.[0] ?? null;
  }

  async createDnsRecord(zoneId: string, data: { type: string; name: string; content: string; proxied?: boolean }): Promise<any> {
    this.logger.log(`Creating DNS ${data.type} record for ${data.name} in zone ${zoneId}...`);
    return this.request('POST', `/zones/${zoneId}/dns_records`, {
      ...data,
      ttl: 60,
      proxied: data.proxied ?? true,
    });
  }

  async updateSslMode(zoneId: string, mode: 'off' | 'flexible' | 'full' | 'strict'): Promise<any> {
    this.logger.log(`Setting SSL mode to ${mode} for zone ${zoneId}...`);
    return this.request('PATCH', `/zones/${zoneId}/settings/ssl`, {
      value: mode,
    });
  }

  async getZoneId(domain: string): Promise<string | null> {
    const zones = await this.request('GET', `/zones?name=${domain}`);
    return zones?.[0]?.id || null;
  }

  getOriginIp(): string {
    return this.configService.get<string>('ORIGIN_IP') || 
           '187.77.242.120';
  }
}
