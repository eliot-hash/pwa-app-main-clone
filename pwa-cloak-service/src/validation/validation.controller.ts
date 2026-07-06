import { Controller, Get, Req, Res, HttpCode } from '@nestjs/common';
import { Request, Response } from 'express';
import { ValidationService } from './validation.service';
import { GeoDecisionRepository } from './geo-decision.repository';

@Controller()
export class ValidationController {
    constructor(
        private readonly validationService: ValidationService,
        private readonly geoRepo: GeoDecisionRepository,
    ) {}

    private clientIp(req: Request): string {
        let ip = req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || req.ip || '';
        if (Array.isArray(ip)) ip = ip[0];
        return ip.split(',')[0].trim();
    }

    // Bot / VPN / proxy only (host-agnostic). Kept for backward compatibility.
    @Get('check-bot-or-vpn')
    @HttpCode(200)
    async check(@Req() req: Request, @Res() res: Response) {
        const result = await this.validationService.validate(req.headers as any, this.clientIp(req));
        if (!result.allowed) {
            return res.status(403).json({ blocked: true, reason: result.reason });
        }
        return res.status(200).json({ blocked: false });
    }

    /**
     * Full cloak decision for the single catch-all cloak-nginx (one auth_request):
     * bot/VPN/proxy AND the per-PWA geo gate. 403 = show the white page, 200 =
     * proxy to the PWA template. Host + country arrive from the nginx subrequest
     * (X-Cloak-Host / CF-IPCountry).
     */
    @Get('decide')
    @HttpCode(200)
    async decide(@Req() req: Request, @Res() res: Response) {
        const bot = await this.validationService.validate(req.headers as any, this.clientIp(req));
        if (!bot.allowed) {
            return res.status(403).json({ blocked: true, reason: bot.reason });
        }

        const rawHost = (req.headers['x-cloak-host'] ||
            req.headers['x-forwarded-host'] ||
            req.headers['host'] ||
            '') as string;
        const host = String(rawHost).split(',')[0].split(':')[0].trim().toLowerCase();
        const country = String(req.headers['cf-ipcountry'] || '').toUpperCase();

        const geos = await this.geoRepo.allowedGeosForHost(host);
        // Unknown host (no live PWA) or no geo restriction → don't block.
        if (geos && geos.length > 0 && country && country !== 'XX' && !geos.includes(country)) {
            return res.status(403).json({ blocked: true, reason: `geo_not_allowed: ${country}` });
        }

        return res.status(200).json({ blocked: false });
    }
}
