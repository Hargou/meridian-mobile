import { useWindowDimensions } from 'react-native';
import { layoutScale, type LayoutScale } from '../lib/layout';

export function useLayoutScale(): LayoutScale {
  const { width, height } = useWindowDimensions();
  return layoutScale(width, height);
}
