import {
  Injectable,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { hashPassword, verifyPassword } from '../common/password.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { LoginDto } from './dto/login.dto.js';

@Injectable()
export class AuthService implements OnModuleInit {
  // Used when the phone is unknown, so that case takes as long as a wrong
  // password (otherwise the response time tells who is registered).
  private dummyHash: string;

  constructor(private readonly prisma: PrismaService) {}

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

    return { id: user.id, name: user.name };
  }
}
