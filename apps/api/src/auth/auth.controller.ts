import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthGuard } from '@nestjs/passport';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import {
  demoLoginSchema,
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  signupSchema,
  SignupInput,
  LoginInput,
  UserRole,
  verifyEmailQuerySchema,
} from '@lumora/shared';
import { AuthService, TokenPair } from './auth.service';
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser, AuthUser } from '../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
  ) {}

  private setAuthCookies(res: Response, tokens: TokenPair) {
    const isProd = this.configService.get<string>('NODE_ENV') === 'production';
    res.cookie('access_token', tokens.accessToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProd,
      maxAge: 15 * 60 * 1000,
      path: '/',
    });
    res.cookie('refresh_token', tokens.refreshToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProd,
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: '/',
    });
  }

  private clearAuthCookies(res: Response) {
    res.clearCookie('access_token', { path: '/' });
    res.clearCookie('refresh_token', { path: '/' });
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('signup')
  async signup(
    @Body(new ZodValidationPipe(signupSchema)) body: SignupInput,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.signup(body);
    this.setAuthCookies(res, result.tokens);
    return {
      user: result.user,
      verificationToken: result.verificationToken,
    };
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post('login')
  async login(
    @Body(new ZodValidationPipe(loginSchema)) body: LoginInput,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.login(body);
    this.setAuthCookies(res, result.tokens);
    return { user: result.user };
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post('demo')
  async demoLogin(
    @Body(new ZodValidationPipe(demoLoginSchema)) body: { role: UserRole },
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.loginDemoRole(body.role);
    this.setAuthCookies(res, result.tokens);
    return { user: result.user };
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const cookies = req.cookies as Record<string, string> | undefined;
    const result = await this.authService.refreshTokens(
      cookies?.refresh_token || '',
    );
    this.setAuthCookies(res, result.tokens);
    return { user: result.user };
  }

  @HttpCode(HttpStatus.OK)
  @Post('logout')
  async logout(
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.authService.logout(user.id);
    this.clearAuthCookies(res);
    return { message: 'Logged out successfully' };
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.authService.getMe(user.id);
  }

  @Public()
  @Get('session')
  async session(@Req() req: Request) {
    const cookies = req.cookies as Record<string, string> | undefined;
    return this.authService.getOptionalSession(
      cookies?.access_token,
      Boolean(cookies?.refresh_token),
    );
  }

  @Public()
  @Get('verify-email')
  verifyEmail(
    @Query(new ZodValidationPipe(verifyEmailQuerySchema))
    query: { token: string },
  ) {
    return this.authService.verifyEmail(query.token);
  }

  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post('resend-verification')
  resendVerification(@CurrentUser() user: AuthUser) {
    return this.authService.resendVerification(user.id);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post('forgot-password')
  forgotPassword(
    @Body(new ZodValidationPipe(forgotPasswordSchema)) body: { email: string },
  ) {
    return this.authService.forgotPassword(body.email);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post('reset-password')
  resetPassword(
    @Body(new ZodValidationPipe(resetPasswordSchema))
    body: { token: string; password: string },
  ) {
    return this.authService.resetPassword(body.token, body.password);
  }

  @Public()
  @Get('google')
  googleAuth(@Req() req: Request, @Res() res: Response) {
    const hasGoogle = Boolean(
      this.configService.get<string>('GOOGLE_CLIENT_ID') &&
        this.configService.get<string>('GOOGLE_CLIENT_SECRET'),
    );
    if (!hasGoogle) {
      const webUrl =
        this.configService.get<string>('WEB_URL') || 'http://localhost:3000';
      return res.redirect(`${webUrl}/login?error=google_not_configured`);
    }
    const guard = new (AuthGuard('google'))();
    return guard.canActivate({
      switchToHttp: () => ({ getRequest: () => req, getResponse: () => res }),
    } as never);
  }

  @Public()
  @Get('google/callback')
  @UseGuards(AuthGuard('google'))
  async googleCallback(@Req() req: Request, @Res() res: Response) {
    const profile = req.user as {
      googleId: string;
      email: string;
      name: string;
      avatarUrl?: string;
    };
    const result = await this.authService.handleGoogleLogin(profile);
    this.setAuthCookies(res, result.tokens);
    const webUrl =
      this.configService.get<string>('WEB_URL') || 'http://localhost:3000';
    return res.redirect(`${webUrl}/?auth=google`);
  }
}
