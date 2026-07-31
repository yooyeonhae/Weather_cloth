const MAX_EDGE = 1024
const JPEG_QUALITY = 0.82

/**
 * 업로드 전에 사진을 줄인다.
 *  - 버킷 제한(5MB)을 넘기지 않기 위해
 *  - 아침에 옷장/추천 화면을 빨리 띄우기 위해 (PRD 7장: 3초 이내)
 * EXIF를 다시 쓰지 않으므로 촬영 위치 등 메타데이터도 함께 떨어진다.
 */
export async function resizeImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height))
    const width = Math.round(bitmap.width * scale)
    const height = Math.round(bitmap.height * scale)

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height

    const context = canvas.getContext('2d')
    if (!context) throw new Error('이미지를 처리할 수 없습니다.')
    context.drawImage(bitmap, 0, 0, width, height)

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('이미지를 변환하지 못했습니다.'))),
        'image/jpeg',
        JPEG_QUALITY,
      )
    })
  } finally {
    bitmap.close()
  }
}
