import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { API_ORIGIN } from '../config';
import { createApi } from '../lib/api';
import { cleanPlaceName, coordinateLabel } from '../lib/dates';
import { tapFeedback } from '../lib/feedback';
import type { PlaceHit } from '../types';
import { colors, fonts, hit } from '../theme';
import { MapBoard } from './MapBoard';

const api = createApi({ origin: API_ORIGIN });

export function PlaceEditor({
  lat,
  lng,
  placeName,
  color = colors.accent,
  onChange,
  mapHeight = 220,
  countdown,
  onMapGesture,
}: {
  lat: number | null;
  lng: number | null;
  placeName: string;
  color?: string;
  onChange: (lat: number, lng: number, placeName: string) => void;
  mapHeight?: number;
  countdown?: ReactNode;
  onMapGesture?: (active: boolean) => void;
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PlaceHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [focus, setFocus] = useState<{ latitude: number; longitude: number } | null>(
    lat != null && lng != null ? { latitude: lat, longitude: lng } : null,
  );
  const requestId = useRef(0);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setSearching(false);
      setSearchError('');
      return;
    }
    const id = ++requestId.current;
    setSearching(true);
    const timer = setTimeout(() => {
      void api
        .geocode(q)
        .then((data) => {
          if (requestId.current !== id) return;
          setResults(data.results.slice(0, 6));
          setSearchError(data.results.length ? '' : 'No places matched that search.');
          setSearching(false);
        })
        .catch(() => {
          if (requestId.current !== id) return;
          setSearching(false);
          setSearchError('Place search failed. Try again, or drop a pin.');
        });
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  async function choose(nextLat: number, nextLng: number, name?: string) {
    tapFeedback();
    setFocus({ latitude: nextLat, longitude: nextLng });
    let place = name ? cleanPlaceName(name) : '';
    if (!place) {
      try {
        place = cleanPlaceName((await api.reverse(nextLat, nextLng)).name);
      } catch {
        place = coordinateLabel(nextLat, nextLng);
      }
    }
    onChange(nextLat, nextLng, place || coordinateLabel(nextLat, nextLng));
  }

  return (
    <View style={styles.wrap}>
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search a city or landmark"
        placeholderTextColor={colors.muted}
        accessibilityLabel="Search a city or landmark"
        autoCorrect={false}
        style={styles.input}
      />
      {searching && <ActivityIndicator color={colors.accent} style={styles.spinner} />}
      {searchError ? <Text style={styles.caption}>{searchError}</Text> : null}
      {results.length > 0 && (
        <View style={styles.results}>
          {results.map((hit) => (
            <Pressable
              key={`${hit.lat}:${hit.lng}:${hit.name}`}
              accessibilityRole="button"
              onPress={() => {
                setQuery(hit.name);
                setResults([]);
                void choose(hit.lat, hit.lng, hit.name);
              }}
              style={styles.result}
            >
              <Text style={styles.resultText}>{hit.name}</Text>
            </Pressable>
          ))}
        </View>
      )}
      <MapBoard
        height={mapHeight}
        focus={focus}
        pins={
          lat != null && lng != null
            ? [{ id: 'pin', latitude: lat, longitude: lng, color, title: placeName || 'Pin', draggable: true }]
            : []
        }
        onPick={(nextLat, nextLng) => void choose(nextLat, nextLng)}
        onDrag={(_id, nextLat, nextLng) => void choose(nextLat, nextLng)}
        countdown={countdown}
        onGestureActive={onMapGesture}
      />
      <Text style={styles.caption}>{placeName || 'Tap the map to drop a pin.'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  input: {
    minHeight: hit,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.card,
    paddingHorizontal: 14,
    fontFamily: fonts.medium,
    fontSize: 16,
    color: colors.ink,
  },
  spinner: { alignSelf: 'flex-start' },
  results: {
    borderRadius: 14,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: 'hidden',
  },
  result: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 8 },
  resultText: { fontFamily: fonts.medium, color: colors.ink, fontSize: 15 },
  caption: { fontFamily: fonts.sans, color: colors.inkSoft, fontSize: 14 },
});
