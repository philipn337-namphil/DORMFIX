import { useQueries, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { api } from './client'
import type { Building, Category, Dormitory, Facility, Page, Residence, Space } from './types'

const FOREVER = { staleTime: Infinity, gcTime: Infinity }

export function useCategories() {
  const q = useQuery({ queryKey: ['categories'], queryFn: () => api<Category[]>('/categories'), ...FOREVER })
  const byId = useMemo(() => new Map((q.data ?? []).map((c) => [c.id, c])), [q.data])
  return { ...q, byId }
}

// Building names are resolved through the dormitory list; the structure is small and rarely changes.
export function useBuildingIndex() {
  const dorms = useQuery({ queryKey: ['dormitories'], queryFn: () => api<Dormitory[]>('/dormitories'), ...FOREVER })
  const buildings = useQueries({
    queries: (dorms.data ?? []).map((d) => ({
      queryKey: ['dormitories', d.id, 'buildings'],
      queryFn: () => api<Building[]>(`/dormitories/${d.id}/buildings`),
      ...FOREVER,
    })),
  })
  const key = buildings.map((b) => b.dataUpdatedAt).join(',')
  return useMemo(() => {
    const map = new Map<number, { building: Building; dormitory?: Dormitory }>()
    buildings.forEach((b) => b.data?.forEach((bd) =>
      map.set(bd.id, { building: bd, dormitory: dorms.data?.find((d) => d.id === bd.dormitoryId) })))
    return map
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, dorms.data])
}

export function useSpace(spaceId: number | null | undefined) {
  return useQuery({
    queryKey: ['spaces', spaceId],
    queryFn: () => api<Space>(`/spaces/${spaceId}`),
    enabled: !!spaceId,
    ...FOREVER,
  })
}

export function useSpaceLabel(spaceId: number | null | undefined) {
  const space = useSpace(spaceId)
  const buildings = useBuildingIndex()
  if (!space.data) return spaceId ? '' : ''
  const b = buildings.get(space.data.buildingId)
  return [b?.dormitory?.name, b?.building.name, space.data.name].filter(Boolean).join(' · ')
}

export function useFacilities(spaceId: number | null | undefined) {
  return useQuery({
    queryKey: ['spaces', spaceId, 'facilities'],
    queryFn: () => api<Facility[]>(`/spaces/${spaceId}/facilities`),
    enabled: !!spaceId,
    staleTime: 60_000,
  })
}

export function useMyCurrentResidence() {
  return useQuery({
    queryKey: ['me', 'residences', 'current'],
    queryFn: () => api<Page<Residence>>('/me/residences', { query: { current: true, size: 1 } })
      .then((p) => p.content[0] ?? null),
    staleTime: 60_000,
  })
}
