import type { LucideIcon } from 'lucide-react';
import {
  BarChart3,
  BookOpen,
  FolderKanban,
  LayoutGrid,
  House,
  Landmark,
  ReceiptText,
  Sparkles,
  Tags,
  Users,
} from 'lucide-react';
import { featureRoutes, hasFeature, type FeatureKey } from '../../common/features';
import { UserRole, type LoginUser } from '../../common';

export interface NavigationItem {
  icon: LucideIcon;
  feature?: FeatureKey;
  label: string;
  path: string;
  roles: UserRole[];
}

export const NAVIGATION_ITEMS: NavigationItem[] = [
  {
    icon: LayoutGrid,
    label: 'Home',
    path: '/home',
    roles: [UserRole.Admin, UserRole.User],
  },
  {
    icon: House,
    label: 'House construction',
    feature: 'houseConstruction',
    path: featureRoutes.houseConstruction.path,
    roles: [UserRole.Admin, UserRole.User],
  },
  {
    icon: Sparkles,
    label: 'AI Assist',
    feature: 'aiAssist',
    path: featureRoutes.aiAssist.path,
    roles: [UserRole.Admin, UserRole.User],
  },
  {
    icon: Tags,
    label: 'Tags',
    path: '/tags',
    roles: [UserRole.Admin, UserRole.User],
  },
  {
    icon: ReceiptText,
    label: 'Expenses',
    path: '/expenses',
    roles: [UserRole.Admin, UserRole.User],
  },
  {
    icon: Landmark,
    label: 'EMIs',
    path: '/emis',
    roles: [UserRole.Admin, UserRole.User],
  },
  {
    icon: BookOpen,
    label: 'Spending journals',
    path: '/spending-journals',
    roles: [UserRole.Admin, UserRole.User],
  },
  {
    icon: BarChart3,
    label: 'Reports',
    path: '/reports',
    roles: [UserRole.Admin, UserRole.User],
  },
  {
    icon: FolderKanban,
    label: 'Categories',
    path: '/categories',
    roles: [UserRole.Admin],
  },
  {
    icon: Users,
    label: 'Users',
    path: '/users',
    roles: [UserRole.Admin],
  },
];

export function navigationFor(user: LoginUser | null) {
  return NAVIGATION_ITEMS.filter(
    (item) =>
      user && item.roles.includes(user.role) && (!item.feature || hasFeature(user, item.feature)),
  );
}
