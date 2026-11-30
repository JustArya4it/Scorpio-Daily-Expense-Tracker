import imageCompression from 'browser-image-compression';

export interface CompressedImageResult {
  dataUrl: string;
  sizeBytes: number;
  fileName: string;
}

/**
 * Compresses an image file (e.g. from camera or file picker)
 * reducing typical 3MB-8MB photos down to ~100KB-250KB without losing readability.
 */
export async function compressImage(file: File): Promise<CompressedImageResult> {
  const options = {
    maxSizeMB: 0.3, // Maximum ~300KB
    maxWidthOrHeight: 1280, // Keep dimensions crisp for receipts
    useWebWorker: true,
    fileType: 'image/jpeg'
  };

  try {
    const compressedBlob = await imageCompression(file, options);
    const dataUrl = await imageCompression.getDataUrlFromFile(compressedBlob);
    return {
      dataUrl,
      sizeBytes: compressedBlob.size,
      fileName: file.name
    };
  } catch (err) {
    console.warn('Compression failed, falling back to original base64:', err);
    const fallbackDataUrl = await readFileAsDataUrl(file);
    return {
      dataUrl: fallbackDataUrl,
      sizeBytes: file.size,
      fileName: file.name
    };
  }
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
