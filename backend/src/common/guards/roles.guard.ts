import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectModel } from '@nestjs/mongoose';
import { isObjectIdOrHexString, Model } from 'mongoose';
import { FEATURE_KEY, ROLES_KEY } from '../decorators/auth.decorator';
import { effectiveAccess, FeatureKey } from '../feature-access';
import type { AuthenticatedRequest } from '../interfaces/auth.interface';
import { User, UserRole, UserStatus } from '../../schemas/auth.schema';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @InjectModel(User.name) private readonly users: Model<User>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    const roles = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, targets);
    const feature = this.reflector.getAllAndOverride<FeatureKey>(FEATURE_KEY, targets);
    if (!roles?.length && !feature) return true;

    // A signed token identifies the account. It cannot keep old privileges alive.
    const { user } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!user || !isObjectIdOrHexString(user.sub)) throw new UnauthorizedException();
    const account = await this.users
      .findOne({ _id: user.sub, status: UserStatus.Active })
      .select('role isRootAdmin featureAccess')
      .lean();
    if (!account) throw new UnauthorizedException('Invalid session');
    if (roles?.length && !roles.includes(account.role)) {
      throw new ForbiddenException('Insufficient role');
    }
    if (feature && !effectiveAccess(account)[feature]) {
      throw new ForbiddenException('This feature is not enabled for your account.');
    }
    return true;
  }
}
