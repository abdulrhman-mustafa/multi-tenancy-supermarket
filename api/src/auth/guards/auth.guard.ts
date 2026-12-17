import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../prisma/prisma.service.js';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator.js';
import { TOKEN_TYPE } from '../token-type.js';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;
    const request = context.switchToHttp().getRequest();
    const authorization = request.headers.authorization;
    if (!authorization?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing or invalid token');
    }
    const token = authorization.slice(7);

    let payload: { sub: string; type: string; store_id: string };

    try {
      payload = await this.jwtService.verifyAsync(token);
    } catch {
      throw new UnauthorizedException('Missing or invalid token');
    }

    if (payload.type !== TOKEN_TYPE.ACCESS) {
      throw new UnauthorizedException('Missing or invalid token');
    }

    const membership = await this.prisma.storeMember.findUnique({
      where: {
        user_id_store_id: { user_id: payload.sub, store_id: payload.store_id },
      },
    });
    if (!membership) {
      throw new UnauthorizedException(
        'You are no longer a member of this store',
      );
    }

    request.user = {
      userId: payload.sub,
      storeId: membership.store_id,
      role: membership.role,
    };

    return true;
  }
}
