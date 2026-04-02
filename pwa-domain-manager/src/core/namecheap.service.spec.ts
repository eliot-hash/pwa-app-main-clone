import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { NamecheapService } from './namecheap.service';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeSandboxConfig(overrides: Record<string, string> = {}) {
    return {
        get: (key: string, fallback?: string) => {
            const env: Record<string, string> = {
                NAMECHEAP_API_USER: process.env.NAMECHEAP_API_USER || 'sandbox_user',
                NAMECHEAP_API_KEY: process.env.NAMECHEAP_API_KEY || 'sandbox_key',
                NAMECHEAP_CLIENT_IP: process.env.NAMECHEAP_CLIENT_IP || '127.0.0.1',
                NAMECHEAP_ENV: 'sandbox',
                ...overrides,
            };
            return env[key] ?? fallback;
        },
    };
}

// ---------------------------------------------------------------------------
// Unit tests — purchase is always mocked (real purchase costs money)
// ---------------------------------------------------------------------------

describe('NamecheapService — unit (mocked fetch)', () => {
    let service: NamecheapService;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                NamecheapService,
                { provide: ConfigService, useValue: makeSandboxConfig() },
            ],
        }).compile();

        service = module.get<NamecheapService>(NamecheapService);
    });

    afterEach(() => jest.restoreAllMocks());

    // -- purchaseDomain ------------------------------------------------------

    it('purchaseDomain: calls namecheap.domains.create and setCustomNameservers', async () => {
        const executeCommand = jest
            .spyOn(service as any, 'executeCommand')
            .mockResolvedValue({});

        await service.purchaseDomain('test-unit.com');

        expect(executeCommand).toHaveBeenCalledWith(
            'namecheap.domains.create',
            expect.objectContaining({ DomainName: 'test-unit.com' }),
        );
        expect(executeCommand).toHaveBeenCalledWith(
            'namecheap.domains.dns.setCustom',
            expect.objectContaining({ SLD: 'test-unit', TLD: 'com' }),
        );
    });

    // -- checkDomain ---------------------------------------------------------

    it('checkDomain: returns available=true and a numeric price', async () => {
        jest.spyOn(service as any, 'executeCommand').mockImplementation(
            async (cmd: string) => {
                if (cmd === 'namecheap.domains.check') {
                    return { DomainCheckResult: { _Available: 'true', _Domain: 'available-domain.com' } };
                }
                if (cmd === 'namecheap.users.getPricing') {
                    return {
                        UserGetPricingResult: {
                            ProductType: {
                                ProductCategory: {
                                    Product: {
                                        Price: { _YourPrice: '8.88', _Currency: 'USD' },
                                    },
                                },
                            },
                        },
                    };
                }
            },
        );

        const result = await service.checkDomain('available-domain.com');

        expect(result.hostname).toBe('available-domain.com');
        expect(result.available).toBe(true);
        expect(result.price).toBe(8.88);
        expect(result.currency).toBe('USD');
        expect(result.period).toBe('1 year');
    });

    it('checkDomain: returns available=false when domain is taken', async () => {
        jest.spyOn(service as any, 'executeCommand').mockImplementation(
            async (cmd: string) => {
                if (cmd === 'namecheap.domains.check') {
                    return { DomainCheckResult: { _Available: 'false' } };
                }
                return {};
            },
        );

        const result = await service.checkDomain('taken-domain.com');
        expect(result.available).toBe(false);
    });

    it('checkDomain: gracefully handles missing price data (defaults to 0)', async () => {
        jest.spyOn(service as any, 'executeCommand').mockResolvedValue({});

        const result = await service.checkDomain('no-price.com');
        expect(result.price).toBe(0);
    });

    // -- setCustomNameservers ------------------------------------------------

    it('setCustomNameservers: splits hostname into SLD + TLD correctly', async () => {
        const executeCommand = jest
            .spyOn(service as any, 'executeCommand')
            .mockResolvedValue({});

        await service.setCustomNameservers('example.io', ['ns1.test.com', 'ns2.test.com']);

        expect(executeCommand).toHaveBeenCalledWith(
            'namecheap.domains.dns.setCustom',
            expect.objectContaining({
                SLD: 'example',
                TLD: 'io',
                Nameservers: 'ns1.test.com,ns2.test.com',
            }),
        );
    });
});

// ---------------------------------------------------------------------------
// Integration tests — real Namecheap Sandbox API calls
// Only run when NAMECHEAP_API_USER + NAMECHEAP_API_KEY are set in env
// ---------------------------------------------------------------------------

const INTEGRATION = process.env.NAMECHEAP_API_USER && process.env.NAMECHEAP_API_KEY;

// eslint-disable-next-line jest/no-conditional-describe
(INTEGRATION ? describe : describe.skip)(
    'NamecheapService — integration (sandbox API)',
    () => {
        let service: NamecheapService;

        beforeAll(async () => {
            const module: TestingModule = await Test.createTestingModule({
                providers: [
                    NamecheapService,
                    { provide: ConfigService, useValue: makeSandboxConfig() },
                ],
            }).compile();

            service = module.get<NamecheapService>(NamecheapService);
        });

        it(
            'checkDomain: returns a real availability + price for a common domain',
            async () => {
                // Use a very unlikely but syntactically valid domain
                const hostname = `pwa-integ-test-${Date.now()}.com`;
                const result = await service.checkDomain(hostname);

                console.log('checkDomain result:', result);

                expect(result.hostname).toBe(hostname);
                expect(typeof result.available).toBe('boolean');
                // In sandbox, pricing may return 0 — just check the type
                expect(typeof result.price).toBe('number');
                expect(result.currency).toMatch(/^[A-Z]{3}$/);
                expect(result.period).toBe('1 year');
            },
            15_000, // allow 15s for real HTTP
        );

        // purchaseDomain is intentionally NOT tested against real Sandbox to
        // avoid accidentally registering domains. Use the mock test above.
    },
);
