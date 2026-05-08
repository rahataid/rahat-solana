import { Injectable } from '@nestjs/common'
import { PrismaService } from '../prisma/prisma.service'
import * as bcrypt from 'bcryptjs'
import { IsEmail, IsString, IsEnum, IsOptional } from 'class-validator'
import { UserRole } from '@rahat/db'

export class CreateUserDto {
  @IsString() name: string
  @IsEmail() email: string
  @IsString() password: string
  @IsEnum(UserRole) @IsOptional() role?: UserRole
}

export class UpdateUserDto {
  @IsString() @IsOptional() name?: string
  @IsEnum(UserRole) @IsOptional() role?: UserRole
  @IsOptional() isActive?: boolean
}

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  findAll() {
    return this.prisma.user.findMany({
      select: { id: true, name: true, email: true, role: true, isActive: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    })
  }

  findOne(id: string) {
    return this.prisma.user.findUnique({
      where: { id },
      select: { id: true, name: true, email: true, role: true, isActive: true, createdAt: true },
    })
  }

  async create(dto: CreateUserDto) {
    const passwordHash = await bcrypt.hash(dto.password, 10)
    return this.prisma.user.create({
      data: { name: dto.name, email: dto.email, passwordHash, role: dto.role || 'FIELD_WORKER' },
      select: { id: true, name: true, email: true, role: true, isActive: true, createdAt: true },
    })
  }

  update(id: string, dto: UpdateUserDto) {
    return this.prisma.user.update({
      where: { id },
      data: dto,
      select: { id: true, name: true, email: true, role: true, isActive: true, createdAt: true },
    })
  }

  deactivate(id: string) {
    return this.prisma.user.update({ where: { id }, data: { isActive: false } })
  }
}
