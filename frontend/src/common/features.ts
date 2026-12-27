import type { LoginUser } from './interfaces/auth.interface';

// Browser entry points. Grant defaults, labels and editable keys come from the API.
export const featureRoutes = {
  houseConstruction: { path: '/house', api: '/house' },
  aiAssist: { path: '/ai-assist', api: '/aiassist' },
} as const;
export type FeatureKey = keyof typeof featureRoutes;
export type FeatureSettings = Partial<Record<string, boolean>>;
export type FeatureDefinition = {
  key: string;
  label: string;
  description: string;
  adminDefault: boolean;
};

export function hasFeature(user: LoginUser | null, feature: FeatureKey) {
  return user?.featureAccess?.[feature] === true;
}

export function featureForApi(path: string) {
  return (Object.keys(featureRoutes) as FeatureKey[]).find((key) => {
    const prefix = featureRoutes[key].api;
    return path === prefix || path.startsWith(prefix + '/');
  });
}
