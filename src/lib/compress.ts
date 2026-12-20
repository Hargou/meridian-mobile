import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { fittedSize } from './dates';

/** Resize to a max edge of 1920 and return a JPEG data URL the room API accepts. */
export async function jpegDataUrl(uri: string, width: number, height: number, maxEdge = 1920): Promise<string> {
  const context = ImageManipulator.manipulate(uri, { maxWidth: maxEdge, maxHeight: maxEdge });
  try {
    const fit = fittedSize(width, height, maxEdge);
    if (fit) context.resize(fit);
    const image = await context.renderAsync();
    try {
      const saved = await image.saveAsync({
        format: SaveFormat.JPEG,
        compress: 0.82,
        base64: true,
      });
      if (!saved.base64) throw new Error('Could not encode that photo.');
      return `data:image/jpeg;base64,${saved.base64}`;
    } finally {
      image.release();
    }
  } finally {
    context.release();
  }
}
