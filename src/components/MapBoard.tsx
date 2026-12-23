import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Modal, Pressable, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { regionForPoints, type MapPoint, type MapRegion } from '../lib/dates';
import { modalAnimation, motionMs } from '../lib/motion';
import { colors, fonts } from '../theme';

export interface MapPin {
  id: string;
  latitude: number;
  longitude: number;
  color: string;
  title?: string;
  draggable?: boolean;
}

export interface MapLine {
  id: string;
  from: MapPoint;
  to: MapPoint;
  color: string;
}

export function MapBoard({
  pins,
  lines = [],
  onPick,
  onDrag,
  height = 240,
  focus,
  countdown,
  onGestureActive,
}: {
  pins: MapPin[];
  lines?: MapLine[];
  onPick?: (latitude: number, longitude: number) => void;
  onDrag?: (id: string, latitude: number, longitude: number) => void;
  height?: number;
  focus?: MapPoint | null;
  /** Countdown pill in the fullscreen bar. Play passes the round timer. */
  countdown?: ReactNode;
  /** Parent scroll views turn off while the finger is on the map. */
  onGestureActive?: (active: boolean) => void;
}) {
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const inlineRef = useRef<MapView>(null);
  const fullRef = useRef<MapView>(null);
  const [expanded, setExpanded] = useState(false);
  const region = regionForPoints(pins.map((pin) => ({ latitude: pin.latitude, longitude: pin.longitude })));

  useEffect(() => {
    if (!focus) return;
    const next: MapRegion = {
      latitude: focus.latitude,
      longitude: focus.longitude,
      latitudeDelta: expanded ? 0.08 : 0.45,
      longitudeDelta: expanded ? 0.08 : 0.45,
    };
    const duration = motionMs(reducedMotion, 420);
    inlineRef.current?.animateToRegion(next, duration);
    fullRef.current?.animateToRegion(next, duration);
  }, [focus?.latitude, focus?.longitude, expanded, reducedMotion]);

  return (
    <>
      <View style={styles.card}>
        <View style={styles.toolbar}>
          <Text style={styles.toolbarLabel}>{onPick ? 'Tap the map to drop a pin' : 'Guesses and the true pin'}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Expand map"
            onPress={() => setExpanded(true)}
            style={styles.expand}
          >
            <Text style={styles.expandText}>Expand</Text>
          </Pressable>
        </View>
        <View style={[styles.frame, { height }]}>
          <MapCanvas
            mapRef={inlineRef}
            region={region}
            pins={pins}
            lines={lines}
            onPick={onPick}
            onDrag={onDrag}
            onGestureActive={onGestureActive}
          />
          <Text style={styles.attrib}>Maps</Text>
        </View>
      </View>
      <Modal visible={expanded} animationType={modalAnimation(reducedMotion)} presentationStyle="fullScreen" onRequestClose={() => setExpanded(false)}>
        <View style={[styles.full, { paddingTop: insets.top + 8, paddingBottom: Math.max(insets.bottom, 12) }]}>
          <View style={styles.fullBar}>
            <Text style={styles.fullTitle}>{onPick ? 'Drop a pin' : 'The map'}</Text>
            {countdown ? <View style={styles.countPill}>{countdown}</View> : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close map"
              onPress={() => setExpanded(false)}
              style={styles.done}
            >
              <Text style={styles.doneText}>Done</Text>
            </Pressable>
          </View>
          <View style={styles.fullMap}>
            <MapCanvas
              mapRef={fullRef}
              region={focusRegion(focus) ?? region}
              pins={pins}
              lines={lines}
              onPick={onPick}
              onDrag={onDrag}
            />
          </View>
          <Text style={styles.fullHint}>{onPick ? 'The pin stays when you tap Done.' : 'Every guess is tied to the true location.'}</Text>
        </View>
      </Modal>
    </>
  );
}

function focusRegion(focus: MapPoint | null | undefined): MapRegion | null {
  if (!focus) return null;
  return {
    latitude: focus.latitude,
    longitude: focus.longitude,
    latitudeDelta: 0.08,
    longitudeDelta: 0.08,
  };
}

const DRAG_SLOP = 10;

function MapCanvas({
  mapRef,
  region,
  pins,
  lines,
  onPick,
  onDrag,
  onGestureActive,
}: {
  mapRef: RefObject<MapView | null>;
  region: MapRegion;
  pins: MapPin[];
  lines: MapLine[];
  onPick?: (latitude: number, longitude: number) => void;
  onDrag?: (id: string, latitude: number, longitude: number) => void;
  onGestureActive?: (active: boolean) => void;
}) {
  const touch = useRef({ x: 0, y: 0, dragged: false });

  function holdScroll(active: boolean) {
    onGestureActive?.(active);
  }

  function onTouchStart(event: GestureResponderEvent) {
    touch.current = { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY, dragged: false };
    holdScroll(true);
  }

  function onTouchMove(event: GestureResponderEvent) {
    const dx = event.nativeEvent.pageX - touch.current.x;
    const dy = event.nativeEvent.pageY - touch.current.y;
    if (Math.hypot(dx, dy) > DRAG_SLOP) touch.current.dragged = true;
  }

  function releaseScroll() {
    // Let the tap handler run before the parent scroll view takes gestures back.
    setTimeout(() => holdScroll(false), 40);
  }

  return (
    <MapView
      ref={mapRef}
      style={StyleSheet.absoluteFill}
      initialRegion={region}
      scrollEnabled
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={releaseScroll}
      onTouchCancel={releaseScroll}
      onPanDrag={() => {
        touch.current.dragged = true;
        holdScroll(true);
      }}
      onPress={(event) => {
        if (!onPick || touch.current.dragged) return;
        const { latitude, longitude } = event.nativeEvent.coordinate;
        onPick(latitude, longitude);
      }}
      rotateEnabled={false}
      pitchEnabled={false}
      toolbarEnabled={false}
      moveOnMarkerPress={false}
    >
      {lines.map((line) => (
        <Polyline key={line.id} coordinates={[line.from, line.to]} strokeColor={line.color} strokeWidth={3} />
      ))}
      {pins.map((pin) => (
        <Marker
          key={`${pin.id}:${pin.latitude}:${pin.longitude}`}
          coordinate={{ latitude: pin.latitude, longitude: pin.longitude }}
          pinColor={pin.color}
          title={pin.title}
          draggable={pin.draggable}
          onDragStart={() => {
            touch.current.dragged = true;
            holdScroll(true);
          }}
          onDragEnd={(event) => {
            const { latitude, longitude } = event.nativeEvent.coordinate;
            onDrag?.(pin.id, latitude, longitude);
            releaseScroll();
          }}
        />
      ))}
    </MapView>
  );
}

const styles = StyleSheet.create({
  card: { gap: 8 },
  toolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  toolbarLabel: { flex: 1, fontFamily: fonts.sans, color: colors.inkSoft, fontSize: 13 },
  frame: {
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: colors.paper2,
  },
  attrib: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    fontFamily: fonts.medium,
    fontSize: 10,
    color: colors.ink,
    backgroundColor: 'rgba(255,253,248,0.86)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: 'hidden',
  },
  expand: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  expandText: { color: colors.cream, fontFamily: fonts.semibold, fontSize: 15 },
  full: { flex: 1, backgroundColor: colors.paper },
  fullBar: {
    minHeight: 52,
    paddingHorizontal: 16,
    paddingBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  fullTitle: { flexShrink: 1, fontFamily: fonts.serif, fontSize: 26, color: colors.ink },
  done: {
    minHeight: 44,
    minWidth: 72,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneText: { color: colors.card, fontFamily: fonts.semibold, fontSize: 16 },
  fullMap: { flex: 1, marginHorizontal: 12, marginBottom: 8, borderRadius: 20, overflow: 'hidden' },
  countPill: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullHint: {
    textAlign: 'center',
    fontFamily: fonts.sans,
    fontSize: 13,
    color: colors.muted,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
});
