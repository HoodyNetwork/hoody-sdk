// Shrinking a picture for a Bot message, in the browser: the chat's canvas helper can emit WebP, which a Bot refuses, so
// this keeps the same size steps while encoding to PNG or JPEG. Null when no smaller picture fits.
import { attach } from '@ask/io';
import { hostEnv } from '@core';

type ImageType = 'image/png' | 'image/jpeg' | 'image/gif';

export const shrinkImage = async (bytes: Uint8Array<ArrayBuffer>, media: ImageType, max: number): Promise<Blob | null> => {
  if (!hostEnv().browserPage || typeof createImageBitmap !== 'function') return null;
  const bmp = await createImageBitmap(new Blob([bytes], { type: media }));
  try {
    for (let step = 0; step < 4; step++) {
      const { w, h } = attach.shrinkSize(bmp.width, bmp.height, step);
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const context = canvas.getContext('2d');
      if (!context) return null;
      context.drawImage(bmp, 0, 0, w, h);
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, media === 'image/jpeg' ? 'image/jpeg' : 'image/png', 0.9));
      if (blob && blob.size <= max) return blob;
    }
    return null;
  } finally {
    bmp.close();
  }
};
