# VELO — Trip Matching, Pricing & Routes Service (`Velo-trip-matching-service`)

Microsserviço responsável pelo ciclo de vida de corridas (máquina de estados), matching concorrente, precificação e rotas no ecossistema **VELO**.

## Stack & Segurança
- **Linguagem / Framework:** TypeScript + NestJS 10 + Prisma ORM 5
- **Banco de Dados:** PostgreSQL 15 dedicado (`velo_trips`) com migrations versionadas (`prisma/migrations`) aplicadas automaticamente no boot (`prisma migrate deploy`)
- **Autenticação & RBAC:** Validação assíncrona RS256 via **JWKS** (`jwks-rsa` apontando para `/api/v1/auth/certs`) com validação estrita de `issuer`, `audience` e `exp`; `RolesGuard` (`PASSENGER` / `DRIVER`) e checagem de **IDOR** (`403 Forbidden`)
- **Concorrência:** Lock otimista atômico via `updateMany` condicional (`assignDriverOptimistic` e `updateStatusSafe`) retornando `409 Conflict` em disputa simultânea
- **Container:** Multi-stage build (`node:20-alpine`), execução non-root (`USER node`)

## Arquitetura em Camadas
- **Aplicação (`src/application`):** `MatchController`, `PricingController`, `RoutesController`, `EstimatesController` e DTOs com `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`).
- **Domínio (`src/domain`):** Entidade `Trip`, máquina de estados (`SEARCHING → MATCHED → ARRIVED → IN_PROGRESS → COMPLETED | CANCELLED`), `MatchService`, `PricingService`, `RoutesService` e interfaces de repositório/gateway.
- **Infraestrutura (`src/infrastructure`, `src/auth`):** `PrismaTripRepository`, `PrismaPricingRepository`, `PaymentIntegrationClient` (integração HTTP síncrona com `X-Idempotency-Key` e repasse de `Authorization` para `payment-finance-service`), `JwtStrategy` e `RolesGuard`.

## Principais Endpoints (via API Gateway `/api/v1`)

| Método | Rota | Papel (RBAC) | Descrição |
|---|---|---|---|
| `POST` | `/api/v1/match/request` | `PASSENGER` | Solicita nova corrida (`SEARCHING`) |
| `GET` | `/api/v1/match/status/:trip_id` | Dono (`PASSENGER`/`DRIVER`) ou `ADMIN` | Consulta status da corrida (protegido contra IDOR) |
| `DELETE` | `/api/v1/match/cancel/:trip_id` | `PASSENGER` (dono) | Cancela corrida em `SEARCHING`/`MATCHED` |
| `GET` | `/api/v1/match/available-trips` | `DRIVER` | Lista corridas em busca (`SEARCHING`) |
| `POST` | `/api/v1/match/accept` | `DRIVER` | Aceita corrida com trava atômica (`409` se já aceita) |
| `PATCH` | `/api/v1/match/trip/:trip_id/arrive` | `DRIVER` (dono) | `MATCHED → ARRIVED` |
| `PATCH` | `/api/v1/match/trip/:trip_id/start` | `DRIVER` (dono) | `ARRIVED → IN_PROGRESS` |
| `PATCH` | `/api/v1/match/trip/:trip_id/complete` | `DRIVER` (dono) | `IN_PROGRESS → COMPLETED` e aciona captura de pagamento |
| `POST` | `/api/v1/pricing/calculate` | Autenticado | Calcula estimativa de tarifa com surge |
| `GET` | `/api/v1/pricing/zones` | Público | Lista zonas ativas de precificação |
| `POST` | `/api/v1/routes/optimize` | Autenticado | Otimização de rota |

## Testes & Build

```bash
npm run build
npm test
```
Suite Jest cobre controllers, `MatchService` (lock otimista `409` e IDOR `403`), `PricingService`, `RoutesService` e `EstimatesService`.
