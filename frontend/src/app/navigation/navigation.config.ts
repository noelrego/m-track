import type { LucideIcon } from 'lucide-react';
import {
  BarChart3,
  BookOpen,
  FolderKanban,
  Home,
  House,
  Landmark,
  ReceiptText,
  Sparkles,
  Tags,
  Users,
} from 'lucide-react';
import { UserRole } from '../../common';

export interface NavigationItem {
  icon: LucideIcon;
  label: string;
  path: string;
  roles: UserRole[];
}

export const NAVIGATION_ITEMS: NavigationItem[] = [
  {
    icon: Home,
    label: 'Home',
    path: '/home',
    roles: [UserRole.Admin, UserRole.User],
  },
  {
    icon: House,
    label: 'House construction',
    path: '/house',
    roles: [UserRole.Admin, UserRole.User],
  },
  {
    icon: Sparkles,
    label: 'AI Assist',
    path: '/ai-assist',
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
    label: 'My Reports',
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
    label: 'User',
    path: '/users',
    roles: [UserRole.Admin],
  },
];
