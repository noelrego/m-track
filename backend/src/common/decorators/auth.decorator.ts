import type { FeatureKey } from '../feature-access';
import { SetMetadata } from '@nestjs/common';
import { UserRole } from '../../schemas/auth.schema';

export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const ROLES_KEY = 'roles';
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

export const FEATURE_KEY = 'requiredFeature';
export const RequireFeature = (key: FeatureKey) => SetMetadata(FEATURE_KEY, key);
