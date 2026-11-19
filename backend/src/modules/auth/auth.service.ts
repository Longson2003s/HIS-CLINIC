import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UserRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogService } from '../../common/services/audit-log.service';
import { LoginDto } from './dto/login.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

const USER_PUBLIC_SELECT = {
  id: true,
  username: true,
  email: true,
  fullName: true,
  phone: true,
  role: true,
  isActive: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
  doctorProfile: {
    select: {
      id: true,
      fullName: true,
      specialty: true,
      maLienThongBacSi: true,
      defaultRoomId: true,
    },
  },
} as const;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly auditLog: AuditLogService,
  ) {}

  async login(dto: LoginDto, ipAddress?: string) {
    const user = await this.prisma.user.findUnique({
      where: { username: dto.username.trim() },
      include: {
        doctorProfile: {
          select: {
            id: true,
            fullName: true,
            specialty: true,
            maLienThongBacSi: true,
            defaultRoomId: true,
          },
        },
      },
    });

    if (!user) {
      throw new UnauthorizedException('Sai tên đăng nhập hoặc mật khẩu');
    }

    if (!user.isActive) {
      throw new UnauthorizedException('Tài khoản đã bị vô hiệu hóa');
    }

    const isMatch = await bcrypt.compare(dto.password, user.passwordHash);
    if (!isMatch) {
      throw new UnauthorizedException('Sai tên đăng nhập hoặc mật khẩu');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      username: user.username,
      role: user.role,
    });

    await this.auditLog.record({
      userId: user.id,
      action: 'AUTH_LOGIN',
      entityType: 'User',
      entityId: user.id,
      newValues: { role: user.role },
      ipAddress,
    });

    return {
      accessToken,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        fullName: user.fullName,
        phone: user.phone,
        role: user.role,
        doctorProfile: user.doctorProfile,
      },
    };
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: USER_PUBLIC_SELECT,
    });
    if (!user) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }
    return user;
  }

  async listUsers(params: { role?: UserRole; isActive?: boolean; search?: string }) {
    return this.prisma.user.findMany({
      where: {
        ...(params.role ? { role: params.role } : {}),
        ...(typeof params.isActive === 'boolean' ? { isActive: params.isActive } : {}),
        ...(params.search
          ? {
              OR: [
                { username: { contains: params.search, mode: 'insensitive' } },
                { fullName: { contains: params.search, mode: 'insensitive' } },
                { phone: { contains: params.search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      select: USER_PUBLIC_SELECT,
      orderBy: [{ role: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async createUser(dto: CreateUserDto, actorId: string, ipAddress?: string) {
    const existing = await this.prisma.user.findFirst({
      where: {
        OR: [
          { username: dto.username.trim() },
          ...(dto.email ? [{ email: dto.email.trim().toLowerCase() }] : []),
        ],
      },
    });
    if (existing) {
      throw new ConflictException('Tên đăng nhập hoặc email đã tồn tại');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const created = await this.prisma.user.create({
      data: {
        username: dto.username.trim(),
        email: dto.email?.trim().toLowerCase() || null,
        passwordHash,
        fullName: dto.fullName.trim(),
        phone: dto.phone?.trim() || null,
        role: dto.role,
        isActive: dto.isActive ?? true,
      },
      select: USER_PUBLIC_SELECT,
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'USER_CREATE',
      entityType: 'User',
      entityId: created.id,
      newValues: {
        username: created.username,
        fullName: created.fullName,
        role: created.role,
        isActive: created.isActive,
      },
      ipAddress,
    });

    return created;
  }

  async updateUser(id: string, dto: UpdateUserDto, actorId: string, ipAddress?: string) {
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy tài khoản');
    }

    const updateData: Record<string, unknown> = {};
    if (dto.email !== undefined) updateData.email = dto.email ? dto.email.trim().toLowerCase() : null;
    if (dto.fullName !== undefined) updateData.fullName = dto.fullName.trim();
    if (dto.phone !== undefined) updateData.phone = dto.phone?.trim() || null;
    if (dto.role !== undefined) updateData.role = dto.role;
    if (dto.isActive !== undefined) updateData.isActive = dto.isActive;
    if (dto.password) {
      updateData.passwordHash = await bcrypt.hash(dto.password, 10);
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: updateData,
      select: USER_PUBLIC_SELECT,
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'USER_UPDATE',
      entityType: 'User',
      entityId: id,
      oldValues: {
        fullName: existing.fullName,
        role: existing.role,
        isActive: existing.isActive,
      },
      newValues: {
        fullName: updated.fullName,
        role: updated.role,
        isActive: updated.isActive,
        passwordChanged: Boolean(dto.password),
      },
      ipAddress,
    });

    return updated;
  }
}
