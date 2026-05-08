import { Injectable, Logger } from '@nestjs/common'
import { PassportStrategy } from '@nestjs/passport'
import { ExtractJwt, Strategy } from 'passport-jwt'
import { ConfigService } from '@nestjs/config'

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(config: ConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.get<string>('JWT_SECRET') || 'rahat-dev-secret',
    })
  }

  async validate(payload: { sub: string; email: string; role: string }) {
    const logger = new Logger('JwtStrategy')
    logger.log(`validate() called — payload: ${JSON.stringify(payload)}`)
    return { id: payload.sub, email: payload.email, role: payload.role }
  }
}
