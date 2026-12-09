export async function compressImageToWebP(
  file: File,
  maxBytes: number = 150 * 1024,
  maxDimension: number = 1080
): Promise<Blob> {
  const imageBitmap = await createImageBitmap(file);
  let width = imageBitmap.width;
  let height = imageBitmap.height;

  if (width > maxDimension || height > maxDimension) {
    const ratio = Math.min(maxDimension / width, maxDimension / height);
    width = Math.round(width * ratio);
    height = Math.round(height * ratio);
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    imageBitmap.close();
    throw new Error('Browser tidak mendukung pemrosesan gambar.');
  }
  ctx.drawImage(imageBitmap, 0, 0, width, height);
  imageBitmap.close();

  const toBlob = (q: number) =>
    new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('Gagal mengompres gambar.'))),
        'image/webp',
        q
      );
    });

  let quality = 0.85;
  let blob = await toBlob(quality);

  while (blob.size > maxBytes && quality > 0.3) {
    quality -= 0.1;
    blob = await toBlob(quality);
  }

  // If still above maxBytes, scale down dimensions once more
  if (blob.size > maxBytes) {
    const scale = Math.sqrt(maxBytes / blob.size) * 0.9;
    canvas.width = Math.max(320, Math.round(width * scale));
    canvas.height = Math.max(320, Math.round(height * scale));
    const ctx2 = canvas.getContext('2d');
    if (ctx2) {
      const img2 = await createImageBitmap(file);
      ctx2.drawImage(img2, 0, 0, canvas.width, canvas.height);
      img2.close();
      blob = await toBlob(0.75);
    }
  }

  return blob;
}
