import { Injectable, Logger } from '@nestjs/common';

const BOT_UA_PATTERNS = [
    /bot/i, /crawler/i, /spider/i, /scraper/i,
    /curl/i, /wget/i, /python-requests/i, /go-http-client/i,
    /java\//i, /axios/i, /node-fetch/i, /okhttp/i,
    /headlesschrome/i, /phantomjs/i, /selenium/i,
];

const VPN_IP_TYPES = new Set(['vpn', 'tor', 'bot', 'proxy']);

@Injectable()
export class ValidationService {
    private readonly logger = new Logger(ValidationService.name);

    validate(headers: Record<string, string | string[] | undefined>): { allowed: boolean; reason?: string } {
        const userAgent = this.getHeader(headers, 'user-agent');

        if (!userAgent || userAgent.trim().length < 5) {
            return { allowed: false, reason: 'missing_ua' };
        }

        for (const pattern of BOT_UA_PATTERNS) {
            if (pattern.test(userAgent)) {
                return { allowed: false, reason: `bot_ua: ${userAgent.slice(0, 80)}` };
            }
        }

        const cfIpType = this.getHeader(headers, 'cf-iptype')?.toLowerCase();
        if (cfIpType && VPN_IP_TYPES.has(cfIpType)) {
            return { allowed: false, reason: `cf_ip_type: ${cfIpType}` };
        }

        const cfThreat = this.getHeader(headers, 'cf-threat-score');
        if (cfThreat && parseInt(cfThreat, 10) > 30) {
            return { allowed: false, reason: `cf_threat_score: ${cfThreat}` };
        }

        return { allowed: true };
    }

    private getHeader(headers: Record<string, string | string[] | undefined>, name: string): string | undefined {
        const val = headers[name];
        if (Array.isArray(val)) return val[0];
        return val;
    }
}
