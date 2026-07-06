import { Injectable } from "@nestjs/common";
import { Status } from "@prisma/client";
import { PrismaService } from "../../../pwa-prisma/src/prisma.service";
import { CreateUserDto } from "../common/types/dto/create-user.dto";
import { ScopeType } from "../../../pwa-shared/src/types/org/roles/enums/scope.enum";

@Injectable()
export class AuthRepository {
  constructor(private readonly prisma: PrismaService) {}

  private get userIncludes() {
    return {
      systemUser: {
        include: {
          role: { include: { accessProfile: true } },
        },
      },
      campaignUser: {
        include: {
          role: { include: { accessProfile: true } },
        },
      },
      teamUser: {
        include: {
          role: { include: { accessProfile: true } },
          team: true,
        },
      },
    };
  }

  async findByEmail(email: string) {
    return this.prisma.userProfile.findFirst({
      where: { email },
      include: this.userIncludes,
    });
  }

  async findByUsername(username: string | undefined | null) {
    if (!username) return null;
    return this.prisma.userProfile.findUnique({
      where: { username },
      include: this.userIncludes,
    });
  }

  async findById(id: string) {
    return this.prisma.userProfile.findUnique({
      where: { id },
      include: this.userIncludes,
    });
  }

  async findByGoogleId(googleId: string) {
    return this.prisma.userProfile.findUnique({
      where: { googleId },
      include: this.userIncludes,
    });
  }

  async linkGoogleId(userId: string, googleId: string) {
    return this.prisma.userProfile.update({
      where: { id: userId },
      data: { googleId },
    });
  }

  async unlinkGoogleId(userId: string) {
    return this.prisma.userProfile.update({
      where: { id: userId },
      data: { googleId: null },
    });
  }

  async createGoogleProfile(data: {
    email: string;
    username: string;
    googleId: string;
    scope: ScopeType;
  }) {
    return this.prisma.userProfile.create({
      data: {
        email: data.email,
        username: data.username,
        googleId: data.googleId,
        scope: data.scope,
        status: Status.active,
      },
    });
  }

  async createBaseProfile(data: CreateUserDto) {
    return this.prisma.userProfile.create({
      data: {
        ...data,
        status: Status.inactive,
      },
    });
  }

  async createUserNoUsername(data: { email: string; passwordHash: string }) {
    return this.prisma.userProfile.create({
      data: {
        email: data.email,
        username: null,
        passwordHash: data.passwordHash,
        scope: ScopeType.TEAM,
        status: Status.active,
      },
    });
  }

  async updatePassword(userProfileId: string, passwordHash: string) {
    return this.prisma.userProfile.update({
      where: { id: userProfileId },
      data: { passwordHash },
    });
  }

  async updateCreds(
    userId: string,
    data: { email?: string; passwordHash?: string; username?: string },
  ) {
    return this.prisma.userProfile.update({
      where: { id: userId },
      data,
    });
  }

  async markEmailConfirmed(userProfileId: string) {
    return this.prisma.userProfile.update({
      where: { id: userProfileId },
      data: { status: Status.active },
    });
  }

  async deleteUser(userId: string): Promise<void> {
    await this.prisma.userProfile.delete({ where: { id: userId } });
  }
}
