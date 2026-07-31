import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as repository from '@/data/repository'
import type { AddClothingInput } from '@/data/repository'
import type { Clothing, ClothingCategory, ClothingThickness, Season } from '@/types/clothing'
import { resizeImage } from './resizeImage'

export type ClothingWithUrl = Clothing & { imageUrl: string | null }

export const closetKeys = {
  list: ['clothes'] as const,
}

export function useClothes() {
  return useQuery({
    queryKey: closetKeys.list,
    queryFn: async (): Promise<ClothingWithUrl[]> => {
      const rows = await repository.listClothes()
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

export function useAddClothing() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: AddClothingFormInput) => {
      // 원본 대신 줄인 이미지를 저장한다. 기기 저장 공간을 아끼고 목록 렌더도 빨라진다.
      const photo = await resizeImage(input.file)
      const payload: AddClothingInput = {
        photo,
        category: input.category,
        thickness: input.thickness,
        seasons: input.seasons,
        waterproof: input.waterproof,
      }
      return repository.addClothing(payload)
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: closetKeys.list })
    },
  })
}

export function useDeleteClothing() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (clothing: Clothing) => repository.deleteClothing(clothing),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: closetKeys.list })
    },
  })
}
