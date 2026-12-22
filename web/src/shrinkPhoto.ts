/** Сторона, после которой на экране разницы уже не видно, а файл растёт. */
const SIDE_MAX = 2560;
/** Лёгкое не пережимаем: выигрыш мал, а качество теряется каждый раз. */
const LIGHT = 700 * 1024;
const QUALITY = 0.86;

/**
 * Фото с телефона — 5–12 МБ, а показывается шириной в экран. Уменьшаем его до
 * отправки: быстрее уходит по мобильной сети и не съедает диск сервера.
 *
 * GIF не трогаем (пропала бы анимация), видео и прочее — тоже. Не вышло или
 * стало не легче — отправляется исходный файл.
 */
export async function shrinkPhoto<T extends Blob>(file: T, side = SIDE_MAX): Promise<T | File> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || typeof createImageBitmap !== 'function') return file;
  let bitmap: ImageBitmap | null = null;
  try {
    // Поворот из снимка применяется здесь же: в новом файле он уже не нужен.
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size <= LIGHT) return file;

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    // У PNG и WebP бывает прозрачность — в JPEG она стала бы чёрной.
    const type = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp';
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, type, QUALITY));
    // Не умеет браузер WebP — молча отдаёт PNG; он годится, если вышел легче.
    if (!blob || blob.size >= file.size) return file;
    const name = file instanceof File ? file.name : 'photo';
    const ext = blob.type === 'image/jpeg' ? 'jpg' : blob.type === 'image/webp' ? 'webp' : 'png';
    return new File([blob], `${name.replace(/\.[^.]*$/, '')}.${ext}`, { type: blob.type });
  } catch {
    return file;
  } finally {
    bitmap?.close();
  }
}
