import { Controller, Get, Post, Param, Body, UseGuards } from '@nestjs/common';
import { PricingService } from '../../domain/services/pricing.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { CalculateFareDto } from '../dtos/pricing.dto';

@Controller('pricing')
export class PricingController {
  constructor(private readonly pricingService: PricingService) {}

  @Get('zones')
  async getZones() {
    return this.pricingService.getZones();
  }

  @Post('calculate')
  @UseGuards(JwtAuthGuard)
  async calculateByEstimate(@Body() dto: CalculateFareDto) {
    return this.pricingService.calculateFromEstimate(dto.distanceKm, dto.timeMinutes, dto.zone);
  }

  @Get('calculate/:tripId')
  @UseGuards(JwtAuthGuard)
  async calculateFare(@Param('tripId') tripId: string) {
    return this.pricingService.calculateFareByTripId(tripId);
  }
}
