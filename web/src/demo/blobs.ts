/**
 * Файлы витрины. Адрес blob: живёт до перезагрузки, а сам файл — в памяти:
 * здесь помнится, какой файл за каким адресом и под каким постоянным ключом
 * он лежит в сохранении (persist.ts).
 */
const byUrl = new Map<string, string>();
const byKey = new Map<string, Blob>();

const newKey = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

export function registerBlob(blob: Blob, key = newKey()): string {
  const url = URL.createObjectURL(blob);
  byUrl.set(url, key);
  byKey.set(key, blob);
  return url;
}

export const blobKeyOf = (url: string) => byUrl.get(url);
export const blobOf = (key: string) => byKey.get(key);
