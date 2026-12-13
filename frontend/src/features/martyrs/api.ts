import { useQuery } from '@tanstack/react-query'
import { api } from '../../core/api/client'
import type { FamilyMember, Martyr, MartyrFile, Paged } from '../../core/types'

export interface MartyrFilters {
  q?: string
  classification?: string
  maritalStatus?: string
  from?: string
  to?: string
  martyrdomFrom?: string
  martyrdomTo?: string
  hasChildren?: string
  sort?: string
  order?: 'asc' | 'desc'
  page?: number
  pageSize?: number
  deleted?: string
  personStatus?: string
  incomeSource?: string
  housingType?: string
  housingOwnership?: string
  employer?: string
  address?: string
  hasGuardian?: string
  hasWallet?: string
  hasPhoto?: string
  hasWives?: string
}

export function useMartyrs(f: MartyrFilters, path = '/martyrs') {
  return useQuery({
    queryKey: ['martyrs', path, f],
    queryFn: async () => (await api.get<Paged<Martyr>>(path, { params: f })).data,
    placeholderData: (prev) => prev,
  })
}

export function useMartyrFile(id?: string) {
  return useQuery({
    queryKey: ['martyr', id],
    queryFn: async () => (await api.get<MartyrFile>(`/martyrs/${id}`)).data,
    enabled: !!id,
  })
}

export function useMembers(martyrId?: string) {
  return useQuery({
    queryKey: ['martyr', martyrId, 'members'],
    queryFn: async () => (await api.get<FamilyMember[]>(`/martyrs/${martyrId}/members`)).data,
    enabled: !!martyrId,
  })
}

export async function checkNationalId(nationalId: string, exclude?: string) {
  return (
    await api.get<{
      martyr: { id: string; fullName: string; deleted: boolean } | null
      wife: { fullName: string; martyrName: string } | null
      child: { fullName: string; martyrName: string } | null
    }>(`/martyrs/check-id/${nationalId}`, { params: { exclude } })
  ).data
}
