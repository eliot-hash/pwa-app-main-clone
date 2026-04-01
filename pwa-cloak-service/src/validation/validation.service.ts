import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import axios from 'axios';

const BOT_UA_PATTERNS = [
    /bot/i, /crawler/i, /spider/i, /scraper/i,
    /curl/i, /wget/i, /python-requests/i, /go-http-client/i,
    /java\//i, /axios/i, /node-fetch/i, /okhttp/i,
    /headlesschrome/i, /phantomjs/i, /selenium/i,
    /facebookexternalhit/i, /facebot/i, /facebookcatalog/i,
];

const VPN_IP_TYPES = new Set(['vpn', 'tor', 'bot', 'proxy']);

interface IpCacheEntry {
    blocked: boolean;
    reason?: string;
    expiresAt: number;
}

@Injectable()
export class ValidationService implements OnModuleInit {
    private readonly logger = new Logger(ValidationService.name);
    private readonly ipCache = new Map<string, IpCacheEntry>();
    private dynamicBotUAs: RegExp[] = [];

    async onModuleInit() {
        await this.fetchDynamicBotUAs();
    }

    private async fetchDynamicBotUAs() {
        try {
            const url = 'https://explore.whatismybrowser.com/useragents/explore/software_name/facebook-bot/';
            const response = await axios.get(url, {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
                },
                timeout: 3000
            });
            
            const html = response.data;
            const regex = /<td class="useragent">\s*<a href="[^"]+">([^<]+)<\/a>/g;
            let match;
            let count = 0;
            while ((match = regex.exec(html)) !== null) {
                const uaStr = match[1].trim();
                if (uaStr) {
                    const escapedUa = uaStr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                    this.dynamicBotUAs.push(new RegExp(escapedUa, 'i'));
                    count++;
                }
            }
            this.logger.log(`Successfully scraped and loaded ${count} dynamic Facebook bot user agents.`);
        } catch (error: any) {
            this.logger.error(`Failed to fetch dynamic bot user agents: ${error.message}`);
        }
    }

    async validate(headers: Record<string, string | string[] | undefined>, ip: string): Promise<{ allowed: boolean; reason?: string }> {
        const userAgent = this.getHeader(headers, 'user-agent');

        if (!userAgent || userAgent.trim().length < 5) {
            return { allowed: false, reason: 'missing_ua' };
        }

        for (const pattern of BOT_UA_PATTERNS) {
            if (pattern.test(userAgent)) {
                return { allowed: false, reason: `bot_ua: ${userAgent.slice(0, 80)}` };
            }
        }

        for (const pattern of this.dynamicBotUAs) {
            if (pattern.test(userAgent)) {
                return { allowed: false, reason: `dynamic_bot_ua: ${userAgent.slice(0, 80)}` };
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

        if (ip) {
            const now = Date.now();
            const cached = this.ipCache.get(ip);
            if (cached && cached.expiresAt > now) {
                if (cached.blocked) {
                    return { allowed: false, reason: cached.reason };
                }
            } else {
                try {
                    const response = await axios.get(`http://ip-api.com/json/${ip}?fields=status,proxy,hosting,org,isp`, { timeout: 3000 });
                    if (response.data && response.data.status === 'success') {
                        const isHosting = response.data.proxy || response.data.hosting;
                        
                        const org = (response.data.org || '').toLowerCase();
                        const isp = (response.data.isp || '').toLowerCase();
                        const forbiddenOrgTokens = [
                            'amazon', 'aws', 'cloudflare', 'digitalocean', 'google', 
                            'azure', 'alibaba', 'hetzner', 'linode', 'ovh', 'choopa', 'vultr',
                            'facebook', 'meta platforms', 'twitter', 'bytedance', 'tiktok', 'telegram', 'tencent'
                        ];
                        const isForbiddenOrg = forbiddenOrgTokens.some(token => org.includes(token) || isp.includes(token));

                        if (isHosting || isForbiddenOrg) {
                            const reasonText = isForbiddenOrg ? `cloud_datacenter_ip: ${org || isp}` : 'api_vpn_or_proxy_ip';
                            this.ipCache.set(ip, { blocked: true, reason: reasonText, expiresAt: now + 24 * 60 * 60 * 1000 });
                            return { allowed: false, reason: reasonText };
                        } else {
                            this.ipCache.set(ip, { blocked: false, expiresAt: now + 24 * 60 * 60 * 1000 });
                        }
                    }
                } catch (error: any) {
                    this.logger.error(`Failed to check IP ${ip} via ip-api.com: ${error.message}`);
                }
            }
        }

        return { allowed: true };
    }

    private getHeader(headers: Record<string, string | string[] | undefined>, name: string): string | undefined {
        const val = headers[name];
        if (Array.isArray(val)) return val[0];
        return val;
    }
}
