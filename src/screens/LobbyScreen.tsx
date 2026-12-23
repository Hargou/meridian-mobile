import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RoomQr } from '../components/RoomQr';
import { PhotoRoulette } from '../components/PhotoRoulette';
import { useLayoutScale } from '../hooks/useLayoutScale';
import { ScoringSheet } from '../components/ScoringSheet';
import { TimerField } from '../components/TimerField';
import { Avatar, Button, Kicker, Lede, Mast, Segment, ToggleRow } from '../components/ui';
import { inviteMessage, resolveMediaUrl, roomLink } from '../config';
import { confirmFeedback } from '../lib/feedback';
import { slotCount, timerLabel } from '../lib/settings';
import { useSession } from '../session/SessionProvider';
import type { RoundSetting, Settings } from '../types';
import { colors, fonts, hit } from '../theme';

const ROUNDS: { value: RoundSetting; label: string }[] = [
  { value: 5, label: '5' },
  { value: 8, label: '8' },
  { value: 10, label: '10' },
  { value: 'all', label: 'All' },
];

export function LobbyScreen() {
  const session = useSession();
  const insets = useSafeAreaInsets();
  const layout = useLayoutScale();
  const state = session.state;
  const [roulette, setRoulette] = useState(false);
  const [scoring, setScoring] = useState(false);
  const [starting, setStarting] = useState(false);
  if (!state) return null;

  const humans = state.players.filter((player) => !player.isBot);
  const archive = state.players.find((player) => player.isBot);
  const link = roomLink(state.code);
  const slots = slotCount(state.settings.rounds, state.yourPhotos.length);

  function patch(partial: Partial<Settings>) {
    session.send({ type: 'settings', settings: { ...state!.settings, ...partial } });
  }

  async function share() {
    try {
      await Share.share({
        message: inviteMessage(state!.code),
        url: link,
        title: 'Join my Meridian room',
      });
    } catch {
      session.toast('Couldn’t share the room.');
    }
  }

  if (roulette) return <PhotoRoulette onClose={() => setRoulette(false)} />;

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Mast
          right={
            <Pressable accessibilityRole="button" accessibilityLabel="Leave room" onPress={() => confirmLeave(session.leave)} style={styles.leave}>
              <Text style={styles.leaveText}>Leave</Text>
            </Pressable>
          }
        />
        <Kicker>Room</Kicker>
        <Text
          style={[styles.code, { fontSize: layout.roomCode, lineHeight: layout.roomCode + 6, letterSpacing: layout.roomCodeSpacing }]}
          testID="room-code"
          accessibilityLabel={`Room code ${state.code}`}
        >
          {state.code}
        </Text>
        <RoomQr url={link} code={state.code} size={layout.qrSize} />
        <View style={styles.shareRow}>
          <Button
            kind="line"
            label="Copy code"
            style={styles.shareBtn}
            onPress={() => {
              void Clipboard.setStringAsync(state.code)
                .then(() => session.toast('Code copied'))
                .catch(() => session.toast('Could not copy the code.'));
            }}
          />
          <Button kind="line" label="Share" style={styles.shareBtn} onPress={() => void share()} />
        </View>
        <Text selectable style={styles.link}>
          {link}
        </Text>

        <Text style={styles.section}>At the table</Text>
        <View style={styles.players}>
          {humans.map((player) => (
            <View key={player.id} style={[styles.player, !player.connected && styles.dim]}>
              <Avatar name={player.name} color={player.color} />
              <View style={styles.playerCopy}>
                <Text style={styles.playerName}>
                  {player.name}
                  {player.isYou ? ' · you' : ''}
                  {player.isHost ? ' · host' : ''}
                </Text>
                <Text style={styles.playerMeta}>
                  {player.photoCount} {player.photoCount === 1 ? 'photo' : 'photos'}
                  {player.activity ? ` · ${player.activity}` : ''}
                  {!player.connected ? ' · away' : ''}
                </Text>
              </View>
            </View>
          ))}
        </View>
        {archive && state.demo && (
          <Text style={styles.banner}>The Archive brought {archive.photoCount} photographs. Guess every one.</Text>
        )}
        {!state.demo && humans.length < 2 && (
          <Text style={styles.banner}>You’re the only one here. Share the code, or let your partner scan the QR code to join in Safari.</Text>
        )}

        <Text style={styles.section}>Settings</Text>
        {state.canControl ? (
          <View style={styles.settings}>
            <Segment label="Rounds" value={state.settings.rounds} options={ROUNDS} onChange={(rounds) => patch({ rounds })} />
            <TimerField seconds={state.settings.timerSec} onChange={(timerSec) => patch({ timerSec })} />
            <ToggleRow
              title="Guess the owner"
              detail="A correct name is +1,000. With two players, you name the other person."
              value={state.settings.guessOwner}
              onChange={(guessOwner) => patch({ guessOwner })}
            />
          </View>
        ) : (
          <Lede>
            {`${state.settings.rounds === 'all' ? 'All photos' : `${state.settings.rounds} rounds`} · ${timerLabel(state.settings.timerSec)}${state.settings.guessOwner ? ' · guess the owner' : ''}`}
          </Lede>
        )}
        <Pressable accessibilityRole="button" accessibilityLabel="How scoring works" onPress={() => setScoring(true)} style={styles.textBtn}>
          <Text style={styles.textBtnLabel}>How scoring works</Text>
        </Pressable>

        <Text style={styles.section}>Your roll</Text>
        <Lede>Other players see the photo during the round — never the date or the pin.</Lede>
        <Button
          label="Photo Roulette"
          disabled={slots < 1}
          onPress={() => setRoulette(true)}
        />
        <Text style={styles.fine}>
          {slots < 1
            ? 'This roll is full.'
            : `We’ll draw from your whole library. ${slots} ${slots === 1 ? 'spot' : 'spots'} left in this game.`}
        </Text>
        {state.yourPhotos.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.film}>
            {state.yourPhotos.map((photo) => (
              <Pressable
                key={photo.id}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${photo.placeName || 'photo'}`}
                onPress={() => {
                  Alert.alert('Remove this photo?', photo.placeName || 'It leaves your roll.', [
                    { text: 'Keep', style: 'cancel' },
                    {
                      text: 'Remove',
                      style: 'destructive',
                      onPress: () => void session.removePhoto(photo.id).catch(() => session.toast('Could not remove that photo.')),
                    },
                  ]);
                }}
                style={styles.thumb}
              >
                <Image source={{ uri: resolveMediaUrl(photo.url) }} style={styles.thumbImage} contentFit="cover" />
                <Text numberOfLines={1} style={styles.thumbCaption}>
                  {photo.placeName || String(photo.year)}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        )}
        {state.yourPhotos.length === 0 && !archive && <Text style={styles.fine}>The roll is empty. A handful of photos is enough.</Text>}
      </ScrollView>
      <View style={[styles.startBar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        {state.canControl ? (
          <Button
            testID="start-game"
            label={
              starting
                ? 'Starting…'
                : state.playablePhotos < 1
                  ? 'Add a photo to start'
                  : `Start · ${state.plannedRounds} ${state.plannedRounds === 1 ? 'round' : 'rounds'}`
            }
            disabled={starting || state.playablePhotos < 1}
            onPress={() => {
              setStarting(true);
              session.send({ type: 'start' });
              confirmFeedback();
              setTimeout(() => setStarting(false), 800);
            }}
          />
        ) : (
          <Text style={styles.waiting}>Waiting for the host to start.</Text>
        )}
      </View>
      <ScoringSheet open={scoring} onClose={() => setScoring(false)} />
    </KeyboardAvoidingView>
  );
}

function confirmLeave(leave: () => void) {
  Alert.alert('Leave this room?', 'Home will offer Rejoin room if this seat is still open.', [
    { text: 'Stay', style: 'cancel' },
    { text: 'Leave', style: 'destructive', onPress: leave },
  ]);
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  content: { paddingHorizontal: 18, paddingBottom: 24, gap: 8 },
  leave: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  leaveText: { fontFamily: fonts.semibold, color: colors.accent, fontSize: 16 },
  code: {
    fontFamily: fonts.serif,
    fontSize: 64,
    letterSpacing: 6,
    color: colors.ink,
    lineHeight: 70,
  },
  shareRow: { flexDirection: 'row', gap: 10 },
  shareBtn: { flex: 1, minHeight: hit },
  link: { fontFamily: fonts.sans, color: colors.muted, fontSize: 13 },
  section: {
    marginTop: 16,
    fontFamily: fonts.semibold,
    color: colors.muted,
    fontSize: 12,
    letterSpacing: 1.3,
    textTransform: 'uppercase',
  },
  players: { gap: 10 },
  player: { flexDirection: 'row', gap: 12, alignItems: 'center', minHeight: 52 },
  dim: { opacity: 0.5 },
  playerCopy: { flex: 1 },
  playerName: { fontFamily: fonts.semibold, color: colors.ink, fontSize: 16 },
  playerMeta: { fontFamily: fonts.sans, color: colors.muted, fontSize: 14 },
  banner: {
    fontFamily: fonts.sans,
    color: colors.inkSoft,
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 12,
    overflow: 'hidden',
  },
  settings: { gap: 12 },
  textBtn: { minHeight: 44, justifyContent: 'center' },
  textBtnLabel: { fontFamily: fonts.semibold, color: colors.accent, fontSize: 15 },
  fine: { fontFamily: fonts.sans, color: colors.muted, fontSize: 14, lineHeight: 20 },
  film: { gap: 10, paddingVertical: 8 },
  thumb: { width: 112 },
  thumbImage: { width: 112, height: 112, borderRadius: 14, backgroundColor: colors.paper2 },
  thumbCaption: { fontFamily: fonts.medium, fontSize: 12, color: colors.inkSoft, marginTop: 4 },
  startBar: {
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingHorizontal: 18,
    paddingTop: 12,
    backgroundColor: colors.paper,
  },
  waiting: { fontFamily: fonts.medium, color: colors.muted, textAlign: 'center', minHeight: 48, textAlignVertical: 'center' },
});
