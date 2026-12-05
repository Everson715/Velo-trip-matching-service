import { Test, TestingModule } from '@nestjs/testing';
import { PricingService } from './pricing.service';
import { I_PRICING_REPOSITORY } from '../interfaces/pricing.repository.interface';

describe('PricingService', () => {
  let service: PricingService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PricingService,
        {
          provide: I_PRICING_REPOSITORY,
          useValue: {
            findActiveZones: jest.fn().mockResolvedValue([]),
            findById: jest.fn().mockResolvedValue(null),
          },
        },
      ],
    }).compile();

    service = module.get<PricingService>(PricingService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('calculates fare from estimate', async () => {
    const res = await service.calculateFromEstimate(10, 15, 'centro');
    expect(res.estimated_fare).toBeGreaterThan(0);
    expect(res.zone).toBe('centro');
  });
});
