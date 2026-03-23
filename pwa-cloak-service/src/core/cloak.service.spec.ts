import { Test, TestingModule } from '@nestjs/testing';
import { CloakService } from './cloak.service';
import { CloakRepository } from './cloak.repository';
import { RpcException } from '@nestjs/microservices';

describe('CloakService (Logic Verification)', () => {
    let service: CloakService;
    let repository: CloakRepository;

    const mockCloakRepository = {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
    };

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                CloakService,
                {
                    provide: CloakRepository,
                    useValue: mockCloakRepository,
                },
            ],
        }).compile();

        service = module.get<CloakService>(CloakService);
        repository = module.get<CloakRepository>(CloakRepository);
    });

    afterEach(() => {
        jest.clearAllMocks();
    });

    it('should correctly return cloak configuration segments', async () => {
        const mockCloak = {
            id: 'cloak-123',
            name: 'Test Cloak',
            segments: [
                {
                    id: 'seg-1',
                    priority: 1,
                    conditions: {},
                    branches: [
                        {
                            id: 'br-ios',
                            platform: 'ios',
                            finalUrl: 'https://test-ios.com',
                            redirectType: 'http_302',
                            direction: 'LINK',
                        }
                    ]
                }
            ]
        };

        mockCloakRepository.findUnique.mockResolvedValue(mockCloak);

        const payload = { cloak_id: 'cloak-123' };

        const result = await service.resolveCloak(payload);

        expect(result).toBeDefined();
        expect(result.cloakId).toBe('cloak-123');
        expect(result.segments).toHaveLength(1);
        expect(result.segments[0].id).toBe('seg-1');
    });

    it('should throw RpcException if Cloak is not found', async () => {
        mockCloakRepository.findUnique.mockResolvedValue(null);
        await expect(service.resolveCloak({ cloak_id: 'invalid-id' })).rejects.toThrow(RpcException);
    });

    const mockUser: any = { id: 'user-1', email: 'test@test.com' };

    it('should create a new cloak', async () => {
        const createDto = { name: 'New Cloak', campaign_id: 'camp-1' };
        mockCloakRepository.create.mockResolvedValue({ id: 'cloak-new', ...createDto });

        const result = await service.createCloak(createDto, mockUser);

        expect(result.id).toBe('cloak-new');
        expect(mockCloakRepository.create).toHaveBeenCalledWith(createDto, mockUser);
    });

    it('should update an existing cloak', async () => {
        const updateDto = { id: 'cloak-1', name: 'Updated Name' };
        mockCloakRepository.update.mockResolvedValue({ ...updateDto });

        const result = await service.updateCloak(updateDto, mockUser);

        expect(result.name).toBe('Updated Name');
        expect(mockCloakRepository.update).toHaveBeenCalledWith('cloak-1', updateDto, mockUser);
    });
});
