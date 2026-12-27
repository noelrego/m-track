// The admin UI and validation use the same catalog. Keys are stable storage/API names.
export const featureCatalog = [
  {
    key: 'houseConstruction',
    label: 'House construction',
    description: 'Manage a private building budget, bills, payments and receipts.',
    adminDefault: true,
  },
  {
    key: 'aiAssist',
    label: 'AI Assist',
    description: 'Prepare expense drafts using OpenRouter, an external AI service.',
    adminDefault: true,
  },
] as const;

export type FeatureKey = (typeof featureCatalog)[number]['key'];
export type FeatureAccess = Record<FeatureKey, boolean>;
export type FeatureOverrides = Partial<FeatureAccess>;
export const featureKeys = featureCatalog.map(({ key }) => key);

export function validOverrides(value: unknown): value is FeatureOverrides {
  return (
    !!value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.entries(value).every(
      ([key, enabled]) => featureKeys.includes(key as FeatureKey) && typeof enabled === 'boolean',
    )
  );
}

type Account = {
  role: string;
  isRootAdmin?: boolean;
  featureAccess?: FeatureOverrides;
};

// Missing keys inherit role defaults. Explicit false always wins except for root.
export function effectiveAccess(user: Account): FeatureAccess {
  const admin = user.role === 'admin';
  return Object.fromEntries(
    featureCatalog.map(({ key, adminDefault }) => {
      const setting = user.featureAccess?.[key];
      const enabled = typeof setting === 'boolean' ? setting : admin && adminDefault;
      return [key, (admin && user.isRootAdmin === true) || enabled];
    }),
  ) as FeatureAccess;
}

export function knownOverrides(user: Account): FeatureOverrides {
  return Object.fromEntries(
    featureKeys
      .filter((key) => typeof user.featureAccess?.[key] === 'boolean')
      .map((key) => [key, user.featureAccess![key]]),
  );
}
