import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UserRole } from '@lumora/shared';
import * as argon2 from 'argon2';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../integrations/email.service';
import { SignupInput, LoginInput } from '@lumora/shared';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly emailService: EmailService,
  ) {}

  private sanitizeUser(user: {
    id: string;
    email: string;
    name: string;
    role: string;
    avatarUrl: string | null;
    phone: string | null;
    isEmailVerified: boolean;
    isActive: boolean;
    createdAt: Date;
  }) {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role as UserRole,
      avatarUrl: user.avatarUrl,
      phone: user.phone,
      isEmailVerified: user.isEmailVerified,
      isActive: user.isActive,
      createdAt: user.createdAt,
    };
  }

  async generateTokens(
    userId: string,
    email: string,
    role: UserRole,
  ): Promise<TokenPair> {
    const payload = { sub: userId, email, role };
    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, {
        secret:
          this.configService.get<string>('JWT_ACCESS_SECRET') ||
          'dev-access-secret-min-32-characters-long',
        expiresIn:
          this.configService.get<string>('JWT_ACCESS_EXPIRES_IN') || '15m',
      }),
      this.jwtService.signAsync(payload, {
        secret:
          this.configService.get<string>('JWT_REFRESH_SECRET') ||
          'dev-refresh-secret-min-32-characters-long',
        expiresIn:
          this.configService.get<string>('JWT_REFRESH_EXPIRES_IN') || '7d',
      }),
    ]);

    const refreshTokenHash = await argon2.hash(refreshToken);
    await this.prisma.user.update({
      where: { id: userId },
      data: { refreshTokenHash },
    });

    return { accessToken, refreshToken };
  }

  async signup(input: SignupInput) {
    const existing = await this.prisma.user.findUnique({
      where: { email: input.email },
    });
    if (existing) {
      throw new ConflictException('Email is already registered');
    }

    const passwordHash = await argon2.hash(input.password);
    const emailVerificationToken = randomBytes(32).toString('hex');

    const user = await this.prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        phone: input.phone,
        passwordHash,
        emailVerificationToken,
        isEmailVerified: false,
      },
    });

    const webUrl =
      this.configService.get<string>('WEB_URL') || 'http://localhost:3000';
    const verifyUrl = `${webUrl}/verify-email?token=${emailVerificationToken}`;

    await this.emailService.sendEmail({
      to: user.email,
      subject: 'Verify your CineVerse account',
      html: `<p>Welcome to CineVerse, ${user.name}!</p><p>Please verify your email by clicking <a href="${verifyUrl}">here</a>.</p>`,
    });

    const tokens = await this.generateTokens(
      user.id,
      user.email,
      user.role as UserRole,
    );

    return {
      user: this.sanitizeUser(user),
      tokens,
      verificationToken:
        process.env.NODE_ENV !== 'production'
          ? emailVerificationToken
          : undefined,
    };
  }

  async login(input: LoginInput) {
    const user = await this.prisma.user.findUnique({
      where: { email: input.email },
    });
    if (!user || !user.passwordHash) {
      throw new UnauthorizedException('Invalid email or password');
    }
    if (!user.isActive) {
      throw new ForbiddenException('Your account has been suspended');
    }

    const valid = await argon2.verify(user.passwordHash, input.password);
    if (!valid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const tokens = await this.generateTokens(
      user.id,
      user.email,
      user.role as UserRole,
    );

    return {
      user: this.sanitizeUser(user),
      tokens,
    };
  }

  async loginDemoRole(role: UserRole) {
    const emailByRole: Record<UserRole, string> = {
      [UserRole.USER]: 'user@lumora.demo',
      [UserRole.THEATRE_ADMIN]: 'theatre@lumora.demo',
      [UserRole.SUPER_ADMIN]: 'admin@lumora.demo',
    };
    const email = emailByRole[role];
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || !user.isActive) {
      throw new UnauthorizedException('Demo account unavailable');
    }

    const tokens = await this.generateTokens(
      user.id,
      user.email,
      user.role as UserRole,
    );

    return {
      user: this.sanitizeUser(user),
      tokens,
    };
  }

  async refreshTokens(refreshToken: string) {
    if (!refreshToken) {
      throw new UnauthorizedException('Missing refresh token');
    }
    let payload: { sub: string; email: string; role: UserRole };
    try {
      payload = await this.jwtService.verifyAsync(refreshToken, {
        secret:
          this.configService.get<string>('JWT_REFRESH_SECRET') ||
          'dev-refresh-secret-min-32-characters-long',
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
    });
    if (!user || !user.refreshTokenHash || !user.isActive) {
      throw new UnauthorizedException('Refresh session revoked');
    }

    const matches = await argon2.verify(user.refreshTokenHash, refreshToken);
    if (!matches) {
      throw new UnauthorizedException('Refresh token mismatch');
    }

    const tokens = await this.generateTokens(
      user.id,
      user.email,
      user.role as UserRole,
    );

    return {
      user: this.sanitizeUser(user),
      tokens,
    };
  }

  async logout(userId: string) {
    await this.prisma.user.update({
      where: { id: userId },
      data: { refreshTokenHash: null },
    });
  }

  async verifyEmail(token: string) {
    const user = await this.prisma.user.findUnique({
      where: { emailVerificationToken: token },
    });
    if (!user) {
      throw new BadRequestException('Invalid or expired verification token');
    }
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        isEmailVerified: true,
        emailVerificationToken: null,
      },
    });
    return { message: 'Email verified successfully' };
  }

  async resendVerification(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('User not found');
    if (user.isEmailVerified) {
      return { message: 'Your email is already verified.' };
    }
    const token = randomBytes(32).toString('hex');
    await this.prisma.user.update({
      where: { id: user.id },
      data: { emailVerificationToken: token },
    });
    const webUrl =
      this.configService.get<string>('WEB_URL') || 'http://localhost:3000';
    const verifyUrl = `${webUrl}/verify-email?token=${token}`;
    await this.emailService.sendEmail({
      to: user.email,
      subject: 'Verify your CineVerse account',
      html: `<p>Hi ${user.name},</p><p>Verify your email by clicking <a href="${verifyUrl}">here</a>.</p>`,
    });
    return {
      message: 'Verification email sent!',
      verificationToken:
        process.env.NODE_ENV !== 'production' ? token : undefined,
    };
  }

  async forgotPassword(email: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      return {
        message: 'If that email exists, a password reset link has been sent.',
      };
    }

    const token = randomBytes(32).toString('hex');
    const expires = new Date(Date.now() + 60 * 60 * 1000);
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        passwordResetToken: token,
        passwordResetExpires: expires,
      },
    });

    const webUrl =
      this.configService.get<string>('WEB_URL') || 'http://localhost:3000';
    const resetUrl = `${webUrl}/reset-password?token=${token}`;

    await this.emailService.sendEmail({
      to: user.email,
      subject: 'Reset your CineVerse password',
      html: `<p>Click <a href="${resetUrl}">here</a> to reset your password. This link expires in 1 hour.</p>`,
    });

    return {
      message: 'If that email exists, a password reset link has been sent.',
      resetToken: process.env.NODE_ENV !== 'production' ? token : undefined,
    };
  }

  async resetPassword(token: string, newPassword: string) {
    const user = await this.prisma.user.findUnique({
      where: { passwordResetToken: token },
    });
    if (
      !user ||
      !user.passwordResetExpires ||
      user.passwordResetExpires < new Date()
    ) {
      throw new BadRequestException('Invalid or expired reset token');
    }

    const passwordHash = await argon2.hash(newPassword);
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        passwordResetToken: null,
        passwordResetExpires: null,
        refreshTokenHash: null,
      },
    });

    return { message: 'Password updated successfully' };
  }

  async handleGoogleLogin(profile: {
    googleId: string;
    email: string;
    name: string;
    avatarUrl?: string;
  }) {
    let user = await this.prisma.user.findFirst({
      where: {
        OR: [{ googleId: profile.googleId }, { email: profile.email }],
      },
    });

    if (!user) {
      user = await this.prisma.user.create({
        data: {
          email: profile.email,
          name: profile.name,
          googleId: profile.googleId,
          avatarUrl: profile.avatarUrl,
          isEmailVerified: true,
        },
      });
    } else if (!user.googleId) {
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: {
          googleId: profile.googleId,
          isEmailVerified: true,
          avatarUrl: user.avatarUrl || profile.avatarUrl,
        },
      });
    }

    if (!user.isActive) {
      throw new ForbiddenException('Account suspended');
    }

    const tokens = await this.generateTokens(
      user.id,
      user.email,
      user.role as UserRole,
    );

    return {
      user: this.sanitizeUser(user),
      tokens,
    };
  }

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }
    return this.sanitizeUser(user);
  }

  async getOptionalSession(accessToken?: string, hasRefreshCookie = false) {
    if (!accessToken) {
      return { user: null, canRefresh: hasRefreshCookie };
    }
    try {
      const payload = await this.jwtService.verifyAsync<{ sub: string }>(
        accessToken,
        {
          secret:
            this.configService.get<string>('JWT_ACCESS_SECRET') ||
            'dev-access-secret-min-32-characters-long',
        },
      );
      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
      });
      if (!user || !user.isActive) {
        return { user: null, canRefresh: false };
      }
      return { user: this.sanitizeUser(user), canRefresh: false };
    } catch {
      return { user: null, canRefresh: hasRefreshCookie };
    }
  }
}
