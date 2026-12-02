/**
 * F-1150 (заказчик 02.12): «после добавления фото в закупку — удалить старые и загрузить новые (если ошибка)».
 * В форме сохранённое фото только ОТМЕЧАЕТСЯ к удалению; удаляем при «Сохранить» (отмена формы ничего не трогает).
 * Файл на диске сервер удаляет сам после фиксации удаления (purchases.models.delete_photo_file_on_delete) — мусор
 * не копится. Удаляем по одному: отказ одного фото не мешает остальным.
 */
export interface PhotoRemovalResult {
  deleted: number[]
  failed: number[]
}

function httpStatus(error: unknown): number | undefined {
  return (error as { response?: { status?: number } } | null)?.response?.status
}

export async function deleteMarkedPhotos(
  photoIds: readonly number[],
  del: (photoId: number) => Promise<unknown>,
): Promise<PhotoRemovalResult> {
  const result: PhotoRemovalResult = { deleted: [], failed: [] }
  for (const id of new Set(photoIds)) {
    try {
      await del(id)
      result.deleted.push(id)
    } catch (error) {
      // уже удалено (другая вкладка, другой пользователь) — цель достигнута
      if (httpStatus(error) === 404) { result.deleted.push(id) } else { result.failed.push(id) }
    }
  }
  return result
}
