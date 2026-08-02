import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as repository from '@/data/repository'
import type { AppSettings } from '@/types/clothing'

export const settingsKeys = {
  settings: ['settings'] as const,
  shoppingLinks: ['shopping-links'] as const,
  dressCode: (childId: string) => ['dress-code', childId] as const,
}

export function useSettings() {
  return useQuery({
    queryKey: settingsKeys.settings,
    queryFn: (): Promise<AppSettings> => repository.loadSettings(),
  })
}

export function useSaveRegionSettings() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: { regionLabel: string; lat: number | null; lon: number | null }) =>
      repository.saveRegionSettings(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: settingsKeys.settings })
    },
  })
}

// ---------- 다자녀 프로필 ----------

export function useAddChild() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (nickname: string) => repository.addChild(nickname),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: settingsKeys.settings })
    },
  })
}

export function useRenameChild() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ childId, nickname }: { childId: string; nickname: string }) =>
      repository.renameChild(childId, nickname),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: settingsKeys.settings })
    },
  })
}

export function useDeleteChild() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (childId: string) => repository.deleteChild(childId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: settingsKeys.settings })
    },
  })
}

export function useSetActiveChild() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (childId: string) => repository.setActiveChild(childId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: settingsKeys.settings })
    },
  })
}

// ---------- 쇼핑 사이트 연동 ----------

export function useShoppingLinks() {
  return useQuery({
    queryKey: settingsKeys.shoppingLinks,
    queryFn: () => repository.listShoppingLinks(),
  })
}

export function useAddShoppingLink() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ label, url }: { label: string; url: string }) => repository.addShoppingLink(label, url),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: settingsKeys.shoppingLinks })
    },
  })
}

export function useDeleteShoppingLink() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: string) => repository.deleteShoppingLink(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: settingsKeys.shoppingLinks })
    },
  })
}

// ---------- 요일별 지정복 ----------

export function useDressCodeSchedule(childId: string | null) {
  return useQuery({
    queryKey: settingsKeys.dressCode(childId ?? 'none'),
    enabled: childId != null,
    queryFn: () => repository.listDressCodeSchedule(childId as string),
  })
}

export function useSetDressCode(childId: string | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ weekday, clothingId }: { weekday: number; clothingId: string }) => {
      if (!childId) throw new Error('아이를 먼저 선택해주세요.')
      return repository.setDressCodeForWeekday(childId, weekday, clothingId)
    },
    onSuccess: () => {
      if (childId) void queryClient.invalidateQueries({ queryKey: settingsKeys.dressCode(childId) })
    },
  })
}

export function useClearDressCode(childId: string | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (weekday: number) => {
      if (!childId) throw new Error('아이를 먼저 선택해주세요.')
      return repository.clearDressCodeForWeekday(childId, weekday)
    },
    onSuccess: () => {
      if (childId) void queryClient.invalidateQueries({ queryKey: settingsKeys.dressCode(childId) })
    },
  })
}
