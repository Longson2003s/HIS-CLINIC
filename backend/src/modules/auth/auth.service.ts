import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma, UserRole } from '@prisma/client';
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
  roles: true,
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

function normalizeRoles(roles?: UserRole[] | null, fallbackRole?: UserRole | null): UserRole[] {
  const deduped = Array.from(new Set((roles || []).filter(Boolean)));
  if (deduped.length > 0) return deduped;
  if (fallbackRole) return [fallbackRole];
  return [];
}

function withNormalizedRoles<T extends { role: UserRole; roles?: UserRole[] | null }>(
  user: T,
): T & { roles: UserRole[] } {
  return {
    ...user,
    roles: normalizeRoles(user.roles, user.role),
  };
}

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

    const effectiveRoles = normalizeRoles(user.roles, user.role);

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      username: user.username,
      role: user.role,
      roles: effectiveRoles,
    });

    await this.auditLog.record({
      userId: user.id,
      action: 'AUTH_LOGIN',
      entityType: 'User',
      entityId: user.id,
      newValues: { role: user.role, roles: effectiveRoles },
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
        roles: effectiveRoles,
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
    return withNormalizedRoles(user);
  }

  async listUsers(params: { role?: UserRole; isActive?: boolean; search?: string }) {
    const andConditions: Prisma.UserWhereInput[] = [];
    if (params.role) {
      andConditions.push({
        OR: [{ role: params.role }, { roles: { has: params.role } }],
      });
    }
    if (typeof params.isActive === 'boolean') {
      andConditions.push({ isActive: params.isActive });
    }
    if (params.search) {
      andConditions.push({
        OR: [
          { username: { contains: params.search, mode: 'insensitive' } },
          { fullName: { contains: params.search, mode: 'insensitive' } },
          { phone: { contains: params.search, mode: 'insensitive' } },
        ],
      });
    }

    const users = await this.prisma.user.findMany({
      where: andConditions.length > 0 ? { AND: andConditions } : {},
      select: USER_PUBLIC_SELECT,
      orderBy: [{ role: 'asc' }, { createdAt: 'desc' }],
    });

    return users.map(withNormalizedRoles);
  }

  async createUser(dto: CreateUserDto, actorId: string, ipAddress?: string) {
    const effectiveRoles = normalizeRoles(dto.roles, dto.role);
    if (effectiveRoles.length === 0) {
      throw new BadRequestException('Vui lòng chọn ít nhất 1 vai trò RBAC cho tài khoản');
    }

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
        role: effectiveRoles[0],
        roles: effectiveRoles,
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
        roles: created.roles,
        isActive: created.isActive,
      },
      ipAddress,
    });

    return withNormalizedRoles(created);
  }

  async updateUser(id: string, dto: UpdateUserDto, actorId: string, ipAddress?: string) {
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy tài khoản');
    }

    const existingRoles = normalizeRoles(existing.roles, existing.role);
    const updateData: Prisma.UserUpdateInput = {};

    if (dto.email !== undefined) {
      const normalizedEmail = dto.email ? dto.email.trim().toLowerCase() : null;
      if (normalizedEmail && normalizedEmail !== existing.email) {
        const conflict = await this.prisma.user.findUnique({
          where: { email: normalizedEmail },
        });
        if (conflict && conflict.id !== id) {
          throw new ConflictException('Email này đã được sử dụng bởi tài khoản khác');
        }
      }
      updateData.email = normalizedEmail;
    }

    if (dto.fullName !== undefined) updateData.fullName = dto.fullName.trim();
    if (dto.phone !== undefined) updateData.phone = dto.phone?.trim() || null;

    if (dto.roles !== undefined) {
      const nextRoles = normalizeRoles(dto.roles);
      if (nextRoles.length === 0) {
        throw new BadRequestException('Tài khoản phải có ít nhất 1 vai trò RBAC');
      }
      if (id === actorId && !nextRoles.includes(UserRole.ADMIN)) {
        throw new BadRequestException(
          'Không thể tự gỡ quyền ADMIN của chính tài khoản đang đăng nhập',
        );
      }
      updateData.roles = nextRoles;
      updateData.role = nextRoles[0];
    } else if (dto.role !== undefined) {
      if (id === actorId && dto.role !== UserRole.ADMIN) {
        throw new BadRequestException(
          'Không thể tự gỡ quyền ADMIN của chính tài khoản đang đăng nhập',
        );
      }
      updateData.role = dto.role;
      updateData.roles = [dto.role];
    }

    if (dto.isActive !== undefined) {
      if (id === actorId && dto.isActive === false) {
        throw new BadRequestException('Không thể tự khóa tài khoản đang đăng nhập');
      }
      updateData.isActive = dto.isActive;
    }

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
        roles: existingRoles,
        isActive: existing.isActive,
      },
      newValues: {
        fullName: updated.fullName,
        role: updated.role,
        roles: updated.roles,
        isActive: updated.isActive,
        passwordChanged: Boolean(dto.password),
      },
      ipAddress,
    });

    return withNormalizedRoles(updated);
  }
}
