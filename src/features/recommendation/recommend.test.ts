import { describe, expect, it } from 'vitest'
import type { Clothing } from '@/types/clothing'
import { recommendOutfit } from './recommend'
import type { TodayWeather } from './weather'

let nextId = 0
function clothing(overrides: Partial<Clothing>): Clothing {
  nextId += 1
  return {
    id: `c${nextId}`,
    category: 'top',
    thickness: 'normal',
    seasons: ['spring', 'summer', 'fall', 'winter'],
    waterproof: false,
    status: 'available',
    imagePath: 'x.jpg',
    createdAt: new Date(0).toISOString(),
    ...overrides,
  }
}

function weather(overrides: Partial<TodayWeather>): TodayWeather {
  return {
    temperatureC: 20,
    humidityPercent: 50,
    precipitationProbability: 0,
    precipitationType: 'none',
    sky: 'clear',
    source: 'live',
    ...overrides,
  }
}

describe('recommendOutfit', () => {
  it('추운 날에는 두꺼운 옷과 겉옷을 고른다', () => {
    const clothes = [
      clothing({ category: 'top', thickness: 'thin' }),
      clothing({ category: 'top', thickness: 'thick' }),
      clothing({ category: 'bottom', thickness: 'thick' }),
      clothing({ category: 'outer', thickness: 'thick' }),
      clothing({ category: 'shoes', thickness: 'normal' }),
    ]

    const result = recommendOutfit(weather({ temperatureC: 2 }), 'winter', clothes)

    expect(result.tops[0]?.thickness).toBe('thick')
    expect(result.outer).not.toBeNull()
    expect(result.missingOuterHint).toBe(false)
  })

  it('추운 날 겉옷이 등록되어 있지 않으면 missingOuterHint를 true로 알려준다', () => {
    const clothes = [
      clothing({ category: 'top', thickness: 'thick' }),
      clothing({ category: 'bottom', thickness: 'thick' }),
      clothing({ category: 'shoes', thickness: 'normal' }),
    ]

    const result = recommendOutfit(weather({ temperatureC: 2 }), 'winter', clothes)

    expect(result.outer).toBeNull()
    expect(result.missingOuterHint).toBe(true)
  })

  it('더운 날에는 겉옷을 추천하지 않는다', () => {
    const clothes = [
      clothing({ category: 'top', thickness: 'thin' }),
      clothing({ category: 'bottom', thickness: 'thin' }),
      clothing({ category: 'outer', thickness: 'thick' }),
      clothing({ category: 'shoes', thickness: 'thin' }),
    ]

    const result = recommendOutfit(weather({ temperatureC: 30 }), 'summer', clothes)

    expect(result.outer).toBeNull()
    expect(result.missingOuterHint).toBe(false)
  })

  it('비가 오면 방수 신발을 우선 고른다', () => {
    const clothes = [
      clothing({ category: 'top', thickness: 'normal' }),
      clothing({ category: 'bottom', thickness: 'normal' }),
      clothing({ category: 'shoes', thickness: 'normal', waterproof: false }),
      clothing({ category: 'shoes', thickness: 'normal', waterproof: true }),
    ]

    const result = recommendOutfit(weather({ temperatureC: 20, precipitationType: 'rain' }), 'spring', clothes)

    expect(result.shoes?.waterproof).toBe(true)
  })

  it('맑은 날에는 방수 신발(장화)을 후보에서 제외한다', () => {
    const clothes = [
      clothing({ category: 'top', thickness: 'normal' }),
      clothing({ category: 'bottom', thickness: 'normal' }),
      clothing({ category: 'shoes', thickness: 'normal', waterproof: true }),
    ]

    const result = recommendOutfit(weather({ temperatureC: 20, precipitationType: 'none' }), 'spring', clothes)

    expect(result.shoes).toBeNull()
  })

  it('비/눈이 오는 날에는 방수 신발(장화)이 다시 후보에 들어온다', () => {
    const clothes = [
      clothing({ category: 'top', thickness: 'normal' }),
      clothing({ category: 'bottom', thickness: 'normal' }),
      clothing({ category: 'shoes', thickness: 'normal', waterproof: true }),
    ]

    const result = recommendOutfit(weather({ temperatureC: 20, precipitationType: 'rain' }), 'spring', clothes)

    expect(result.shoes?.waterproof).toBe(true)
  })

  it('세탁 대기/입을 수 없음 상태의 옷은 후보에서 제외한다', () => {
    const clothes = [
      clothing({ category: 'top', thickness: 'normal', status: 'laundry' }),
      clothing({ category: 'top', thickness: 'normal', status: 'unavailable' }),
      clothing({ category: 'bottom', thickness: 'normal' }),
      clothing({ category: 'shoes', thickness: 'normal' }),
    ]

    const result = recommendOutfit(weather({ temperatureC: 20 }), 'spring', clothes)

    expect(result.tops).toHaveLength(0)
  })

  it('계절이 맞는 옷이 없으면 계절 제한을 완화해서라도 추천한다', () => {
    const clothes = [
      clothing({ category: 'top', thickness: 'normal', seasons: ['summer'] }),
      clothing({ category: 'bottom', thickness: 'normal', seasons: ['summer'] }),
      clothing({ category: 'shoes', thickness: 'normal', seasons: ['summer'] }),
    ]

    const result = recommendOutfit(weather({ temperatureC: 20 }), 'winter', clothes)

    expect(result.tops.length).toBeGreaterThan(0)
    expect(result.bottoms.length).toBeGreaterThan(0)
  })

  it('상의가 1벌뿐이면 있는 만큼만(1개) 반환한다', () => {
    const clothes = [
      clothing({ category: 'top', thickness: 'normal' }),
      clothing({ category: 'bottom', thickness: 'normal' }),
      clothing({ category: 'shoes', thickness: 'normal' }),
    ]

    const result = recommendOutfit(weather({ temperatureC: 20 }), 'spring', clothes)

    expect(result.tops).toHaveLength(1)
  })

  it('원피스/세트는 상·하의와 별개 후보로 최대 1개 나온다', () => {
    const clothes = [
      clothing({ category: 'top', thickness: 'normal' }),
      clothing({ category: 'bottom', thickness: 'normal' }),
      clothing({ category: 'dress', thickness: 'normal' }),
      clothing({ category: 'dress', thickness: 'normal' }),
      clothing({ category: 'shoes', thickness: 'normal' }),
    ]

    const result = recommendOutfit(weather({ temperatureC: 20 }), 'spring', clothes)

    expect(result.dresses).toHaveLength(1)
    expect(result.tops).toHaveLength(1)
  })

  it('최근 노출된 옷은 후순위로 밀리지만 제외되지는 않는다', () => {
    const recent = clothing({ category: 'top', thickness: 'normal' })
    const fresh = clothing({ category: 'top', thickness: 'normal' })
    const clothes = [
      recent,
      fresh,
      clothing({ category: 'bottom', thickness: 'normal' }),
      clothing({ category: 'shoes', thickness: 'normal' }),
    ]

    const result = recommendOutfit(weather({ temperatureC: 20 }), 'spring', clothes, new Set([recent.id]))

    expect(result.tops).toHaveLength(2)
    expect(result.tops[0]?.id).toBe(fresh.id)
  })
})
