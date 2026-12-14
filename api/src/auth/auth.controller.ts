import { Body, Controller, Headers, HttpCode, Post } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { SelectStoreDto } from './dto/select-store.dto.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}
  @HttpCode(200)
  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @HttpCode(200)
  @Post('select-store')
  selectStore(
    @Body() dto: SelectStoreDto,
    @Headers('authorization') authorization: string,
  ) {
    return this.authService.selectStore(authorization, dto);
  }
}
