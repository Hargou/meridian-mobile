import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as MediaLibrary from 'expo-media-library/legacy';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLayoutScale } from '../hooks/useLayoutScale';
import { API_ORIGIN } from '../config';
import { ApiError, createApi } from '../lib/api';
import { jpegDataUrl } from '../lib/compress';
import { cleanPlaceName, coordinateLabel, exifGps, exifWhen, partsFromEpoch, validLatLng } from '../lib/dates';
import { isDuplicateUpload } from '../lib/duplicates';
import { confirmFeedback, tapFeedback } from '../lib/feedback';
import { PrefetchQueue } from '../lib/prefetch';
import { pullRandomPhoto, readAssetInfo, requestLibraryAccess, type LibraryAccess } from '../lib/roll';
import { slotCount } from '../lib/settings';
import { surpriseProgress, surpriseTarget, surpriseTries, uploadSurpriseBatch } from '../lib/surprise';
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
  const layout = useLayoutScale();
  const exclude = useRef(new Set<string>(session.uploadedAssetIds));
  const alive = useRef(true);
  const sendRef = useRef(session.send);
  sendRef.current = session.send;
  const blindRef = useRef(false);
  const queue = useRef(new PrefetchQueue<RouletteCard>());
  const busyRef = useRef(false);
  const uploadedRef = useRef(new Set(session.uploadedAssetIds));
  uploadedRef.current = new Set(session.uploadedAssetIds);

  const [access, setAccess] = useState<LibraryAccess | null>(null);
  const [card, setCard] = useState<RouletteCard | null>(null);
  const [loading, setLoading] = useState('Asking for your photo library…');
  const [editingPlace, setEditingPlace] = useState(false);
  const [editingDate, setEditingDate] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [skipping, setSkipping] = useState(false);
  const [blind, setBlind] = useState(false);
  const [blindRun, setBlindRun] = useState<{ kept: number; tried: number; target: number } | null>(null);
  const slots = session.state ? slotCount(session.state.settings.rounds, session.state.yourPhotos.length) : 5;
  const [blindCount, setBlindCount] = useState(Math.max(1, slots || 1));
  const [mapGesture, setMapGesture] = useState(false);
  const [blindStatus, setBlindStatus] = useState('');
  const [surpriseRun, setSurpriseRun] = useState('');

  useEffect(() => {
    for (const id of session.uploadedAssetIds) exclude.current.add(id);
  }, [session.uploadedAssetIds]);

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
      queue.current.clear();
      sendRef.current({ type: 'activity', activity: null });
    };
    // Permission is requested once, when the deck opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function placeNameFor(lat: number, lng: number): Promise<string> {
    try {
      return cleanPlaceName((await api.reverse(lat, lng)).name) || coordinateLabel(lat, lng);
    } catch {
      return coordinateLabel(lat, lng);
    }
  }

  async function drawCard(quiet = false): Promise<RouletteCard | null> {
    let photo;
    try {
      photo = await pullRandomPhoto(exclude.current, {
        onStatus: (message) => {
          if (!quiet && alive.current) setLoading(message);
        },
        onProgress: (loaded, total) => {
          if (quiet || !alive.current) return;
          setLoading(`Looking through your library… ${loaded.toLocaleString()} of ${total.toLocaleString()}`);
        },
      });
    } catch {
      return null;
    }
    if (!photo) return null;
    exclude.current.add(photo.id);
    const when = partsFromEpoch(photo.creationTime);
    const coords = validLatLng(photo.latitude, photo.longitude);
    const placeName = coords ? await placeNameFor(coords.lat, coords.lng) : '';
    return {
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
    };
  }

  function showCard(next: RouletteCard) {
    setCard(next);
    setEditingPlace(next.lat == null);
    setEditingDate(!next.when);
    setLoading('');
    setMapGesture(false);
    queue.current.prime(() => drawCard(true));
  }

  async function showRandom() {
    const ready = queue.current.peek();
    if (!ready) {
      setLoading('Drawing a photo from your library…');
      setCard(null);
    }
    setMapGesture(false);
    const next = await queue.current.take(() => drawCard(false));
    if (!alive.current) return;
    if (!next) {
      setLoading('');
      setCard(null);
      session.toast('No more photos turned up in the library.');
      return;
    }
    if (blindRef.current) return;
    showCard(next);
  }

  async function pickManual() {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        exif: true,
        quality: 1,
      });
      if (result.canceled || !result.assets[0] || !alive.current) return;
      const asset = result.assets[0];
      const assetId = asset.assetId || asset.uri;
      if (uploadedRef.current.has(assetId)) {
        session.toast('That photo is already in this game.');
        return;
      }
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
      const placeName = coords ? await placeNameFor(coords.lat, coords.lng) : '';
      const uri = info?.localUri || asset.uri;
      queue.current.clear();
      setCard({
        source: 'picker',
        id: assetId,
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
    } catch {
      session.toast('That photo could not be opened.');
      setLoading('');
    }
  }

  async function uploadCard(current: RouletteCard): Promise<'kept' | 'duplicate'> {
    if (!current.when || current.lat == null || current.lng == null) {
      throw new Error('Set a date and a place before adding that photo.');
    }
    if (uploadedRef.current.has(current.id)) return 'duplicate';
    const imageBase64 = await jpegDataUrl(current.localUri, current.width, current.height);
    try {
      await session.uploadPhoto(imageBase64, {
        ...current.when,
        lat: current.lat,
        lng: current.lng,
        placeName: cleanPlaceName(current.placeName) || coordinateLabel(current.lat, current.lng),
      });
    } catch (error) {
      if (error instanceof ApiError && isDuplicateUpload(error.status, error.message)) {
        session.rememberUpload(current.id);
        uploadedRef.current.add(current.id);
        exclude.current.add(current.id);
        return 'duplicate';
      }
      throw error;
    }
    session.rememberUpload(current.id);
    uploadedRef.current.add(current.id);
    exclude.current.add(current.id);
    return 'kept';
  }

  async function accept(current = card) {
    if (!current?.when || current.lat == null || current.lng == null || busyRef.current) return;
    busyRef.current = true;
    setAccepting(true);
    try {
      const result = await uploadCard(current);
      confirmFeedback();
      if (!alive.current) return;
      if (result === 'duplicate') session.toast('That photo is already in this game.');
      if (current.source === 'library' && !blindRef.current) await showRandom();
      else setCard(null);
    } catch (error) {
      session.toast(error instanceof ApiError ? error.message : 'That photo didn’t upload.');
    } finally {
      busyRef.current = false;
      if (alive.current) setAccepting(false);
    }
  }

  async function skip() {
    if (busyRef.current || !card) return;
    busyRef.current = true;
    setSkipping(true);
    tapFeedback();
    try {
      if (card.source === 'picker') await pickManual();
      else await showRandom();
    } finally {
      busyRef.current = false;
      if (alive.current) setSkipping(false);
    }
  }

  async function runBlind(want = blindCount) {
    if (busyRef.current) return;
    const target = Math.max(1, Math.min(want, Math.max(slots, 1)));
    busyRef.current = true;
    setCard(null);
    queue.current.clear();
    setBlindRun({ kept: 0, tried: 0, target });
    sendRef.current({ type: 'activity', activity: 'adding photos' });
    try {
      const result = await uploadSurpriseBatch({
        target,
        maxTries: surpriseTries(target),
        alive: () => alive.current,
        next: async () => {
          setBlindStatus('Drawing a photo from your library…');
          const photo = await pullRandomPhoto(exclude.current, {
            onStatus: (message) => {
              if (alive.current) setBlindStatus(message);
            },
          });
          if (!photo) return null;
          exclude.current.add(photo.id);
          return photo;
        },
        ready: (photo) => Boolean(partsFromEpoch(photo.creationTime) && validLatLng(photo.latitude, photo.longitude)),
        upload: async (photo) => {
          const when = partsFromEpoch(photo.creationTime);
          const coords = validLatLng(photo.latitude, photo.longitude);
          if (!when || !coords) return 'skip';
          if (uploadedRef.current.has(photo.id)) return 'skip';
          const placeName = await placeNameFor(coords.lat, coords.lng);
          try {
            const keptNow = await uploadCard({
              source: 'library',
              id: photo.id,
              localUri: photo.localUri || photo.previewUri,
              previewUri: photo.previewUri || photo.localUri,
              width: photo.width,
              height: photo.height,
              when,
              lat: coords.lat,
              lng: coords.lng,
              placeName,
            });
            return keptNow === 'kept' ? 'kept' : 'skip';
          } catch (error) {
            session.toast(error instanceof ApiError ? error.message : 'The surprise draw stopped early.');
            return 'stop';
          }
        },
        onProgress: (label, kept, tried) => {
          if (!alive.current) return;
          setBlindRun({ kept, tried, target });
          setBlindStatus(label);
        },
      });
      if (alive.current) {
        session.toast(
          result.kept
            ? `Added ${result.kept} ${result.kept === 1 ? 'photo' : 'photos'} without looking.`
            : 'No geotagged photos turned up.',
        );
      }
    } catch (error) {
      session.toast(error instanceof ApiError ? error.message : 'The surprise draw stopped early.');
    } finally {
      busyRef.current = false;
      if (alive.current) setBlindRun(null);
    }
  }

  async function addSurpriseThree() {
    if (busyRef.current) return;
    const target = surpriseTarget(slots, 3);
    if (target < 1) {
      session.toast('No spots left.');
      return;
    }
    busyRef.current = true;
    setSurpriseRun(surpriseProgress(0, target));
    setCard(null);
    queue.current.clear();
    try {
      const result = await uploadSurpriseBatch({
        target,
        maxTries: surpriseTries(target),
        alive: () => alive.current,
        next: async () => {
          const photo = await pullRandomPhoto(exclude.current);
          if (!photo) return null;
          exclude.current.add(photo.id);
          return photo;
        },
        ready: (photo) => Boolean(partsFromEpoch(photo.creationTime) && validLatLng(photo.latitude, photo.longitude)),
        upload: async (photo) => {
          const when = partsFromEpoch(photo.creationTime);
          const coords = validLatLng(photo.latitude, photo.longitude);
          if (!when || !coords) return 'skip';
          try {
            const keptNow = await uploadCard({
              source: 'library',
              id: photo.id,
              localUri: photo.localUri || photo.previewUri,
              previewUri: photo.previewUri || photo.localUri,
              width: photo.width,
              height: photo.height,
              when,
              lat: coords.lat,
              lng: coords.lng,
              placeName: await placeNameFor(coords.lat, coords.lng),
            });
            return keptNow === 'kept' ? 'kept' : 'skip';
          } catch (error) {
            session.toast(error instanceof ApiError ? error.message : 'The surprise photos stopped early.');
            return 'stop';
          }
        },
        onProgress: (label, kept) => {
          if (alive.current) setSurpriseRun(surpriseProgress(kept, target) || label);
        },
      });
      if (alive.current) {
        session.toast(
          result.kept
            ? `Added ${result.kept} surprise ${result.kept === 1 ? 'photo' : 'photos'}.`
            : 'No geotagged photos turned up.',
        );
      }
    } finally {
      busyRef.current = false;
      if (alive.current) {
        setSurpriseRun('');
        if (access?.granted && !blindRef.current) await showRandom();
      }
    }
  }

  async function allowMorePhotos() {
    try {
      await MediaLibrary.presentPermissionsPickerAsync(['photo']);
      const next = await requestLibraryAccess();
      if (!alive.current) return;
      setAccess(next);
      if (next.granted && !blindRef.current && !card) await showRandom();
    } catch {
      session.toast('Choose a photo instead. This build cannot reopen the limited library picker.');
    }
  }

  const ready = Boolean(card?.when && card.lat != null && card.lng != null);
  const limited = Boolean(access?.limited);
  const surpriseCount = surpriseTarget(slots, 3);

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { paddingTop: insets.top + 8, paddingBottom: Math.max(insets.bottom, 12) }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close Photo Roulette" onPress={onClose} style={styles.close}>
          <Text style={styles.closeText}>Close</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Photo Roulette</Text>
        <View style={styles.close} />
      </View>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" scrollEnabled={!mapGesture}>
        <Kicker>Camera roll</Kicker>
        {limited && (
          <View style={styles.notice}>
            <Text style={styles.noticeTitle}>Limited photo access</Text>
            <Text style={styles.meta}>
              Meridian can only draw from the photos you allowed. Add more photos, or choose one yourself.
            </Text>
            <Button label="Allow more photos" kind="line" onPress={() => void allowMorePhotos()} />
            <Button label="Choose a photo" kind="quiet" onPress={() => void pickManual()} />
          </View>
        )}
        {access?.granted === false && (
          <View style={styles.notice}>
            <Text style={styles.noticeTitle}>Photo library is off</Text>
            <Text style={styles.meta}>Choose a photo yourself, or allow library access in Settings and open Photo Roulette again.</Text>
          </View>
        )}
        <ToggleRow
          title="Surprise blind draw"
          detail="Auto-accept geotagged photos without showing them to you."
          value={blind}
          onChange={(next) => {
            setBlind(next);
            blindRef.current = next;
            queue.current.clear();
            if (next) setCard(null);
            else if (access?.granted) void showRandom();
          }}
        />
        {surpriseRun ? (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.accent} />
            <Text style={styles.meta}>{surpriseRun}</Text>
          </View>
        ) : blind ? (
          <View style={styles.blindBox}>
            <Text style={styles.blindTitle}>Draw without looking</Text>
            <Text style={styles.meta}>Only photos that already have a date and a place are kept. You will not see them.</Text>
            <View style={styles.countRow}>
              <Pressable accessibilityRole="button" accessibilityLabel="Fewer surprise photos" onPress={() => setBlindCount((n) => Math.max(1, n - 1))} style={styles.countBtn}>
                <Text style={styles.countBtnText}>−</Text>
              </Pressable>
              <Text style={styles.countValue}>{blindCount}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="More surprise photos"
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
            <Image source={{ uri: card.previewUri }} style={[styles.photo, { height: layout.roulettePhoto }]} contentFit="cover" accessibilityLabel="Random photo" />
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
              <Pressable accessibilityRole="button" accessibilityLabel={editingDate ? 'Hide date' : 'Edit date'} onPress={() => setEditingDate((open) => !open)} style={styles.textBtn}>
                <Text style={styles.textBtnLabel}>{editingDate ? 'Hide date' : 'Edit date'}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={editingPlace ? 'Hide map' : 'Quick edit place'} onPress={() => setEditingPlace((open) => !open)} style={styles.textBtn}>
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
                disabled={!ready || accepting || skipping}
                testID="accept-photo"
                style={styles.action}
              />
              <Button
                label={skipping ? 'Drawing…' : 'Skip'}
                kind="line"
                onPress={() => void skip()}
                disabled={accepting || skipping}
                testID="skip-photo"
                style={styles.action}
              />
            </View>
            <Button
              label={surpriseCount > 0 ? 'Add 3 surprise photos' : 'No spots left'}
              kind="line"
              disabled={surpriseCount < 1 || accepting || skipping}
              onPress={() => void addSurpriseThree()}
            />
          </View>
        ) : (
          <View style={styles.card}>
            <Text style={styles.meta}>Pull a photo from the library, or choose one yourself.</Text>
            <Button
              label="Add 3 surprise photos"
              kind="line"
              disabled={surpriseCount < 1 || !access?.granted}
              onPress={() => void addSurpriseThree()}
            />
          </View>
        )}
        <Button label="Choose a photo" kind="line" onPress={() => void pickManual()} />
      </ScrollView>
    </KeyboardAvoidingView>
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
  photo: { width: '100%', height: 280, borderRadius: 16, backgroundColor: colors.paper2 },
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
  notice: {
    gap: 8,
    backgroundColor: colors.card,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.line,
  },
  noticeTitle: { fontFamily: fonts.semibold, color: colors.ink, fontSize: 16 },
});
