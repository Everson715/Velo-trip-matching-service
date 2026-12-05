# VELO — Trip Matching, Pricing & Routes Service (`Velo-trip-matching-service`)

Microsserviço responsável pelo ciclo de vida de corridas, matching concorrente com lock otimista, precificação dinâmica e otimização de rotas do ecossistema **VELO**.

---

## Stack & Segurança
- **Linguagem / Framework:** TypeScript + NestJS 10 + Prisma ORM 5
- **Banco de Dados:** PostgreSQL 15 dedicado (`velo_trips`) com migrations versionadas (`prisma/migrations`) aplicadas automaticamente no boot (`prisma migrate deploy`)
- **Validação JWT:** Assíncrona via **JWKS** (`jwks-rsa` → `http://identity-driver:8000/api/v1/auth/certs`) exigindo algoritmo `RS256`, `issuer` (`velo-identity`), `audience` (`velo-ecosystem`) e `exp`
- **RBAC & IDOR:** `JwtAuthGuard` + `RolesGuard` (`PASSENGER` / `DRIVER`) + validação de propriedade em `status`, `cancel`, `arrive`, `start` e `complete` (`403 Forbidden`)
- **Concorrência:** Lock atômico condicional (`updateMany` com `WHERE status = oldStatus`) retornando `409 Conflict` em disputa simultânea
- **Container:** Multi-stage build (`node:20-alpine`), execução non-root (`USER node`)

---

## Diagramas UML

### Diagrama UML de Classes (Camadas & Inversão de Dependência)

```mermaid
classDiagram
    class MatchController {
        -MatchService matchService
        +requestTrip(user, CreateTripDto)
        +getStatus(user, tripId)
        +cancelTrip(user, tripId)
        +getAvailableTrips(lat, lng)
        +acceptTrip(user, AcceptMatchDto)
        +arriveTrip(user, tripId)
        +startTrip(user, tripId)
        +completeTrip(user, tripId, authHeader)
    }

    class PricingController {
        -PricingService pricingService
        +getZones()
        +calculateByEstimate(CalculateFareDto)
        +calculateFare(tripId)
    }

    class MatchService {
        -ITripRepository tripRepository
        -IPaymentGateway paymentGateway
        -PricingService pricingService
        +requestTrip(passengerId, CreateTripDto)
        +getStatusForUser(tripId, user)
        +acceptTrip(driverId, tripId)
        +arriveTrip(driverId, tripId)
        +startTrip(driverId, tripId)
        +completeTrip(driverId, tripId, authHeader)
    }

    class ITripRepository {
        <<interface>>
        +create(data) Trip
        +findById(id) Trip?
        +findAvailableTrips() Trip[]
        +assignDriverOptimistic(tripId, driverId) Trip?
        +updateStatusSafe(tripId, oldStatus, newStatus, data) Trip?
    }

    class IPaymentGateway {
        <<interface>>
        +capturePayment(tripId, amount, passengerId, authHeader) boolean
    }

    class PrismaTripRepository
    class StripePaymentGateway
    class PaymentIntegrationClient

    class Trip {
        <<entity>>
        +string id
        +string passenger_id
        +string? driver_id
        +TripStatus status
        +number estimated_price
        +number? final_price
    }

    MatchController --> MatchService
    MatchService --> ITripRepository
    MatchService --> IPaymentGateway
    MatchService --> PricingService
    PricingController --> PricingService
    PrismaTripRepository ..|> ITripRepository
    PrismaTripRepository --> Trip
    StripePaymentGateway ..|> IPaymentGateway
    StripePaymentGateway --> PaymentIntegrationClient
```

### Diagrama UML de Estados da Viagem (`TripStatus`)

```mermaid
stateDiagram-v2
    [*] --> SEARCHING : POST /match/request (PASSENGER)
    SEARCHING --> MATCHED : POST /match/accept (DRIVER · CAS Lock)
    SEARCHING --> CANCELLED : DELETE /match/cancel/:id (PASSENGER)
    MATCHED --> ARRIVED : PATCH /match/trip/:id/arrive (DRIVER)
    MATCHED --> CANCELLED : DELETE /match/cancel/:id (PASSENGER)
    ARRIVED --> IN_PROGRESS : PATCH /match/trip/:id/start (DRIVER)
    IN_PROGRESS --> COMPLETED : PATCH /match/trip/:id/complete (DRIVER → capture)
    COMPLETED --> [*]
    CANCELLED --> [*]
```

---

## Estrutura de Diretórios

```text
Velo-trip-matching-service/
├── Dockerfile                          # Multi-stage non-root (prisma migrate deploy + node dist/main.js)
├── .dockerignore / .gitignore / .env.example
├── prisma/
│   ├── schema.prisma                   # Models Trip e PricingZone + Enum TripStatus
│   └── migrations/20260628000000_init/migration.sql
├── src/
│   ├── main.ts                         # Global prefix api/v1 + ValidationPipe estrito
│   ├── auth/                           # JwtStrategy (JWKS), JwtAuthGuard, RolesGuard, Decorators
│   ├── application/
│   │   ├── controllers/                # MatchController, PricingController, RoutesController
│   │   └── dtos/                       # CreateTripDto, AcceptMatchDto, CalculateFareDto
│   ├── domain/
│   │   ├── entities/trip.entity.ts
│   │   ├── interfaces/                 # ITripRepository, IPricingRepository, IPaymentGateway
│   │   └── services/                   # MatchService, PricingService, RoutesService, EstimatesService
│   └── infrastructure/
│       ├── database/                   # PrismaService, PrismaTripRepository, PrismaPricingRepository
│       └── adapters/                   # PaymentIntegrationClient, StripePaymentGateway
└── test/match.e2e-spec.ts
```

---

## Variáveis de Ambiente

| Variável | Padrão | Descrição |
|---|---|---|
| `PORT` | `3000` | Porta HTTP interna |
| `DATABASE_URL` | `postgresql://velo_trips_user:...@velo-postgres-trips:5432/velo_trips?schema=public` | Conexão Prisma |
| `JWKS_URI` | `http://identity-driver:8000/api/v1/auth/certs` | Endpoint JWKS do IAM |
| `JWT_ISSUER` / `JWT_AUDIENCE` | `velo-identity` / `velo-ecosystem` | Validação estrita de claims |
| `PAYMENT_SERVICE_URL` | `http://payment-finance-service:8080/api/v1/payments/capture` | URL síncrona de captura |

---

## Endpoints e Exemplos `curl` (via API Gateway)

| Método | Rota | Papel (RBAC) | Descrição |
|---|---|---|---|
| `POST` | `/api/v1/match/request` | `PASSENGER` | Cria corrida (`SEARCHING`) |
| `GET` | `/api/v1/match/status/:trip_id` | Dono ou `ADMIN` | Consulta status (protegido contra IDOR) |
| `DELETE` | `/api/v1/match/cancel/:trip_id` | `PASSENGER` (dono) | Cancela corrida em `SEARCHING`/`MATCHED` |
| `GET` | `/api/v1/match/available-trips` | `DRIVER` | Lista corridas em `SEARCHING` |
| `POST` | `/api/v1/match/accept` | `DRIVER` | Aceita corrida com trava atômica (`409` se disputada) |
| `PATCH` | `/api/v1/match/trip/:id/arrive` | `DRIVER` (dono) | Transição `MATCHED → ARRIVED` |
| `PATCH` | `/api/v1/match/trip/:id/start` | `DRIVER` (dono) | Transição `ARRIVED → IN_PROGRESS` |
| `PATCH` | `/api/v1/match/trip/:id/complete` | `DRIVER` (dono) | Transição `IN_PROGRESS → COMPLETED` + `capturePayment` |
| `POST` | `/api/v1/pricing/calculate` | Autenticado | Calcula tarifa estimada com surge |
| `GET` | `/api/v1/pricing/zones` | Público | Lista zonas ativas de precificação |
| `POST` | `/api/v1/routes/optimize` | Autenticado | Otimização de rota |

```bash
# Solicitar corrida (PASSENGER)
curl -s -X POST http://localhost/api/v1/match/request \
  -H "Authorization: Bearer $PASSENGER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"origin_lat":-23.5505,"origin_lng":-46.6333,"dest_lat":-23.5615,"dest_lng":-46.6559,"estimated_price":28.50}'

# Aceitar corrida (DRIVER)
curl -s -X POST http://localhost/api/v1/match/accept \
  -H "Authorization: Bearer $DRIVER_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"tripId\":\"$TRIP_ID\"}"
```

---

## Execução e Testes

```bash
npm ci
npx prisma generate
npm run build
npm test          # 9 suites / 12 testes unitários Jest
```
