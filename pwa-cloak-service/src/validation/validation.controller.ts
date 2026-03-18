import { Controller, Get, Req, Res, HttpCode } from '@nestjs/common';
import { Request, Response } from 'express';
import { ValidationService } from './validation.service';

@Controller()
export class ValidationController {
    constructor(private readonly validationService: ValidationService) {}

    @Get('check-bot-or-vpn')
    @HttpCode(200)
    check(@Req() req: Request, @Res() res: Response) {
        const result = this.validationService.validate(req.headers as any);
        if (!result.allowed) {
            return res.status(403).json({ blocked: true, reason: result.reason });
        }
        return res.status(200).json({ blocked: false });
    }
}
