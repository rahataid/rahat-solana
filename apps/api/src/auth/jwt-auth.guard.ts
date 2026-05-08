import { Injectable, ExecutionContext, Logger } from '@nestjs/common'
import { AuthGuard } from '@nestjs/passport'
import { SetMetadata } from '@nestjs/common'

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  private readonly logger = new Logger('JwtAuthGuard')

  canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest()
    const authHeader = req.headers['authorization']
    this.logger.log(`[${req.method}] ${req.url} — Authorization header: ${authHeader ? authHeader.substring(0, 30) + '...' : 'MISSING'}`)
    return super.canActivate(context)
  }

  handleRequest(err: any, user: any, info: any, context: ExecutionContext) {
    const logger = new Logger('JwtAuthGuard')
    if (err || !user) {
      logger.error(`JWT validation FAILED — err: ${err?.message || 'none'}, info: ${info?.message || info || 'none'}, user: ${JSON.stringify(user)}`)
    } else {
      logger.log(`JWT validation OK — user: ${JSON.stringify(user)}`)
    }
    return super.handleRequest(err, user, info, context)
  }
}

export const ROLES_KEY = 'roles'
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles)
