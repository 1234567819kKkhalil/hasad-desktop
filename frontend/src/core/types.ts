export type Section =
  | 'martyrs' | 'orphans' | 'widows' | 'benefits' | 'stats' | 'lookups' | 'alerts' | 'users' | 'audit' | 'backups'
export type Action = 'view' | 'create' | 'update' | 'delete' | 'export'
export type PermissionMap = Partial<Record<Section, Action[]>>

export const SECTIONS: Section[] = ['martyrs', 'orphans', 'widows', 'benefits', 'stats', 'lookups', 'alerts', 'users', 'audit', 'backups']
export const ACTIONS: Action[] = ['view', 'create', 'update', 'delete', 'export']

export interface AuthUser {
  id: string
  username: string
  fullName: string
  isAdmin: boolean
  permissions: PermissionMap
}

export interface Paged<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

export type Classification = 'NEEDY' | 'MEDIUM' | 'GOOD' | 'EXCELLENT'
export type MaritalStatus = 'SINGLE' | 'MARRIED' | 'DIVORCED' | 'WIDOWER'
export type Gender = 'MALE' | 'FEMALE'
export type DocKind = 'DEATH_CERT' | 'MARTYR_ID' | 'GUARDIAN_ID' | 'BIRTH_CERT' | 'WIFE_ID' | 'PHOTO' | 'BIOGRAPHY' | 'OTHER'
export type PersonStatus = 'MARTYR' | 'PRISONER' | 'MISSING'
export type IncomeSource = 'UNEMPLOYED' | 'FULL_TIME' | 'GOVERNMENT' | 'PRIVATE' | 'OTHER'
export type HousingType = 'CONCRETE' | 'ZINC' | 'TENT'
export type HousingOwnership = 'OWNED' | 'RENTED' | 'CAMP'

export interface Wife {
  id: string
  martyrId: string
  fullName: string
  nationalId: string | null
  birthDate: string | null
  phone: string | null
  walletNumber: string | null
  isRemarried: boolean
  notes: string | null
  updatedAt?: string
}

export interface Child {
  id: string
  martyrId: string
  motherId: string | null
  fullName: string
  nationalId: string | null
  birthDate: string | null
  gender: Gender
  notes: string | null
  age?: number | null
}

export interface DocumentRow {
  id: string
  martyrId: string
  kind: DocKind
  ownerId: string | null
  title?: string | null
  fileName: string
  originalName: string
  mimeType: string
  size: number
  createdAt: string
  __queued?: boolean
}

export interface Martyr {
  id: string
  fileNumber: number
  fullName: string
  nationalId: string
  birthDate: string | null
  martyrdomDate: string | null
  maritalStatus: MaritalStatus
  classification: Classification
  address: string | null
  notes: string | null
  personStatus: PersonStatus
  incomeSource: IncomeSource | null
  employer: string | null
  rank: string | null
  housingType: HousingType | null
  housingOwnership: HousingOwnership | null
  guardianName: string | null
  guardianRelation: string | null
  guardianNationalId: string | null
  guardianPhone: string | null
  guardianAltPhone: string | null
  palpayWallet: string | null
  bankName: string | null
  bankAccount: string | null
  jawwalPay: string | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
  _count?: { children: number; wives: number; documents: number; benefits: number }
  completeness?: number
}

export interface Completeness {
  percent: number
  missing: { kind: DocKind; ownerId?: string; ownerName?: string }[]
}

export interface AuditEntry {
  id: string
  userId: string | null
  userName: string | null
  action: string
  entity: string
  entityId: string | null
  summary: string | null
  before: unknown
  after: unknown
  ip: string | null
  createdAt: string
}

export interface MartyrFile extends Omit<Martyr, 'completeness'> {
  wives: Wife[]
  children: Child[]
  documents: DocumentRow[]
  orphansCount: number
  completeness: Completeness
  history: AuditEntry[]
}

export interface BenefitType {
  id: string
  name: string
  isCash: boolean
  isOther: boolean
  sortOrder: number
}

export interface Donor {
  id: string
  name: string
  phone: string | null
  notes: string | null
}

export interface Benefit {
  id: string
  martyrId: string
  recipientType: 'WIFE' | 'CHILD' | 'GUARDIAN' | 'FAMILY'
  recipientId: string | null
  recipientName: string
  relation: string
  benefitTypeId: string
  otherTypeText: string | null
  amount: string | number | null
  currency: string | null
  quantity: number | null
  donorId: string | null
  date: string
  notes: string | null
  batchId: string | null
  createdAt: string
  updatedAt: string
  deletedAt?: string | null
  martyr: { id: string; fullName: string; nationalId: string; fileNumber: number }
  benefitType: { id: string; name: string; isCash: boolean; isOther: boolean }
  donor: { id: string; name: string } | null
}

export interface FamilyMember {
  type: 'WIFE' | 'CHILD' | 'GUARDIAN'
  id: string | null
  name: string
  relation: string
  relationKey: string
  nationalId?: string | null
}

export interface UserRow {
  id: string
  username: string
  fullName: string
  isAdmin: boolean
  isActive: boolean
  permissions: PermissionMap
  lastLoginAt: string | null
  createdAt: string
  deletedAt: string | null
}
