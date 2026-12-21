import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ReactionBar } from '../components/ReactionBar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MapBoard } from '../components/MapBoard';
import { ZoomPhoto } from '../components/ZoomPhoto';
import { Avatar, Button, Kicker, Meter } from '../components/ui';
import { resolveMediaUrl } from '../config';
import { formatDistance, formatPoints, formatTimeGap, formatWhen } from '../lib/format';
import { canAdvanceReveal } from '../lib/settings';
import { useSession } from '../session/SessionProvider';
import type { GuessView } from '../types';
import { colors, fonts } from '../theme';

export function RevealScreen() {
  const session = useSession();
  const insets = useSafeAreaInsets();
  const state = session.state;
  const reveal = state?.reveal;
  const [now, setNow] = useState(Date.now());
  const [zoom, setZoom] = useState(false);
  const [mapGesture, setMapGesture] = useState(false);
  const [advancing, setAdvancing] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [reveal?.index]);

  useEffect(() => {
    if (!reveal) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setAdvancing(false);
  }, [reveal?.index]);

  if (!state || !reveal) return null;
  const canAdvance = canAdvanceReveal(state.canControl, reveal.revealedAt, now, session.serverOffset);
  const pins = [
    {
      id: 'truth',
      latitude: reveal.truth.lat,
      longitude: reveal.truth.lng,
      color: colors.accent,
      title: reveal.truth.placeName || 'The photo',
    },
    ...reveal.guesses
      .filter((guess) => guess.lat != null && guess.lng != null)
      .map((guess) => ({
        id: guess.playerId,
        latitude: guess.lat as number,
        longitude: guess.lng as number,
        color: guess.color,
        title: guess.name,
      })),
  ];
  const lines = reveal.guesses
    .filter((guess) => guess.lat != null && guess.lng != null)
    .map((guess) => ({
      id: guess.playerId,
      from: { latitude: guess.lat as number, longitude: guess.lng as number },
      to: { latitude: reveal.truth.lat, longitude: reveal.truth.lng },
      color: guess.color,
    }));

  if (zoom) {
    return (
      <View style={[styles.zoom, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <Pressable accessibilityRole="button" onPress={() => setZoom(false)} style={styles.zoomClose}>
          <Text style={styles.zoomCloseText}>Close</Text>
        </Pressable>
        <ZoomPhoto uri={resolveMediaUrl(reveal.photoUrl)} dark />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      scrollEnabled={!mapGesture}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 24 }]}
    >
      <View style={styles.mast}>
        <Text style={styles.brand}>Meridian</Text>
        <Text style={styles.meta}>
          Round {reveal.index} / {reveal.total}
        </Text>
      </View>
      <Pressable accessibilityRole="button" onPress={() => setZoom(true)}>
        <View style={styles.photo}>
          <ZoomPhoto uri={resolveMediaUrl(reveal.photoUrl)} />
        </View>
      </Pressable>
      <MapBoard pins={pins} lines={lines} height={260} onGestureActive={setMapGesture} />
      <ReactionBar />
      <Kicker>The photo was here</Kicker>
      <Text style={styles.title}>{reveal.truth.placeName || 'Dropped pin'}</Text>
      <Text style={styles.when}>
        {formatWhen(reveal.truth.year, reveal.truth.month, reveal.truth.day, reveal.truth.hour, reveal.truth.minute)}
      </Text>
      <View style={styles.owner}>
        <Avatar name={reveal.truth.ownerName} color={reveal.truth.ownerColor} />
        <Text style={styles.ownerText}>Taken by {reveal.truth.ownerName}</Text>
      </View>
      {reveal.guesses.map((guess) => (
        <View key={guess.playerId} style={[styles.card, guess.playerId === state.you.id && styles.mine]}>
          <View style={styles.cardHead}>
            <Avatar name={guess.name} color={guess.color} />
            <Text style={styles.cardName}>{guess.name}</Text>
            <Text style={styles.cardScore}>{formatPoints(guess.total)}</Text>
          </View>
          {guess.submitted ? (
            <Breakdown guess={guess} ownerOn={state.settings.guessOwner} truthOwner={reveal.truth.ownerName} />
          ) : (
            <Text style={styles.hint}>No guess</Text>
          )}
        </View>
      ))}
      <Text style={styles.section}>Table</Text>
      {reveal.leaderboard.map((row) => (
        <View key={row.id} style={styles.board}>
          <Text style={styles.rank}>{row.rank}</Text>
          <Avatar name={row.name} color={row.color} size={32} />
          <Text style={styles.boardName}>{row.name}</Text>
          <Text style={styles.boardScore}>{formatPoints(row.score)}</Text>
        </View>
      ))}
      {canAdvance ? (
        <Button
          testID="next-round"
          label={reveal.lastRound ? 'See results' : 'Next round'}
          disabled={advancing}
          onPress={() => {
            if (advancing) return;
            setAdvancing(true);
            session.send({ type: 'next' });
            setTimeout(() => setAdvancing(false), 900);
          }}
        />
      ) : (
        <Text style={styles.waiting}>Waiting for the next round.</Text>
      )}
    </ScrollView>
  );
}

function ownerGuessLine(guess: GuessView, truthOwner: string): string {
  if (!guess.ownerGuessName) return 'No name guessed';
  if (guess.ownerPoints > 0) return `Guessed ${guess.ownerGuessName} · correct, +1,000`;
  return `Guessed ${guess.ownerGuessName} · it was ${truthOwner}`;
}

function Breakdown({ guess, ownerOn, truthOwner }: { guess: GuessView; ownerOn: boolean; truthOwner: string }) {
  return (
    <View style={styles.breakGrid}>
      <View style={styles.break}>
        <Text style={styles.breakLabel}>Place</Text>
        <Text style={styles.breakValue}>{formatPoints(guess.locationPoints)}</Text>
        <Meter value={guess.locationPoints} max={5000} />
        <Text style={styles.hint}>{guess.distanceKm == null ? 'No pin' : formatDistance(guess.distanceKm)}</Text>
      </View>
      <View style={styles.break}>
        <Text style={styles.breakLabel}>When</Text>
        <Text style={styles.breakValue}>{formatPoints(guess.timePoints)}</Text>
        <Meter value={guess.timePoints} max={5000} />
        <Text style={styles.hint}>
          {guess.year == null
            ? 'No time'
            : formatTimeGap(guess.yearDiff ?? 0, guess.dayDiff ?? 0, guess.minuteDiff ?? 0)}
        </Text>
      </View>
      {ownerOn && (
        <View style={styles.break}>
          <Text style={styles.breakLabel}>Who</Text>
          <Text style={styles.breakValue}>{formatPoints(guess.ownerPoints)}</Text>
          <Meter value={guess.ownerPoints} max={1000} />
          <Text style={styles.hint}>{ownerGuessLine(guess, truthOwner)}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  content: { paddingHorizontal: 18, gap: 12 },
  mast: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 48 },
  brand: { fontFamily: fonts.serifItalic, fontSize: 26, color: colors.ink },
  meta: { fontFamily: fonts.semibold, color: colors.muted, letterSpacing: 0.6 },
  photo: { height: 220, borderRadius: 18, overflow: 'hidden', backgroundColor: colors.stage },
  title: { fontFamily: fonts.serif, fontSize: 36, lineHeight: 38, color: colors.ink },
  when: { fontFamily: fonts.medium, fontSize: 16, color: colors.inkSoft },
  owner: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  ownerText: { fontFamily: fonts.semibold, color: colors.ink, fontSize: 16 },
  card: { backgroundColor: colors.card, borderRadius: 18, padding: 14, gap: 8, borderWidth: 1, borderColor: colors.line },
  mine: { borderColor: colors.accent },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardName: { flex: 1, fontFamily: fonts.semibold, fontSize: 18, color: colors.ink },
  cardScore: { fontFamily: fonts.serif, fontSize: 24, color: colors.ink },
  breakGrid: { gap: 10 },
  break: { gap: 2 },
  breakLabel: { fontFamily: fonts.semibold, color: colors.muted, fontSize: 12, letterSpacing: 1, textTransform: 'uppercase' },
  breakValue: { fontFamily: fonts.semibold, color: colors.ink, fontSize: 16 },
  hint: { fontFamily: fonts.sans, color: colors.muted, fontSize: 13 },
  section: {
    marginTop: 8,
    fontFamily: fonts.semibold,
    color: colors.muted,
    fontSize: 12,
    letterSpacing: 1.3,
    textTransform: 'uppercase',
  },
  board: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  rank: { width: 22, fontFamily: fonts.serif, fontSize: 18, color: colors.muted },
  boardName: { flex: 1, fontFamily: fonts.semibold, fontSize: 16, color: colors.ink },
  boardScore: { fontFamily: fonts.semibold, fontSize: 16, color: colors.ink },
  waiting: { fontFamily: fonts.medium, color: colors.muted, textAlign: 'center', minHeight: 48 },
  zoom: { flex: 1, backgroundColor: colors.stage },
  zoomClose: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16 },
  zoomCloseText: { fontFamily: fonts.semibold, color: colors.cream, fontSize: 16 },
});
