import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import axios from 'axios';
import { ValidationModule } from './validation.module';

describe('Validation API (e2e)', () => {
    let app: INestApplication;
    let baseUrl: string;

    beforeAll(async () => {
        const moduleFixture: TestingModule = await Test.createTestingModule({
            imports: [ValidationModule],
        }).compile();

        app = moduleFixture.createNestApplication();
        await app.listen(0);
        baseUrl = await app.getUrl();
    });

    afterAll(async () => {
        await app.close();
    });

    it('should allow normal user agents', async () => {
        const response = await axios.get(`${baseUrl}/check-bot-or-vpn`, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Safari/537.36',
                'x-forwarded-for': '127.0.0.1'
            }
        });
        
        expect(response.status).toBe(200);
        expect(response.data.blocked).toBe(false);
    });

    it('should block static Facebook bot user agent', async () => {
        try {
            await axios.get(`${baseUrl}/check-bot-or-vpn`, {
                headers: {
                    'User-Agent': 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
                    'x-forwarded-for': '8.8.8.8'
                }
            });
            throw new Error('Should have returned 403');
        } catch (err: any) {
            expect(err.response).toBeDefined();
            expect(err.response.status).toBe(403);
            expect(err.response.data.blocked).toBe(true);
            expect(err.response.data.reason).toContain('bot_ua');
        }
    });

    it('should block specific messy Facebook bot user agent', async () => {
        try {
            await axios.get(`${baseUrl}/check-bot-or-vpn`, {
                headers: {
                    'User-Agent': `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_1) AppleWebKit/601.2.4 (KHTML, like Gecko) Version/9.0.1 Safari/601.2.4 facebookexternalhit/1.1 BIGO-baiguoyuan (SM-S911W__imoAndroidBeta__indigo__stable__2025.12.1028__Android__16__0__Epz3pXZi2oyqyUT2__1982763668222012947__25121028__CA__EN)`,
                    'x-forwarded-for': '8.8.8.8'
                }
            });
            throw new Error('Should have returned 403');
        } catch (err: any) {
            expect(err.response).toBeDefined();
            expect(err.response.status).toBe(403);
            expect(err.response.data.blocked).toBe(true);
            expect(err.response.data.reason).toContain('bot_ua');
        }
    });

    it('should block generic scraper bots', async () => {
        try {
            await axios.get(`${baseUrl}/check-bot-or-vpn`, {
                headers: {
                    'User-Agent': 'python-requests/2.26.0',
                    'x-forwarded-for': '8.8.8.8'
                }
            });
            throw new Error('Should have returned 403');
        } catch (err: any) {
            expect(err.response).toBeDefined();
            expect(err.response.status).toBe(403);
            expect(err.response.data.blocked).toBe(true);
            expect(err.response.data.reason).toContain('bot_ua');
        }
    });

    it('should block missing user agent', async () => {
        try {
            await axios.get(`${baseUrl}/check-bot-or-vpn`, {
                headers: {
                    'User-Agent': '    ',
                    'x-forwarded-for': '127.0.0.1'
                }
            });
            throw new Error('Should have returned 403');
        } catch (err: any) {
            expect(err.response).toBeDefined();
            expect(err.response.status).toBe(403);
            expect(err.response.data.blocked).toBe(true);
            expect(err.response.data.reason).toBe('missing_ua');
        }
    });
});
