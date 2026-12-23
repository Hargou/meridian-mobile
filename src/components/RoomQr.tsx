import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { qrDark, qrMatrix } from '../lib/qr';
import { colors, fonts } from '../theme';

const QUIET = 4;

export function RoomQr({ url, code, size }: { url: string; code: string; size: number }) {
  const matrix = useMemo(() => {
    try {
      return qrMatrix(url);
    } catch {
      return null;
    }
  }, [url]);

  if (!matrix) {
    return <Text style={styles.fallback}>The room link is below if the code cannot be drawn.</Text>;
  }

  const cells = matrix.size + QUIET * 2;
  const cell = size / cells;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`QR code for room ${code}. Scan it with the iPhone camera to open the room in Safari.`}
      style={styles.card}
    >
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Rect x={0} y={0} width={size} height={size} fill="#ffffff" />
        {matrix.modules.map((dark, index) => {
          if (!dark) return null;
          const row = Math.floor(index / matrix.size);
          const col = index % matrix.size;
          if (!qrDark(matrix, row, col)) return null;
          return (
            <Rect
              key={`${row}:${col}`}
              x={(col + QUIET) * cell}
              y={(row + QUIET) * cell}
              width={cell}
              height={cell}
              fill="#14120e"
            />
          );
        })}
      </Svg>
      <Text style={styles.caption}>Scan with the other iPhone camera. Safari opens this room.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.card,
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.line,
  },
  caption: {
    fontFamily: fonts.sans,
    color: colors.inkSoft,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  fallback: { fontFamily: fonts.sans, color: colors.muted, fontSize: 14 },
});
