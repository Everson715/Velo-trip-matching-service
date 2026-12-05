import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, ConflictException } from '@nestjs/common';
import { MatchService } from './match.service';
import { PricingService } from './pricing.service';
import { I_TRIP_REPOSITORY } from '../interfaces/trip.repository.interface';
import { I_PAYMENT_GATEWAY } from '../interfaces/payment.gateway.interface';
import { TripStatus } from '../entities/trip.entity';

describe('MatchService', () => {
  let service: MatchService;
  const tripRepo = {
    create: jest.fn(),
    findById: jest.fn(),
    findAvailableTrips: jest.fn(),
    update: jest.fn(),
    assignDriverOptimistic: jest.fn(),
    updateStatusSafe: jest.fn(),
  };
  const paymentGateway = {
    capturePayment: jest.fn(),
  };
  const pricingService = {
    calculateFare: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MatchService,
        { provide: I_TRIP_REPOSITORY, useValue: tripRepo },
        { provide: I_PAYMENT_GATEWAY, useValue: paymentGateway },
        { provide: PricingService, useValue: pricingService },
      ],
    }).compile();

    service = module.get<MatchService>(MatchService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('throws ConflictException when optimistic driver assignment fails', async () => {
    tripRepo.assignDriverOptimistic.mockResolvedValue(null);
    await expect(service.acceptTrip('drv-1', 'trip-1')).rejects.toThrow(ConflictException);
  });

  it('blocks IDOR access on getStatusForUser for unrelated user', async () => {
    tripRepo.findById.mockResolvedValue({
      id: 'trip-1',
      passenger_id: 'pax-1',
      driver_id: 'drv-1',
      status: TripStatus.MATCHED,
    });
    await expect(
      service.getStatusForUser('trip-1', { userId: 'other-user', roles: ['passenger'] }),
    ).rejects.toThrow(ForbiddenException);
  });
});
