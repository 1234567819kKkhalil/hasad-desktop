export const SECTIONS = [
  'martyrs',
  'orphans',
  'widows',
  'benefits',
  'stats',
  'lookups',
  'alerts',
  'users',
  'audit',
  'backups',
] as const;
export type Section = (typeof SECTIONS)[number];

export const ACTIONS = ['view', 'create', 'update', 'delete', 'export'] as const;
export type Action = (typeof ACTIONS)[number];

export type PermissionMap = Partial<Record<Section, Action[]>>;

/** قوالب صلاحيات جاهزة يختار منها المدير ثم يعدّل */
export const PERMISSION_TEMPLATES: Record<string, PermissionMap> = {
  dataEntry: {
    martyrs: ['view', 'create', 'update'],
    orphans: ['view'],
    widows: ['view', 'create', 'update'],
    benefits: ['view', 'create'],
    lookups: ['view'],
    alerts: ['view'],
    stats: ['view'],
  },
  viewer: {
    martyrs: ['view'],
    orphans: ['view'],
    widows: ['view'],
    benefits: ['view'],
    stats: ['view'],
    alerts: ['view'],
    lookups: ['view'],
  },
  benefitsOfficer: {
    martyrs: ['view'],
    orphans: ['view'],
    widows: ['view'],
    benefits: ['view', 'create', 'update', 'delete', 'export'],
    lookups: ['view', 'create', 'update'],
    stats: ['view'],
  },
  supervisor: Object.fromEntries(
    SECTIONS.filter((s) => !['users', 'backups', 'audit'].includes(s)).map(
      (s) => [s, [...ACTIONS]],
    ),
  ) as PermissionMap,
};

export function sanitizePermissions(input: unknown): PermissionMap {
  const out: PermissionMap = {};
  if (!input || typeof input !== 'object') return out;
  for (const s of SECTIONS) {
    const acts = (input as Record<string, unknown>)[s];
    if (Array.isArray(acts)) {
      const valid = acts.filter((a): a is Action =>
        (ACTIONS as readonly string[]).includes(a as string),
      );
      if (valid.length) out[s] = [...new Set(valid)];
    }
  }
  return out;
}

export interface AuthUser {
  id: string;
  username: string;
  fullName: string;
  isAdmin: boolean;
  permissions: PermissionMap;
}

export function can(user: AuthUser, section: Section, action: Action): boolean {
  if (user.isAdmin) return true;
  return !!user.permissions?.[section]?.includes(action);
}
