import {
  Body,
  Controller,
  Get,
  Ip,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import {
  AuthenticatedUser,
  CurrentUser,
  Public,
  Roles,
} from '../../common/decorators';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

@ApiTags('Auth & RBAC')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  @ApiOperation({ summary: 'Đăng nhập hệ thống HIS và lấy JWT Token' })
  login(@Body() dto: LoginDto, @Ip() ip: string) {
    return this.authService.login(dto, ip);
  }

  @ApiBearerAuth()
  @Get('me')
  @ApiOperation({ summary: 'Lấy thông tin tài khoản hiện tại' })
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.getProfile(user.id);
  }

  @ApiBearerAuth()
  @Roles(UserRole.ADMIN)
  @Get('users')
  @ApiOperation({ summary: '[ADMIN] Danh sách nhân sự & phân quyền RBAC' })
  @ApiQuery({ name: 'role', enum: UserRole, required: false })
  @ApiQuery({ name: 'isActive', type: Boolean, required: false })
  @ApiQuery({ name: 'search', type: String, required: false })
  listUsers(
    @Query('role') role?: UserRole,
    @Query('isActive') isActive?: string,
    @Query('search') search?: string,
  ) {
    return this.authService.listUsers({
      role,
      isActive: isActive === undefined ? undefined : isActive === 'true',
      search,
    });
  }

  @ApiBearerAuth()
  @Roles(UserRole.ADMIN)
  @Post('users')
  @ApiOperation({ summary: '[ADMIN] Tạo mới tài khoản nhân viên (4 vai trò RBAC)' })
  createUser(
    @Body() dto: CreateUserDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.authService.createUser(dto, actor.id, ip);
  }

  @ApiBearerAuth()
  @Roles(UserRole.ADMIN)
  @Patch('users/:id')
  @ApiOperation({ summary: '[ADMIN] Cập nhật vai trò, trạng thái hoặc đặt lại mật khẩu' })
  updateUser(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.authService.updateUser(id, dto, actor.id, ip);
  }
}
