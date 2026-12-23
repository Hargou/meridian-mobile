import { useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLayoutScale } from '../hooks/useLayoutScale';
import { PlaceEditor } from '../components/PlaceEditor';
import { TimeControls } from '../components/TimeControls';
import { Avatar, Button } from '../components/ui';
import { ZoomPhoto } from '../components/ZoomPhoto';
import { resolveMediaUrl } from '../config';
import { buildDraft, draftDelayMs, whenFromDraft } from '../lib/draft';
import { remainingMs } from '../lib/clock';
import { successFeedback, tickFeedback } from '../lib/feedback';
import { shouldPulse } from '../lib/pulse';
import { formatCountdown, formatWhen } from '../lib/format';
import { useSession } from '../session/SessionProvider';
import { clampYear, guessYearBounds } from '../lib/years';
import { type ClientState, type DraftInput, type WhenParts } from '../types';
import { colors, fonts } from '../theme';

type Tab = 'place' | 'when' | 'who';

export function PlayScreen() {
  const session = useSession();
  const state = session.state;
  const round = state?.round;
  if (!state || !round) return null;
  const roundKey = `${state.code}-${round.index}-${round.photoUrl}`;
  return (
    <GuessPanel
      key={roundKey}
      state={state}
      serverOffset={session.serverOffset}
      send={session.send}
      leave={session.leave}
    />
  );
}

function GuessPanel({
  state,
  serverOffset,
  send,
  leave,
}: {
  state: ClientState;
  serverOffset: number;
  send: (message: { type: 'guess'; guess: DraftInput } | { type: 'draft'; guess: DraftInput } | { type: 'unlock' } | { type: 'reveal' }) => void;
  leave: () => void;
}) {
  const round = state.round!;
  const insets = useSafeAreaInsets();
  const layout = useLayoutScale();
  const source = round.yourGuess ?? round.yourDraft;
  const yearBounds = guessYearBounds(state.minYear, state.maxYear, whenFromDraft(source).year);
  const [tab, setTab] = useState<Tab>('place');
  const [when, setWhen] = useState<WhenParts>(() => {
    const initial = whenFromDraft(source);
    return { ...initial, year: clampYear(initial.year, yearBounds.minYear, yearBounds.maxYear) };
  });
  const [mapGesture, setMapGesture] = useState(false);
  const [lat, setLat] = useState<number | null>(source?.lat ?? null);
  const [lng, setLng] = useState<number | null>(source?.lng ?? null);
  const [placeName, setPlaceName] = useState('');
  const [ownerId, setOwnerId] = useState<string | null>(source?.ownerId ?? null);
  const [whereTouched, setWhereTouched] = useState(source?.lat != null && source?.lng != null);
  const [whenTouched, setWhenTouched] = useState(source?.year != null);
  const [pending, setPending] = useState(false);
  const [confirmReveal, setConfirmReveal] = useState(false);
  const showWho = Boolean(state.settings.guessOwner && round.ownerOptions.length > 0);
  const locked = Boolean(round.yourGuess);
  const live = useRef({ send, payload: null as DraftInput | null, armed: false, locked });

  useEffect(() => {
    setMapGesture(false);
  }, [tab]);

  const payload = buildDraft({
    whereTouched,
    whenTouched,
    lat,
    lng,
    when,
    ownerId,
    guessOwner: showWho,
  });
  live.current = { send, payload, armed: whereTouched || whenTouched, locked };

  useEffect(() => {
    if (!round.youShouldGuess || locked) return;
    if (!whereTouched && !whenTouched) return;
    const remain = remainingMs(round.endsAt, Date.now(), serverOffset) ?? Number.POSITIVE_INFINITY;
    const delay = draftDelayMs(remain);
    const id = setTimeout(() => {
      const current = live.current;
      if (!current.armed || current.locked || !current.payload) return;
      current.send({ type: 'draft', guess: current.payload });
    }, delay);
    return () => clearTimeout(id);
  }, [lat, lng, when, whereTouched, whenTouched, ownerId, locked, round.endsAt, round.youShouldGuess, serverOffset]);

  useEffect(() => {
    if (!round.endsAt || !round.youShouldGuess || locked) return;
    const remain = remainingMs(round.endsAt, Date.now(), serverOffset) ?? 0;
    const id = setTimeout(() => {
      const current = live.current;
      if (!current.armed || current.locked || !current.payload) return;
      current.send({ type: 'draft', guess: current.payload });
    }, Math.max(0, remain));
    return () => clearTimeout(id);
  }, [round.endsAt, round.youShouldGuess, locked, serverOffset]);

  const players = new Map(state.players.map((player) => [player.id, player]));
  const guessers = round.guesserIds.map((id) => players.get(id)).filter((player) => player != null);
  const canLock = whereTouched || whenTouched;
  const summary = [
    whereTouched && lat != null ? placeName || 'Pin dropped' : null,
    whenTouched ? formatWhen(when.year, when.month, when.day, when.hour, when.minute) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.top}>
        <Pressable accessibilityRole="button" accessibilityLabel="Leave round" onPress={() => confirmLeave(leave)} style={styles.leave}>
          <Text style={styles.leaveText}>Leave</Text>
        </Pressable>
        <Text style={styles.round}>
          Round {round.index}
          <Text style={styles.roundTotal}> / {round.total}</Text>
        </Text>
        <Countdown endsAt={round.endsAt} offset={serverOffset} haptic />
      </View>
      <View style={styles.pips}>
        {Array.from({ length: round.total }, (_, index) => (
          <View
            key={index}
            style={[styles.pip, index < round.index - 1 && styles.pipOn, index === round.index - 1 && styles.pipNow]}
          />
        ))}
      </View>
      <ZoomPhoto uri={resolveMediaUrl(round.photoUrl)} dark />
      {round.youShouldGuess ? (
        <View style={[styles.dock, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          {round.youAreOwner && <Text style={styles.solo}>Solo practice — this one is yours. Guess anyway.</Text>}
          {locked ? (
            <View style={styles.locked}>
              <Text style={styles.lockedKicker}>Locked in</Text>
              <Text style={styles.lockedTitle}>{summary || 'Locked in'}</Text>
              <Button kind="line" label="Undo" onPress={() => send({ type: 'unlock' })} />
            </View>
          ) : (
            <>
              <View style={styles.tabs}>
                <TabButton label="Place" selected={tab === 'place'} onPress={() => setTab('place')} />
                <TabButton label="When" selected={tab === 'when'} onPress={() => setTab('when')} />
                {showWho && <TabButton label="Who" selected={tab === 'who'} onPress={() => setTab('who')} />}
              </View>
              <ScrollView
                style={styles.dockBody}
                scrollEnabled={!mapGesture}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={styles.whenScroll}
              >
                {tab === 'place' && (
                  <PlaceEditor
                    lat={lat}
                    lng={lng}
                    placeName={placeName}
                    color={state.you.color}
                    mapHeight={layout.playMap}
                    countdown={<Countdown endsAt={round.endsAt} offset={serverOffset} />}
                    onMapGesture={setMapGesture}
                    onChange={(nextLat, nextLng, name) => {
                      setLat(nextLat);
                      setLng(nextLng);
                      setPlaceName(name);
                      setWhereTouched(true);
                    }}
                  />
                )}
                {tab === 'when' && (
                  <TimeControls
                    mode="guess"
                    minYear={state.minYear}
                    maxYear={state.maxYear}
                    value={when}
                    onGestureActive={setMapGesture}
                    onChange={(next) => {
                      setWhen(next);
                      setWhenTouched(true);
                    }}
                  />
                )}
                {tab === 'who' && showWho && (
                  <WhoGuess
                    options={round.ownerOptions.filter((option) => option.id !== state.you.id)}
                    ownerId={ownerId}
                    onPick={setOwnerId}
                  />
                )}
              </ScrollView>
              <Button
                testID="lock-guess"
                label={canLock ? 'Lock in' : 'Place a pin or set a time'}
                disabled={pending || !canLock}
                onPress={() => {
                  if (!canLock || !live.current.payload) return;
                  setPending(true);
                  send({ type: 'guess', guess: live.current.payload });
                  successFeedback();
                  setTimeout(() => setPending(false), 700);
                }}
              />
            </>
          )}
          {state.canControl && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={confirmReveal ? 'Confirm reveal now' : 'Reveal early'}
              onPress={() => {
                if (!confirmReveal) {
                  setConfirmReveal(true);
                  setTimeout(() => setConfirmReveal(false), 2800);
                  return;
                }
                send({ type: 'reveal' });
              }}
              style={styles.early}
            >
              <Text style={styles.earlyText}>{confirmReveal ? 'Reveal now — tap again' : 'Reveal early'}</Text>
            </Pressable>
          )}
        </View>
      ) : (
        <View style={[styles.dock, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          <Text style={styles.lockedKicker}>{round.youAreOwner ? 'Your photo' : 'Watching'}</Text>
          <Text style={styles.lockedTitle}>{round.youAreOwner ? 'Watching the table guess.' : 'You’ll play the next game.'}</Text>
          {guessers.map((player) => (
            <View key={player.id} style={styles.watchRow}>
              <Avatar name={player.name} color={player.color} size={32} />
              <Text style={styles.watchName}>{player.name}</Text>
              <Text style={styles.watchState}>{round.lockedIds.includes(player.id) ? 'Locked in' : 'Looking'}</Text>
            </View>
          ))}
          {state.canControl && (
            <Button
              kind="line"
              label={confirmReveal ? 'Reveal now' : 'Reveal early'}
              onPress={() => {
                if (!confirmReveal) {
                  setConfirmReveal(true);
                  return;
                }
                send({ type: 'reveal' });
              }}
            />
          )}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

function WhoGuess({
  options,
  ownerId,
  onPick,
}: {
  options: { id: string; name: string; color: string }[];
  ownerId: string | null;
  onPick: (id: string) => void;
}) {
  const partner = options.length === 1 ? options[0] : null;
  return (
    <View style={styles.who}>
      <Text style={styles.whoLead}>
        {partner ? `Did ${partner.name} take this photo?` : 'Who took this photo?'}
      </Text>
      <Text style={styles.whoHint}>A correct name is worth 1,000. You cannot pick yourself.</Text>
      {options.map((option) => {
        const selected = ownerId === option.id;
        return (
          <Pressable
            key={option.id}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onPick(option.id)}
            style={[styles.pill, selected && styles.pillOn]}
          >
            <Avatar name={option.name} color={option.color} size={28} />
            <Text style={[styles.pillText, selected && styles.pillTextOn]}>
              {partner ? `${option.name} took it` : option.name}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function TabButton({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected }} onPress={onPress} style={[styles.tab, selected && styles.tabOn]}>
      <Text style={[styles.tabText, selected && styles.tabTextOn]}>{label}</Text>
    </Pressable>
  );
}

function Countdown({ endsAt, offset, haptic = false }: { endsAt: number | null; offset: number; haptic?: boolean }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!endsAt) return;
    const id = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(id);
  }, [endsAt]);
  const lastUrgent = useRef<number | null>(null);
  const remain = remainingMs(endsAt, now, offset);
  useEffect(() => {
    if (remain == null) return;
    const clock = formatCountdown(remain);
    if (!haptic || !shouldPulse(clock.seconds, lastUrgent.current)) {
      if (clock.urgent) lastUrgent.current = clock.seconds;
      return;
    }
    lastUrgent.current = clock.seconds;
    tickFeedback();
  }, [haptic, remain]);
  if (!endsAt || remain == null) return <Text style={styles.timer}>Untimed</Text>;
  const clock = formatCountdown(remain);
  return (
    <Text style={[styles.timer, clock.urgent && styles.timerUrgent]} accessibilityLabel={`${clock.seconds} seconds remaining`}>
      {clock.label}
    </Text>
  );
}

function confirmLeave(leave: () => void) {
  Alert.alert('Leave this round?', 'Your guesses stay with the room until you rejoin.', [
    { text: 'Stay', style: 'cancel' },
    { text: 'Leave', style: 'destructive', onPress: leave },
  ]);
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.stage },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, minHeight: 44 },
  leave: { minHeight: 44, justifyContent: 'center', minWidth: 64 },
  leaveText: { fontFamily: fonts.semibold, color: colors.cream, fontSize: 16 },
  round: { fontFamily: fonts.semibold, color: colors.cream, fontSize: 15 },
  roundTotal: { color: 'rgba(239,234,224,0.55)' },
  timer: { fontFamily: fonts.serif, color: colors.cream, fontSize: 22, minWidth: 72, textAlign: 'right' },
  timerUrgent: { color: '#f0a39b' },
  pips: { flexDirection: 'row', gap: 4, paddingHorizontal: 16, paddingBottom: 8 },
  pip: { flex: 1, height: 3, borderRadius: 2, backgroundColor: colors.stageLine },
  pipOn: { backgroundColor: 'rgba(239,234,224,0.55)' },
  pipNow: { backgroundColor: colors.accent },
  dock: {
    maxHeight: '54%',
    backgroundColor: colors.paper,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 14,
    paddingTop: 12,
    gap: 8,
  },
  dockBody: { flexGrow: 0, flexShrink: 1 },
  whenScroll: { paddingBottom: 8 },
  tabs: { flexDirection: 'row', gap: 8 },
  tab: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
  },
  tabOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  tabText: { fontFamily: fonts.semibold, color: colors.ink, fontSize: 15 },
  tabTextOn: { color: colors.cream },
  solo: { fontFamily: fonts.medium, color: colors.inkSoft, fontSize: 14 },
  locked: { gap: 8 },
  lockedKicker: {
    fontFamily: fonts.semibold,
    color: colors.accent,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    fontSize: 12,
  },
  lockedTitle: { fontFamily: fonts.serif, fontSize: 26, lineHeight: 28, color: colors.ink },
  who: { gap: 8 },
  whoLead: { fontFamily: fonts.serif, fontSize: 24, lineHeight: 26, color: colors.ink },
  whoHint: { fontFamily: fonts.sans, color: colors.inkSoft, fontSize: 14, lineHeight: 20 },
  pill: {
    minHeight: 48,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.card,
  },
  pillOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  pillText: { fontFamily: fonts.semibold, color: colors.ink, fontSize: 15 },
  pillTextOn: { color: colors.cream },
  early: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  earlyText: { fontFamily: fonts.semibold, color: colors.accent, fontSize: 15 },
  watchRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  watchName: { flex: 1, fontFamily: fonts.semibold, color: colors.ink, fontSize: 16 },
  watchState: { fontFamily: fonts.medium, color: colors.muted, fontSize: 14 },
});
