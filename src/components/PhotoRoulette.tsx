import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import * as MediaLibrary from 'expo-media-library/legacy';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { API_ORIGIN } from '../config';
import { ApiError, createApi } from '../lib/api';
import { jpegDataUrl } from '../lib/compress';
import { cleanPlaceName, coordinateLabel, exifGps, exifWhen, partsFromEpoch, validLatLng } from '../lib/dates';
import { pullRandomPhoto, readAssetInfo, requestLibraryAccess, type LibraryAccess } from '../lib/roll';
import { slotCount } from '../lib/settings';
import { useSession } from '../session/SessionProvider';
import { NEUTRAL_WHEN, type WhenParts } from '../types';
import { colors, fonts, hit } from '../theme';
import { PlaceEditor } from './PlaceEditor';
import { TimeControls } from './TimeControls';
import { Button, Kicker, ToggleRow } from './ui';
import { formatWhen } from '../lib/format';

const api = createApi({ origin: API_ORIGIN });

interface RouletteCard {
  source: 'library' | 'picker';
  id: string;
  localUri: string;
  previewUri: string;
  width: number;
  height: number;
  when: WhenParts | null;
  lat: number | null;
  lng: number | null;
  placeName: string;
}

export function PhotoRoulette({ onClose }: { onClose: () => void }) {
  const session = useSession();
  const insets = useSafeAreaInsets();
  const exclude = useRef(new Set<string>());
  const alive = useRef(true);
  const sendRef = useRef(session.send);
  sendRef.current = session.send;
  const blindRef = useRef(false);

  const [access, setAccess] = useState<LibraryAccess | null>(null);
  const [card, setCard] = useState<RouletteCard | null>(null);
  const [loading, setLoading] = useState('Asking for your photo library…');
  const [editingPlace, setEditingPlace] = useState(false);
  const [editingDate, setEditingDate] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [blind, setBlind] = useState(false);
  const [blindRun, setBlindRun] = useState<{ kept: number; tried: number; target: number } | null>(null);
  const slots = session.state ? slotCount(session.state.settings.rounds, session.state.yourPhotos.length) : 5;
  const [blindCount, setBlindCount] = useState(Math.max(1, slots || 1));
  const [mapGesture, setMapGesture] = useState(false);
  const [blindStatus, setBlindStatus] = useState('');

  useEffect(() => {
    alive.current = true;
    sendRef.current({ type: 'activity', activity: 'adding photos' });
    void (async () => {
      const next = await requestLibraryAccess();
      if (!alive.current) return;
      setAccess(next);
      if (next.granted && !blindRef.current) await showRandom();
      else if (alive.current) setLoading('');
    })();
    return () => {
      alive.current = false;
      sendRef.current({ type: 'activity', activity: null });
    };
    // Permission is requested once, when the deck opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function showRandom() {
    setLoading('Drawing a photo from your library…');
    setCard(null);
    setMapGesture(false);
    let photo;
    try {
      photo = await pullRandomPhoto(exclude.current, {
        onStatus: (message) => {
          if (alive.current) setLoading(message);
        },
        onProgress: (loaded, total) => {
          if (!alive.current) return;
          setLoading(`Looking through your library… ${loaded.toLocaleString()} of ${total.toLocaleString()}`);
        },
      });
    } catch {
      if (!alive.current) return;
      setLoading('');
      session.toast('That photo could not be read. Try another.');
      return;
    }
    if (!alive.current) return;
    if (!photo) {
      setLoading('');
      session.toast('No more photos turned up in the library.');
      return;
    }
    exclude.current.add(photo.id);
    const when = partsFromEpoch(photo.creationTime);
    const coords = validLatLng(photo.latitude, photo.longitude);
    let placeName = '';
    if (coords) {
      try {
        placeName = cleanPlaceName((await api.reverse(coords.lat, coords.lng)).name);
      } catch {
        placeName = coordinateLabel(coords.lat, coords.lng);
      }
    }
    if (!alive.current || blindRef.current) return;
    setCard({
      source: 'library',
      id: photo.id,
      localUri: photo.localUri || photo.previewUri,
      previewUri: photo.previewUri || photo.localUri,
      width: photo.width,
      height: photo.height,
      when,
      lat: coords?.lat ?? null,
      lng: coords?.lng ?? null,
      placeName,
    });
    setEditingPlace(!coords);
    setEditingDate(!when);
    setLoading('');
  }

  async function pickManual() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      exif: true,
      quality: 1,
    });
    if (result.canceled || !result.assets[0] || !alive.current) return;
    const asset = result.assets[0];
    let info: MediaLibrary.AssetInfo | null = null;
    if (asset.assetId) {
      try {
        setLoading('Downloading from iCloud…');
        info = await readAssetInfo(asset.assetId, (message) => {
          if (alive.current) setLoading(message);
        });
      } catch {
        info = null;
      }
    }
    const when = (info ? partsFromEpoch(info.creationTime) : null) ?? exifWhen(asset.exif);
    const fromInfo = info?.location ? validLatLng(info.location.latitude, info.location.longitude) : null;
    const coords = fromInfo ?? exifGps(asset.exif);
    let placeName = '';
    if (coords) {
      try {
        placeName = cleanPlaceName((await api.reverse(coords.lat, coords.lng)).name);
      } catch {
        placeName = coordinateLabel(coords.lat, coords.lng);
      }
    }
    const uri = info?.localUri || asset.uri;
    setCard({
      source: 'picker',
      id: asset.assetId || uri,
      localUri: uri,
      previewUri: uri,
      width: info?.width || asset.width,
      height: info?.height || asset.height,
      when,
      lat: coords?.lat ?? null,
      lng: coords?.lng ?? null,
      placeName,
    });
    setEditingPlace(!coords);
    setEditingDate(!when);
    setLoading('');
    setBlind(false);
    blindRef.current = false;
  }

  async function accept(current = card) {
    if (!current?.when || current.lat == null || current.lng == null) return;
    setAccepting(true);
    try {
      const imageBase64 = await jpegDataUrl(current.localUri, current.width, current.height);
      await session.uploadPhoto(imageBase64, {
        ...current.when,
        lat: current.lat,
        lng: current.lng,
        placeName: cleanPlaceName(current.placeName) || coordinateLabel(current.lat, current.lng),
      });
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      if (!alive.current) return;
      if (current.source === 'library' && !blindRef.current) await showRandom();
      else setCard(null);
    } catch (error) {
      session.toast(error instanceof ApiError ? error.message : 'That photo didn’t upload.');
    } finally {
      if (alive.current) setAccepting(false);
    }
  }

  async function runBlind() {
    const target = Math.max(1, blindCount);
    const maxTries = Math.min(80, Math.max(target * 10, target + 12));
    let kept = 0;
    let tried = 0;
    setCard(null);
    setBlindRun({ kept, tried, target });
    sendRef.current({ type: 'activity', activity: 'adding photos' });
    try {
      while (kept < target && tried < maxTries && alive.current) {
        tried += 1;
        setBlindRun({ kept, tried, target });
        setBlindStatus('Drawing a photo from your library…');
        const photo = await pullRandomPhoto(exclude.current, {
          onStatus: (message) => {
            if (alive.current) setBlindStatus(message);
          },
        });
        if (!photo || !alive.current) break;
        exclude.current.add(photo.id);
        const when = partsFromEpoch(photo.creationTime);
        const coords = validLatLng(photo.latitude, photo.longitude);
        if (!when || !coords) continue;
        let placeName = coordinateLabel(coords.lat, coords.lng);
        try {
          const named = cleanPlaceName((await api.reverse(coords.lat, coords.lng)).name);
          if (named) placeName = named;
        } catch {
          placeName = coordinateLabel(coords.lat, coords.lng);
        }
        const imageBase64 = await jpegDataUrl(photo.localUri || photo.previewUri, photo.width, photo.height);
        await session.uploadPhoto(imageBase64, {
          ...when,
          lat: coords.lat,
          lng: coords.lng,
          placeName,
        });
        kept += 1;
        if (alive.current) setBlindRun({ kept, tried, target });
      }
    } catch (error) {
      session.toast(error instanceof ApiError ? error.message : 'The surprise draw stopped early.');
    } finally {
      if (alive.current) {
        setBlindRun(null);
        session.toast(kept ? `Added ${kept} ${kept === 1 ? 'photo' : 'photos'} without looking.` : 'No geotagged photos turned up.');
      }
    }
  }

  const ready = Boolean(card?.when && card.lat != null && card.lng != null);
  const limited = access?.limited || access?.granted === false;

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8, paddingBottom: Math.max(insets.bottom, 12) }]}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" onPress={onClose} style={styles.close}>
          <Text style={styles.closeText}>Close</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Photo Roulette</Text>
        <View style={styles.close} />
      </View>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" scrollEnabled={!mapGesture}>
        <Kicker>Camera roll</Kicker>
        <ToggleRow
          title="Surprise blind draw"
          detail="Auto-accept geotagged photos without showing them to you."
          value={blind}
          onChange={(next) => {
            setBlind(next);
            blindRef.current = next;
            if (next) setCard(null);
            else if (access?.granted) void showRandom();
          }}
        />
        {blind ? (
          <View style={styles.blindBox}>
            <Text style={styles.blindTitle}>Draw without looking</Text>
            <Text style={styles.meta}>Only photos that already have a date and a place are kept. You will not see them.</Text>
            <View style={styles.countRow}>
              <Pressable accessibilityRole="button" onPress={() => setBlindCount((n) => Math.max(1, n - 1))} style={styles.countBtn}>
                <Text style={styles.countBtnText}>−</Text>
              </Pressable>
              <Text style={styles.countValue}>{blindCount}</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => setBlindCount((n) => Math.min(Math.max(slots, 1), n + 1))}
                style={styles.countBtn}
              >
                <Text style={styles.countBtnText}>+</Text>
              </Pressable>
            </View>
            {blindRun ? (
              <View>
                <Text style={styles.blindTitle}>
                  Kept {blindRun.kept} of {blindRun.target}
                </Text>
                <Text style={styles.meta}>{blindStatus || `Checked ${blindRun.tried}. The pictures stay hidden.`}</Text>
                <ActivityIndicator color={colors.accent} />
              </View>
            ) : (
              <Button label={`Draw ${blindCount} unseen`} onPress={() => void runBlind()} disabled={slots < 1} />
            )}
          </View>
        ) : loading ? (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.accent} />
            <Text style={styles.meta}>{loading}</Text>
          </View>
        ) : card ? (
          <View style={styles.card}>
            <Image source={{ uri: card.previewUri }} style={styles.photo} contentFit="cover" accessibilityLabel="Random photo" />
            <View style={styles.badges}>
              <Text style={[styles.badge, card.when ? styles.badgeGood : styles.badgeNeed]}>
                {card.when ? 'Date saved' : 'Needs a date'}
              </Text>
              <Text style={[styles.badge, card.lat != null && card.lng != null ? styles.badgeGood : styles.badgeNeed]}>
                {card.lat != null && card.lng != null ? 'Place saved' : 'Needs Quick edit'}
              </Text>
            </View>
            <Text style={styles.when}>{card.when ? formatWhen(card.when.year, card.when.month, card.when.day, card.when.hour, card.when.minute) : 'No date on this photo'}</Text>
            <Text style={styles.place}>{card.placeName || (card.lat == null ? 'No place saved on this photo' : 'Pin dropped')}</Text>
            {(!card.when || card.lat == null) && (
              <Text style={styles.meta}>
                {!card.when && card.lat == null
                  ? 'This photo has no date or place. Set both before you accept it.'
                  : !card.when
                    ? 'No date was saved. Set one before you accept it.'
                    : 'No place was saved. Quick edit is open so you can drop a pin.'}
              </Text>
            )}
            <View style={styles.editRow}>
              <Pressable accessibilityRole="button" onPress={() => setEditingDate((open) => !open)} style={styles.textBtn}>
                <Text style={styles.textBtnLabel}>{editingDate ? 'Hide date' : 'Edit date'}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => setEditingPlace((open) => !open)} style={styles.textBtn}>
                <Text style={styles.textBtnLabel}>{editingPlace ? 'Hide map' : 'Quick edit'}</Text>
              </Pressable>
            </View>
            {editingDate && (
              <TimeControls
                value={card.when ?? NEUTRAL_WHEN}
                onChange={(when) => setCard({ ...card, when })}
              />
            )}
            {editingPlace && (
              <PlaceEditor
                lat={card.lat}
                lng={card.lng}
                placeName={card.placeName}
                onMapGesture={setMapGesture}
                onChange={(lat, lng, placeName) => setCard({ ...card, lat, lng, placeName })}
              />
            )}
            <View style={styles.actions}>
              <Button
                label={accepting ? 'Adding…' : 'Accept'}
                onPress={() => void accept()}
                disabled={!ready || accepting}
                testID="accept-photo"
                style={styles.action}
              />
              <Button
                label="Skip"
                kind="line"
                onPress={() => {
                  if (card.source === 'picker') void pickManual();
                  else void showRandom();
                }}
                disabled={accepting}
                testID="skip-photo"
                style={styles.action}
              />
            </View>
          </View>
        ) : (
          <Text style={styles.meta}>Pull a photo from the library, or choose one yourself.</Text>
        )}
        {limited && (
          <View style={styles.notice}>
            <Text style={styles.noticeTitle}>{access?.granted ? 'Limited photo access' : 'Photo library is off'}</Text>
            <Text style={styles.meta}>
              Full access lets Meridian draw from the whole camera roll, with the original date and place. You can still choose photos one by one.
            </Text>
          </View>
        )}
        <Button label="Choose a photo" kind="line" onPress={() => void pickManual()} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8 },
  close: { minWidth: 72, minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 },
  closeText: { fontFamily: fonts.semibold, color: colors.accent, fontSize: 16 },
  headerTitle: { fontFamily: fonts.serifItalic, fontSize: 22, color: colors.ink },
  body: { paddingHorizontal: 18, paddingBottom: 28, gap: 14 },
  card: {
    backgroundColor: colors.card,
    borderRadius: 22,
    padding: 12,
    gap: 10,
    borderWidth: 1,
    borderColor: colors.line,
  },
  photo: { width: '100%', height: 320, borderRadius: 16, backgroundColor: colors.paper2 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  badge: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    overflow: 'hidden',
  },
  badgeGood: { color: colors.good, backgroundColor: colors.goodBg },
  badgeNeed: { color: colors.accentDark, backgroundColor: '#f6ddd8' },
  when: { fontFamily: fonts.serif, fontSize: 26, lineHeight: 28, color: colors.ink },
  place: { fontFamily: fonts.medium, fontSize: 16, color: colors.inkSoft },
  editRow: { flexDirection: 'row', gap: 16 },
  textBtn: { minHeight: 44, justifyContent: 'center' },
  textBtnLabel: { fontFamily: fonts.semibold, color: colors.accent, fontSize: 15 },
  actions: { flexDirection: 'row', gap: 10 },
  action: { flex: 1 },
  meta: { fontFamily: fonts.sans, color: colors.inkSoft, fontSize: 15, lineHeight: 21 },
  loading: { minHeight: 180, alignItems: 'center', justifyContent: 'center', gap: 12 },
  blindBox: {
    backgroundColor: colors.card,
    borderRadius: 22,
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: colors.line,
  },
  blindTitle: { fontFamily: fonts.serif, fontSize: 28, color: colors.ink },
  countRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  countBtn: {
    minWidth: hit,
    minHeight: hit,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countBtnText: { fontFamily: fonts.semibold, fontSize: 22, color: colors.ink },
  countValue: { fontFamily: fonts.serif, fontSize: 36, color: colors.ink, minWidth: 48, textAlign: 'center' },
  notice: { gap: 4 },
  noticeTitle: { fontFamily: fonts.semibold, color: colors.ink, fontSize: 16 },
});
