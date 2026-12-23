import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { motionMs } from '../lib/motion';
import { colors, fonts } from '../theme';

export function ZoomPhoto({ uri, dark = false }: { uri: string; dark?: boolean }) {
  const reducedMotion = useReducedMotion();
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState(1);

  return (
    <View
      style={styles.fill}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        setBox({ width, height });
      }}
    >
      <ScrollView
        style={styles.fill}
        maximumZoomScale={4}
        minimumZoomScale={1}
        bouncesZoom
        centerContent
        contentContainerStyle={{
          width: Math.max(1, box.width * zoom),
          height: Math.max(1, box.height * zoom),
        }}
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
      >
        {box.width > 0 && (
          <Image
            source={{ uri }}
            style={{ width: box.width * zoom, height: box.height * zoom }}
            contentFit="contain"
            transition={motionMs(reducedMotion, 160)}
            accessibilityLabel="Photograph"
          />
        )}
      </ScrollView>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={zoom === 1 ? 'Zoom in' : 'Zoom out'}
        onPress={() => setZoom((current) => (current >= 3 ? 1 : current + 1))}
        style={styles.zoom}
      >
        <Text style={[styles.zoomText, dark && styles.zoomTextDark]}>{zoom === 1 ? 'Zoom' : `${zoom}×`}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  zoom: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    minHeight: 44,
    minWidth: 64,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: 'rgba(20,18,14,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomText: { color: colors.cream, fontFamily: fonts.semibold, fontSize: 14 },
  zoomTextDark: { color: colors.cream },
});
