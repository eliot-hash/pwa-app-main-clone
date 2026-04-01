import { Controller, Get, Req, Res, HttpCode } from '@nestjs/common';
import { Request, Response } from 'express';
import { ValidationService } from './validation.service';

@Controller()
export class ValidationController {
    constructor(private readonly validationService: ValidationService) {}

    @Get('check-bot-or-vpn')
    @HttpCode(200)
    async check(@Req() req: Request, @Res() res: Response) {
        let ip = req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || req.ip || '';
        if (Array.isArray(ip)) ip = ip[0];
        ip = ip.split(',')[0].trim();

        const result = await this.validationService.validate(req.headers as any, ip);
        if (!result.allowed) {
            return res.status(403).json({ blocked: true, reason: result.reason });
        }
        return res.status(200).json({ blocked: false });
    }
}
