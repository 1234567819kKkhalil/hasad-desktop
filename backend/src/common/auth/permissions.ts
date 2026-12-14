export const SECTIONS = [
  'martyrs',
  'orphans',
  'widows',
  'benefits',
  'visits',
  'sync',
  'stats',
  'lookups',
  'alerts',
  'users',
  'audit',
  'backups',
] as const;
export type Section = (typeof SECTIONS)[number];

/**
 * الإجراءات اللي بيعطيها المدير للموظف.
 * التصدير صار نوعين: Excel لحاله، وPDF/Word لحاله (المدير بيعطي واحد أو الاثنين).
 */
export const ACTIONS = ['view', 'create', 'update', 'delete', 'excel', 'pdf'] as const;
export type GrantableAction = (typeof ACTIONS)[number];
/** `export` = أي نوع تصدير (الحارس بيحدد النوع من صيغة الملف المطلوبة) */
export type Action = GrantableAction | 'export';

export type PermissionMap = Partial<Record<Section, GrantableAction[]>>;

const ALL: GrantableAction[] = [...ACTIONS];

/** قوالب صلاحيات جاهزة يختار منها المدير ثم يعدّل */
export const PERMISSION_TEMPLATES: Record<string, PermissionMap> = {
  dataEntry: {
    martyrs: ['view', 'create', 'update'],
    orphans: ['view'],
    widows: ['view', 'create', 'update'],
    benefits: ['view', 'create'],
    visits: ['view', 'create', 'update'],
    sync: ['view'],
    lookups: ['view'],
    alerts: ['view'],
    stats: ['view'],
  },
  viewer: {
    martyrs: ['view'],
    orphans: ['view'],
    widows: ['view'],
    benefits: ['view'],
    visits: ['view'],
    stats: ['view'],
    alerts: ['view'],
    lookups: ['view'],
  },
  benefitsOfficer: {
    martyrs: ['view'],
    orphans: ['view'],
    widows: ['view'],
    benefits: ['view', 'create', 'update', 'delete', 'excel', 'pdf'],
    lookups: ['view', 'create', 'update'],
    stats: ['view'],
  },
  supervisor: Object.fromEntries(
    SECTIONS.filter((s) => !['users', 'backups', 'audit'].includes(s)).map((s) => [s, ALL]),
  ) as PermissionMap,
};

/** تنظيف الصلاحيات، وتحويل الصلاحية القديمة "export" لـ Excel + PDF */
export function sanitizePermissions(input: unknown): PermissionMap {
  const out: PermissionMap = {};
  if (!input || typeof input !== 'object') return out;
  for (const s of SECTIONS) {
    const acts = (input as Record<string, unknown>)[s];
    if (!Array.isArray(acts)) continue;
    const valid = new Set<GrantableAction>();
    for (const a of acts) {
      if (a === 'export') {
        valid.add('excel');
        valid.add('pdf');
      } else if ((ACTIONS as readonly string[]).includes(a as string)) valid.add(a as GrantableAction);
    }
    if (valid.size) out[s] = [...valid];
  }
  return out;
}

export interface AuthUser {
  id: string;
  username: string;
  code: string | null;
  fullName: string;
  isAdmin: boolean;
  permissions: PermissionMap;
}

export function can(user: AuthUser, section: Section, action: Action): boolean {
  if (user.isAdmin) return true;
  const acts = user.permissions?.[section] ?? [];
  if (action === 'export') return acts.includes('excel') || acts.includes('pdf');
  return acts.includes(action);
}

/** نوع صلاحية التصدير المطلوبة حسب صيغة الملف */
export function exportActionFor(format: unknown): Action {
  if (format === 'xlsx') return 'excel';
  if (format === 'pdf' || format === 'doc' || format === 'docx') return 'pdf';
  return 'export';
}
