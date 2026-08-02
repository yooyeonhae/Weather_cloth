import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as repository from '@/data/repository'
import type { Clothing, ClothingCategory, ClothingStatus, ClothingThickness, Season } from '@/types/clothing'
import { resizeImage } from './resizeImage'

export type ClothingWithUrl = Clothing & { imageUrl: string | null }

export const closetKeys = {
  list: (childId: string) => ['clothes', childId] as const,
}

export function useClothes(childId: string | null) {
  return useQuery({
    queryKey: closetKeys.list(childId ?? 'none'),
    enabled: childId != null,
    queryFn: async (): Promise<ClothingWithUrl[]> => {
      const rows = await repository.listClothes(childId as string)
      return Promise.all(
        rows.map(async (row) => ({ ...row, imageUrl: await repository.getPhotoUrl(row.imagePath) })),
      )
    },
  })
}

export interface AddClothingFormInput {
  file: File
  category: ClothingCategory
  thickness: ClothingThickness
  seasons: Season[]
  waterproof: boolean
}

export function useAddClothing(childId: string | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: AddClothingFormInput) => {
      if (!childId) throw new Error('아이를 먼저 등록해주세요.')
      // 원본 대신 줄인 이미지를 저장한다. 기기 저장 공간을 아끼고 목록 렌더도 빨라진다.
      const photo = await resizeImage(input.file)
      return repository.addClothing({
        childId,
        photo,
        category: input.category,
        thickness: input.thickness,
        seasons: input.seasons,
        waterproof: input.waterproof,
      })
    },
    onSuccess: () => {
      if (childId) void queryClient.invalidateQueries({ queryKey: closetKeys.list(childId) })
    },
  })
}

export function useDeleteClothing(childId: string | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (clothing: Clothing) => repository.deleteClothing(clothing),
    onSuccess: () => {
      if (childId) void queryClient.invalidateQueries({ queryKey: closetKeys.list(childId) })
    },
  })
}

export function useUpdateClothingStatus(childId: string | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ clothingId, status }: { clothingId: string; status: ClothingStatus }) =>
      repository.updateClothingStatus(clothingId, status),
    onSuccess: () => {
      if (childId) void queryClient.invalidateQueries({ queryKey: closetKeys.list(childId) })
    },
  })
}
