import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as repository from '@/data/repository'
import type { AppSettings } from '@/types/clothing'

export const settingsKeys = {
  settings: ['settings'] as const,
}

export function useSettings() {
  return useQuery({
    queryKey: settingsKeys.settings,
    queryFn: (): Promise<AppSettings | null> => repository.loadSettings(),
  })
}

export function useSaveSettings() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: Omit<AppSettings, 'updatedAt'>) => repository.saveSettings(input),
    onSuccess: (saved) => {
      queryClient.setQueryData(settingsKeys.settings, saved)
    },
  })
}
