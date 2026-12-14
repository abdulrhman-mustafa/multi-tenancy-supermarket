import {
  ForbiddenException,
  Injectable,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { hashPassword, verifyPassword } from '../common/password.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { LoginDto } from './dto/login.dto.js';
import { JwtService } from '@nestjs/jwt';
import { TOKEN_TYPE } from './token-type.js';
import { SelectStoreDto } from './dto/select-store.dto.js';

@Injectable()
export class AuthService implements OnModuleInit {
  // Used when the phone is unknown, so that case takes as long as a wrong
  // password (otherwise the response time tells who is registered).
  private dummyHash: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async onModuleInit() {
    this.dummyHash = await hashPassword('dummy-password-for-timing');
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { phone: dto.phone },
    });

    // Always run argon2: the real hash if the user exists, the dummy one if not.
    const hash = user?.password_hash ?? this.dummyHash;
    const passwordOk = await verifyPassword(hash, dto.password);

    // Same error and status for "unknown phone" and "wrong password".
    if (!user || !passwordOk) {
      throw new UnauthorizedException('Invalid phone or password');
    }

    if (user.is_super_admin) {
      throw new ForbiddenException('Admin panel not built yet');
    }

    const memberships = await this.prisma.storeMember.findMany({
      where: { user_id: user.id },
      select: {
        store: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    if (memberships.length === 0) {
      throw new ForbiddenException('You are not a member of any store');
    }
    if (memberships.length === 1) {
      return this.signAccessToken(user.id, memberships[0].store.id);
    }
    const stores = memberships.map((m) => m.store);

    const selectionToken = await this.jwtService.signAsync(
      {
        sub: user.id,
        type: TOKEN_TYPE.STORE_SELECTION,
      },
      { expiresIn: 300 },
    );
    return { selectionToken, stores };
  }

  async selectStore(authorization: string, dto: SelectStoreDto) {
    if (!authorization?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing or invalid token');
    }
    const token = authorization.slice(7);

    let payload: { sub: string; type: string };

    try {
      payload = await this.jwtService.verifyAsync(token);
    } catch {
      throw new UnauthorizedException('Missing or invalid token');
    }

    if (payload.type !== TOKEN_TYPE.STORE_SELECTION) {
      throw new UnauthorizedException('Missing or invalid token');
    }

    const membership = await this.prisma.storeMember.findUnique({
      where: {
        user_id_store_id: { user_id: payload.sub, store_id: dto.storeId },
      },
    });
    if (!membership) {
      throw new ForbiddenException('You are not a member of this store');
    }

    return this.signAccessToken(payload.sub, membership.store_id);
  }

  private async signAccessToken(userId: string, storeId: string) {
    const accessToken = await this.jwtService.signAsync({
      sub: userId,
      type: TOKEN_TYPE.ACCESS,
      store_id: storeId,
    });

    return { accessToken };
  }
}
