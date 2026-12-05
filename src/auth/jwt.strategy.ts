import { ExtractJwt, Strategy } from 'passport-jwt';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable } from '@nestjs/common';
import { passportJwtSecret } from 'jwks-rsa';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor() {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      issuer: process.env.JWT_ISSUER || 'velo-identity',
      audience: process.env.JWT_AUDIENCE || 'velo-ecosystem',
      secretOrKeyProvider: passportJwtSecret({
        cache: true,
        rateLimit: true,
        jwksRequestsPerMinute: 10,
        jwksUri: process.env.JWKS_URI || 'http://identity-driver:8000/api/v1/auth/certs',
      }),
      algorithms: ['RS256'],
    });
  }

  async validate(payload: any) {
    const roles: string[] = Array.isArray(payload.roles)
      ? payload.roles
      : payload.role
        ? [payload.role]
        : [];

    return {
      userId: String(payload.sub),
      email: payload.email,
      roles,
    };
  }
}
