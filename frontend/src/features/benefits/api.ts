import { useQuery } from '@tanstack/react-query'
import { api } from '../../core/api/client'
import type { BenefitType, Donor } from '../../core/types'

export function useBenefitTypes() {
  return useQuery({
    queryKey: ['lookups', 'benefit-types'],
    queryFn: async () => (await api.get<BenefitType[]>('/lookups/benefit-types')).data,
    staleTime: 5 * 60_000,
  })
}

export function useDonors() {
  return useQuery({
    queryKey: ['lookups', 'donors'],
    queryFn: async () => (await api.get<Donor[]>('/lookups/donors')).data,
    staleTime: 5 * 60_000,
  })
}
