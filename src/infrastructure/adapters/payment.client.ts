import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { lastValueFrom } from 'rxjs';

@Injectable()
export class PaymentIntegrationClient {
  private readonly logger = new Logger(PaymentIntegrationClient.name);

  constructor(private readonly httpService: HttpService) {}

  async capturePayment(
    tripId: string,
    finalAmount: number,
    passengerId: string,
    authHeader?: string,
  ): Promise<boolean> {
    try {
      this.logger.log(`Initiating payment capture for trip ${tripId} with amount ${finalAmount}`);

      const payload = {
        tripId,
        amount: finalAmount,
        passengerId,
      };

      const paymentServiceUrl =
        process.env.PAYMENT_SERVICE_URL || 'http://payment-finance-service:8080/api/v1/payments/capture';

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Idempotency-Key': tripId,
      };
      if (authHeader) {
        headers['Authorization'] = authHeader;
      }

      const response = await lastValueFrom(
        this.httpService.post(paymentServiceUrl, payload, {
          headers,
          timeout: 5000,
        }),
      );

      if (response.status === 200 || response.status === 201) {
        this.logger.log(`Payment captured successfully for trip ${tripId}`);
        return true;
      }
      return false;
    } catch (error: any) {
      this.logger.error(`Failed to capture payment for trip ${tripId}: ${error.message}`);
      return false;
    }
  }
}
