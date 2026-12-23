import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScoringSheet } from '../components/ScoringSheet';
import { useLayoutScale } from '../hooks/useLayoutScale';
import { TimerField } from '../components/TimerField';
import { Button, ErrorText, Field, Kicker, Segment, ToggleRow } from '../components/ui';
import { ApiError } from '../lib/api';
import { cleanPlayerName, isRoomCode, normalizeRoomCode } from '../config';
import { normalizeSettings } from '../lib/settings';
import { rememberName, useSession } from '../session/SessionProvider';
import type { RoundSetting, Settings } from '../types';
import { colors, fonts } from '../theme';

const ROUNDS: { value: RoundSetting; label: string }[] = [
  { value: 5, label: '5' },
  { value: 8, label: '8' },
  { value: 10, label: '10' },
  { value: 'all', label: 'All' },
];

export function HomeScreen() {
  const session = useSession();
  const insets = useSafeAreaInsets();
  const layout = useLayoutScale();
  const [name, setName] = useState(session.savedName);
  const [code, setCode] = useState(session.initialCode);
  const [joining, setJoining] = useState(Boolean(session.initialCode));
  const [rounds, setRounds] = useState<RoundSetting>(5);
  const [timerSec, setTimerSec] = useState(60);
  const [guessOwner, setGuessOwner] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState<'create' | 'join' | 'demo' | 'rejoin' | null>(null);
  const [scoring, setScoring] = useState(false);
  const busy = pending !== null || session.status === 'connecting' || session.status === 'reconnecting';
  const autoJoin = useRef('');
  const savedRoom = session.savedSession;

  useEffect(() => {
    if (!session.initialCode) return;
    setCode(session.initialCode);
    setJoining(true);
  }, [session.initialCode]);

  useEffect(() => {
    if (session.savedName) setName((current) => current || session.savedName);
  }, [session.savedName]);

  useEffect(() => {
    const code = session.initialCode;
    const cleaned = cleanPlayerName(session.savedName);
    if (!code || !cleaned || session.state || session.status !== 'home') return;
    if (session.savedSession?.code === code) return;
    if (autoJoin.current === code) return;
    autoJoin.current = code;
    void run('join', () => session.joinRoom(code, cleaned));
    // A saved name plus a shared link is enough to sit down. A new player still types a name.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.initialCode, session.savedName, session.savedSession, session.state, session.status]);

  async function run(kind: 'create' | 'join' | 'demo', action: () => Promise<void>) {
    setError('');
    const cleaned = cleanPlayerName(name || session.savedName);
    if (kind !== 'demo' && !cleaned) {
      setError('Add your name.');
      return;
    }
    if (kind === 'join' && !isRoomCode(normalizeRoomCode(code))) {
      setError('Enter a room code.');
      return;
    }
    setPending(kind);
    try {
      if (cleaned) await rememberName(cleaned);
      await action();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not open the room.');
      setPending(null);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 28 }]}
      >
        <View style={styles.mast}>
          <Text style={styles.brand}>Meridian</Text>
          <Text style={styles.issue}>№ 01</Text>
        </View>
        <Kicker>A camera-roll party game</Kicker>
        <Text style={[styles.display, { fontSize: layout.homeTitle, lineHeight: layout.homeLine }]}>
          When was this taken, <Text style={styles.em}>and where?</Text>
        </Text>
        {layout.short ? (
          <Text style={styles.fine}>Add photos from the roll, then guess when and where each one was taken.</Text>
        ) : (
          <View style={styles.steps}>
            <Step n="01" text="Add photos from the roll. The date and place stay on your phone until you accept one." />
            <Step n="02" text="Everyone else drops a pin, a year, and a time of day." />
            <Step n="03" text="Closest place and closest time take the round." />
          </View>
        )}
        {savedRoom && session.rejoinReady ? (
          <View style={styles.rejoin}>
            <Text style={styles.rejoinKicker}>Still at the table</Text>
            <Text style={styles.rejoinTitle}>Rejoin room {savedRoom.code}</Text>
            <Text style={styles.fine}>Your seat is saved. The room is checked before you sit back down.</Text>
            <Button
              label={pending === 'rejoin' || session.status === 'connecting' ? 'Rejoining…' : `Rejoin room ${savedRoom.code}`}
              disabled={busy}
              onPress={() => {
                if (pending) return;
                setPending('rejoin');
                setError('');
                void session
                  .rejoin()
                  .catch(() => setError('Could not rejoin that room.'))
                  .finally(() => setPending(null));
              }}
            />
            <Button kind="quiet" label="Forget this room" onPress={() => session.forgetRoom()} />
          </View>
        ) : null}
        <Field
          label="Your name"
          value={name}
          onChangeText={setName}
          placeholder="Ava"
          testID="home-name"
          maxLength={18}
        />
        {joining ? (
          <Field
            label="Room code"
            value={code}
            onChangeText={(value) => setCode(normalizeRoomCode(value))}
            placeholder="K7MQH or a room link"
            testID="room-code-input"
            autoCapitalize="characters"
            maxLength={180}
          />
        ) : (
          <View style={styles.settings}>
            <Segment label="Rounds" value={rounds} options={ROUNDS} onChange={setRounds} />
            <TimerField seconds={timerSec} onChange={setTimerSec} />
            <ToggleRow
              title="Guess the owner"
              detail="A correct name is +1,000. With two players, you name the other person."
              value={guessOwner}
              onChange={setGuessOwner}
            />
          </View>
        )}
        {error ? <ErrorText>{error}</ErrorText> : null}
        {joining ? (
          <Button
            label={pending === 'join' ? 'Joining…' : 'Join room'}
            testID="join-room"
            disabled={busy}
            onPress={() => void run('join', () => session.joinRoom(normalizeRoomCode(code), name))}
          />
        ) : (
          <Button
            label={pending === 'create' ? 'Creating…' : 'Create a room'}
            testID="create-room"
            disabled={busy}
            onPress={() => {
              const settings: Settings = normalizeSettings({ rounds, timerSec, guessOwner });
              void run('create', () => session.createRoom(name, settings));
            }}
          />
        )}
        <Button
          kind="line"
          label={joining ? 'Create a room instead' : 'Join with a code'}
          onPress={() => {
            setJoining((open) => !open);
            setError('');
          }}
        />
        <Button
          kind="quiet"
          label={pending === 'demo' ? 'Loading the demo…' : 'Play demo'}
          testID="quick-demo"
          disabled={busy}
          onPress={() => void run('demo', () => session.startDemo(name))}
        />
        <Text style={styles.fine}>
          Photos are resized on your phone. Place data is stripped before anyone else sees the picture.{' '}
          <Text accessibilityRole="button" style={styles.link} onPress={() => setScoring(true)}>
            How scoring works
          </Text>
        </Text>
        {session.status === 'connecting' && <Text style={styles.fine}>Opening the room…</Text>}
      </ScrollView>
      <ScoringSheet open={scoring} onClose={() => setScoring(false)} />
    </KeyboardAvoidingView>
  );
}

function Step({ n, text }: { n: string; text: string }) {
  return (
    <View style={styles.step}>
      <Text style={styles.stepN}>{n}</Text>
      <Text style={styles.stepText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.paper },
  content: { paddingHorizontal: 22, gap: 14 },
  mast: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 52 },
  brand: { fontFamily: fonts.serifItalic, fontSize: 28, color: colors.ink },
  issue: { fontFamily: fonts.semibold, color: colors.muted, letterSpacing: 1.4, fontSize: 12 },
  display: {
    fontFamily: fonts.serif,
    fontSize: 48,
    lineHeight: 50,
    letterSpacing: -1.4,
    color: colors.ink,
  },
  em: { fontFamily: fonts.serifItalic, color: colors.ink },
  steps: { gap: 10, marginBottom: 6 },
  step: { flexDirection: 'row', gap: 10 },
  stepN: { fontFamily: fonts.semibold, color: colors.accent, width: 28, fontSize: 14 },
  stepText: { flex: 1, fontFamily: fonts.sans, color: colors.inkSoft, fontSize: 16, lineHeight: 22 },
  rejoin: {
    backgroundColor: colors.card,
    borderRadius: 18,
    padding: 14,
    gap: 8,
    borderWidth: 1,
    borderColor: colors.line,
  },
  rejoinKicker: {
    fontFamily: fonts.semibold,
    color: colors.accent,
    fontSize: 12,
    letterSpacing: 1.1,
    textTransform: 'uppercase',
  },
  rejoinTitle: { fontFamily: fonts.serif, fontSize: 28, color: colors.ink },
  settings: { gap: 14 },
  fine: { fontFamily: fonts.sans, color: colors.muted, fontSize: 14, lineHeight: 20 },
  link: { fontFamily: fonts.semibold, color: colors.accent },
});
