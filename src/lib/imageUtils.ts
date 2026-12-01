import { VALIDATION_LIMITS } from '../types/portal';

function renderCroppedSquareJpeg(
  img: HTMLImageElement,
  size: number,
  quality: number
): string {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to process image in this browser.');
  }

  const minSide = Math.min(img.width, img.height);
  const sx = (img.width - minSide) / 2;
  const sy = (img.height - minSide) / 2;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
  return canvas.toDataURL('image/jpeg', quality);
}

export async function compressProfileImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (PNG, JPG, or WebP).');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Image file must be smaller than 10 MB.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Unable to load the selected image.'));
      image.src = objectUrl;
    });

    let dataUrl = renderCroppedSquareJpeg(img, 160, 0.75);
    if (dataUrl.length > VALIDATION_LIMITS.PHOTO_DATA_URL_MAX) {
      dataUrl = renderCroppedSquareJpeg(img, 128, 0.6);
    }
    if (dataUrl.length > VALIDATION_LIMITS.PHOTO_DATA_URL_MAX) {
      dataUrl = renderCroppedSquareJpeg(img, 96, 0.5);
    }
    if (dataUrl.length > VALIDATION_LIMITS.PHOTO_DATA_URL_MAX) {
      throw new Error('Selected image is too complex. Please choose another photo.');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function renderScaledDocumentJpeg(
  img: HTMLImageElement,
  maxSide: number,
  quality: number
): string {
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to process image in this browser.');
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', quality);
}

export async function compressDocumentImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (PNG, JPG, or WebP).');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Image file must be smaller than 10 MB.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Unable to load the selected image.'));
      image.src = objectUrl;
    });

    const attempts: [number, number][] = [
      [640, 0.72],
      [480, 0.65],
      [360, 0.58],
      [280, 0.5],
    ];
    for (const [side, quality] of attempts) {
      const dataUrl = renderScaledDocumentJpeg(img, side, quality);
      if (dataUrl.length <= VALIDATION_LIMITS.PHOTO_DATA_URL_MAX) {
        return dataUrl;
      }
    }
    throw new Error('Selected document image is too large. Please try a clearer crop or lower resolution image.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
