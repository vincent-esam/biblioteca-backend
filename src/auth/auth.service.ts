import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { LegacyAuthUser, LegacyLibraryService } from '../legacy/legacy-library.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly legacyLibrary: LegacyLibraryService,
    private readonly jwtService: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    const email = dto.email.toLowerCase().trim();
    const existingUser = await this.legacyLibrary.findAuthUserByEmail(email);

    if (existingUser) {
      throw new ConflictException('Ya existe un usuario con ese correo.');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const user = await this.legacyLibrary.createReaderUser({
      firstName: dto.firstName,
      lastName: dto.lastName,
      email,
      passwordHash,
    });

    const accessToken = await this.signUser(user);

    return {
      message: 'Usuario registrado correctamente.',
      accessToken,
      user: this.toPublicUser(user),
    };
  }

  async login(dto: LoginDto) {
    const user = await this.legacyLibrary.findAuthUserByEmail(dto.email);

    if (!user || user.status === 'SUSPENDIDO') {
      throw new UnauthorizedException('Credenciales invalidas.');
    }

    const passwordHash = user.passwordHash.replace(/^\$2y\$/, '$2b$');
    const passwordMatches = await bcrypt.compare(dto.password, passwordHash);
    if (!passwordMatches) {
      throw new UnauthorizedException('Credenciales invalidas.');
    }

    const accessToken = await this.signUser(user);

    return {
      accessToken,
      user: this.toPublicUser(user),
    };
  }

  private signUser(user: LegacyAuthUser) {
    return this.jwtService.signAsync({
      sub: user.id,
      role: user.role,
      email: user.email,
    });
  }

  private toPublicUser(user: LegacyAuthUser) {
    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      status: user.status,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }
}
