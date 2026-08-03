import '@tensorflow/tfjs'
import * as mobilenet from '@tensorflow-models/mobilenet'

export type GuessableCategory = 'top' | 'bottom' | 'shoes'

export interface CategoryGuess {
  category: GuessableCategory
  confidence: number
}

/**
 * 사진 카테고리 자동 인식(PRD 6.3 14번). MobileNet은 1000개 ImageNet 클래스로 분류하므로
 * "상의/하의/신발"에 해당하는 클래스명을 키워드로 매칭한다. 색상/두께감은 ImageNet
 * 클래스에 없으므로 추정하지 않는다(CLAUDE.md 옷 데이터 모델 규칙, 9장 제외 범위 유지).
 * 아이 옷 사진은 민감 데이터라 모델은 브라우저 안에서만 돌고 사진은 어디로도 전송되지 않는다.
 */
const CATEGORY_KEYWORDS: Record<GuessableCategory, string[]> = {
  top: ['jersey', 'sweatshirt', 'cardigan', 'poncho', 'kimono', 'sweater'],
  bottom: ['jean', 'trouser', 'miniskirt', 'sarong', 'swimming trunks', 'pajama'],
  shoes: ['running shoe', 'sandal', 'clog', 'loafer', 'sock'],
}

// 매칭되는 클래스라도 확신이 너무 낮으면 제안하지 않는다 — 틀린 제안보다 무제안이 낫다.
const CONFIDENCE_THRESHOLD = 0.15

let modelPromise: Promise<mobilenet.MobileNet> | null = null

function loadModel(): Promise<mobilenet.MobileNet> {
  if (!modelPromise) modelPromise = mobilenet.load()
  return modelPromise
}

function matchCategory(className: string): GuessableCategory | null {
  const lower = className.toLowerCase()
  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS) as [GuessableCategory, string[]][]) {
    if (keywords.some((keyword) => lower.includes(keyword))) return category
  }
  return null
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('이미지를 불러오지 못했습니다.'))
    image.src = src
  })
}

/**
 * 사진(objectURL)에서 카테고리를 추정한다. 실패하거나(모델 로드 실패 등) 확신이 낮으면
 * null — 호출부는 이 경우 아무 제안도 하지 않고 기존 수동 카테고리 선택만 남겨둔다.
 */
export async function guessCategoryFromImageUrl(imageUrl: string): Promise<CategoryGuess | null> {
  try {
    const [model, image] = await Promise.all([loadModel(), loadImageElement(imageUrl)])
    const predictions = await model.classify(image)

    for (const prediction of predictions) {
      const category = matchCategory(prediction.className)
      if (category && prediction.probability >= CONFIDENCE_THRESHOLD) {
        return { category, confidence: prediction.probability }
      }
    }
    return null
  } catch {
    return null
  }
}
