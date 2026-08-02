import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as repository from '@/data/repository'
import { toDateKey } from '@/lib/date'

/** 오늘(또는 지정한 날짜)에 보호자가 옷장에서 추가로 골라 넣은 옷(PRD 6.1 3번). */
export function useTodayPicks(childId: string | null, date: Date) {
  const dateKey = toDateKey(date)
  return useQuery({
    queryKey: ['today-picks', childId ?? 'none', dateKey],
    enabled: childId != null,
    queryFn: () => repository.listTodayPicks(childId as string, date),
  })
}

export function useAddTodayPick(childId: string | null, date: Date = new Date()) {
  const queryClient = useQueryClient()
  const dateKey = toDateKey(date)

  return useMutation({
    mutationFn: (clothingId: string) => {
      if (!childId) throw new Error('아이를 먼저 선택해주세요.')
      return repository.addTodayPick(childId, date, clothingId)
    },
    onSuccess: () => {
      if (childId) void queryClient.invalidateQueries({ queryKey: ['today-picks', childId, dateKey] })
    },
  })
}

export function useRemoveTodayPick(childId: string | null, date: Date = new Date()) {
  const queryClient = useQueryClient()
  const dateKey = toDateKey(date)

  return useMutation({
    mutationFn: (pickId: string) => repository.removeTodayPick(pickId),
    onSuccess: () => {
      if (childId) void queryClient.invalidateQueries({ queryKey: ['today-picks', childId, dateKey] })
    },
  })
}

/** 온도별 한마디 아래 노출되는 보호자의 하루 댓글(PRD 6.1 4번). */
export function useDailyComment(childId: string | null, date: Date) {
  const dateKey = toDateKey(date)
  return useQuery({
    queryKey: ['daily-comment', childId ?? 'none', dateKey],
    enabled: childId != null,
    queryFn: () => repository.getDailyComment(childId as string, date),
  })
}

export function useSaveDailyComment(childId: string | null, date: Date) {
  const queryClient = useQueryClient()
  const dateKey = toDateKey(date)

  return useMutation({
    mutationFn: (comment: string) => {
      if (!childId) throw new Error('아이를 먼저 선택해주세요.')
      return repository.saveDailyComment(childId, date, comment)
    },
    onSuccess: () => {
      if (childId) void queryClient.invalidateQueries({ queryKey: ['daily-comment', childId, dateKey] })
    },
  })
}

/** 최근 며칠간 노출 이력 — 추천 후보 정렬에서 반복을 피하는 데 쓴다(PRD 6.2 9번). */
export function useRecentOutfitHistory(childId: string | null, date: Date) {
  return useQuery({
    queryKey: ['outfit-history', childId ?? 'none', toDateKey(date)],
    enabled: childId != null,
    queryFn: () => repository.listRecentOutfitHistory(childId as string, date),
  })
}

/** 홈 화면이 오늘의 후보를 확정할 때 호출해 이력에 남긴다. 실패해도 추천 자체는 막지 않는다. */
export function useRecordOutfitHistory() {
  return useMutation({
    mutationFn: ({ childId, date, clothingIds }: { childId: string; date: Date; clothingIds: string[] }) =>
      repository.recordOutfitHistory(childId, date, clothingIds),
  })
}

/** 옷별 마지막 노출일 — 설정 화면 대시보드의 "오래 추천 안 된 옷" 계산용(PRD 6.2 10번). */
export function useLastWornDates(childId: string | null) {
  return useQuery({
    queryKey: ['last-worn-dates', childId ?? 'none'],
    enabled: childId != null,
    queryFn: () => repository.listLastWornDates(childId as string),
  })
}

/** 미세먼지(에어코리아). 실패하면 null — 홈 화면은 배지를 그냥 숨긴다(CLAUDE.md 미세먼지 API 연동 규칙). */
export function useAirQuality(lat: number | null, lon: number | null) {
  return useQuery({
    queryKey: ['air-quality', lat, lon],
    enabled: lat != null && lon != null,
    queryFn: () => repository.getAirQuality(lat as number, lon as number),
    staleTime: 30 * 60 * 1000,
  })
}
