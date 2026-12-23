import { Image } from 'expo-image';
import * as Linking from 'expo-linking';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ReactionBar } from '../components/ReactionBar';
import { Avatar, Button, Kicker, Mast } from '../components/ui';
import { resolveMediaUrl } from '../config';
import { formatDistance, formatPoints, formatTimeGap } from '../lib/format';
import { useLayoutScale } from '../hooks/useLayoutScale';
import { awardsFor } from '../lib/recap';
import { useSession } from '../session/SessionProvider';
import { colors, fonts } from '../theme';

export function FinalScreen() {
  const session = useSession();
  const insets = useSafeAreaInsets();
  const layout = useLayoutScale();
  const state = session.state;
  const final = state?.final;
  const [again, setAgain] = useState(false);
  if (!state || !final) return null;
  const awards = awardsFor(final.standings, final, session.memories);
  const top = final.standings.slice(0, 3);
  const visual = top.length >= 3 ? [top[1], top[0], top[2]] : top.length === 2 ? [top[1], top[0]] : top;
  const rest = final.standings.slice(3);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 28 }]}
    >
      <Mast
        right={
          <Pressable accessibilityRole="button" accessibilityLabel="Back to home" onPress={session.leave}>
            <Text style={styles.home}>Home</Text>
          </Pressable>
        }
      />
      <Kicker>That’s a wrap</Kicker>
      <Text style={[styles.title, layout.short && styles.titleShort]}>{top[0] ? `${top[0].name} takes the table.` : 'No scores this game.'}</Text>
      {state.settings.guessOwner ? (
        <Text style={styles.ownerNote}>Guessing who took the photo was on. A correct name added 1,000.</Text>
      ) : null}
      {visual.length > 0 && (
        <View style={styles.podium}>
          {visual.map((row) => (
            <View key={row.id} style={[styles.pod, row.rank === 1 && styles.podFirst]}>
              <Text style={styles.podRank}>{row.rank}</Text>
              <Avatar name={row.name} color={row.color} size={row.rank === 1 ? 52 : 40} />
              <Text style={styles.podName}>{row.name}</Text>
              <Text style={styles.podScore}>{formatPoints(row.score)}</Text>
            </View>
          ))}
        </View>
      )}
      {rest.map((row) => (
        <View key={row.id} style={styles.board}>
          <Text style={styles.rank}>{row.rank}</Text>
          <Avatar name={row.name} color={row.color} size={32} />
          <Text style={styles.boardName}>{row.name}</Text>
          <Text style={styles.boardScore}>{formatPoints(row.score)}</Text>
        </View>
      ))}
      <View style={styles.highlights}>
        <View style={styles.highlight}>
          <Kicker>Closest place</Kicker>
          {final.closestPlace ? (
            <>
              <Text style={styles.highlightName}>{final.closestPlace.name}</Text>
              <Text style={styles.highlightMeta}>
                {formatDistance(final.closestPlace.distanceKm)} off · round {final.closestPlace.roundIndex}
              </Text>
            </>
          ) : (
            <Text style={styles.highlightMeta}>No pins this game.</Text>
          )}
        </View>
        <View style={styles.highlight}>
          <Kicker>Closest time</Kicker>
          {final.closestTime ? (
            <>
              <Text style={styles.highlightName}>{final.closestTime.name}</Text>
              <Text style={styles.highlightMeta}>
                {formatTimeGap(final.closestTime.yearDiff, final.closestTime.dayDiff, final.closestTime.minuteDiff)} · round{' '}
                {final.closestTime.roundIndex}
              </Text>
            </>
          ) : (
            <Text style={styles.highlightMeta}>No dates this game.</Text>
          )}
        </View>
      </View>
      {awards.length > 0 && (
        <View style={styles.awards}>
          <Text style={styles.section}>Awards</Text>
          {awards.map((award) => (
            <View key={award.title} style={styles.award}>
              <Text style={styles.awardTitle}>{award.title}</Text>
              <Text style={styles.awardName}>{award.name}</Text>
              <Text style={styles.highlightMeta}>{award.detail}</Text>
            </View>
          ))}
        </View>
      )}
      {session.memories.length > 0 && (
        <View style={styles.awards}>
          <Text style={styles.section}>This game</Text>
          {session.memories.map((memory) => (
            <View key={memory.index} style={styles.memory}>
              <Image source={{ uri: resolveMediaUrl(memory.photoUrl) }} style={styles.thumb} contentFit="cover" />
              <View style={styles.memoryCopy}>
                <Text style={styles.memoryPlace}>{memory.placeName}</Text>
                <Text style={styles.highlightMeta}>{memory.when}</Text>
                <Text style={styles.highlightMeta}>Taken by {memory.ownerName}</Text>
                <Text style={styles.highlightMeta}>
                  {memory.closestName && memory.closestKm != null
                    ? `${memory.closestName} · ${formatDistance(memory.closestKm)}`
                    : 'No pin this round'}
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}
      <ReactionBar />
      {state.canControl ? (
        <Button
          testID="play-again"
          label={again ? 'Starting…' : 'Play again'}
          disabled={again}
          onPress={() => {
            if (again) return;
            setAgain(true);
            session.send({ type: 'again' });
            setTimeout(() => setAgain(false), 900);
          }}
        />
      ) : (
        <Text style={styles.waiting}>Waiting for the host to play again.</Text>
      )}
      <Button kind="line" label="Back to the start" onPress={session.leave} />
      {final.credits.length > 0 && (
        <View style={styles.credits}>
          <Text style={styles.section}>Demo photo credits</Text>
          {final.credits.map((credit) => (
            <Text
              key={credit.source}
              accessibilityRole="link"
              style={styles.credit}
              onPress={() => void Linking.openURL(credit.source).catch(() => session.toast('Could not open that credit.'))}
            >
              {credit.title}
              {'\n'}
              <Text style={styles.creditMeta}>
                {credit.author} · {credit.license}
              </Text>
            </Text>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  content: { paddingHorizontal: 18, gap: 12 },
  home: { fontFamily: fonts.semibold, color: colors.accent, fontSize: 16, paddingVertical: 10 },
  title: { fontFamily: fonts.serif, fontSize: 38, lineHeight: 40, color: colors.ink },
  titleShort: { fontSize: 30, lineHeight: 32 },
  ownerNote: { fontFamily: fonts.sans, color: colors.inkSoft, fontSize: 15, lineHeight: 21 },
  podium: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  pod: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: 18,
    padding: 12,
    gap: 6,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.line,
    minHeight: 150,
  },
  podFirst: { minHeight: 190, borderColor: colors.accent },
  podRank: { fontFamily: fonts.serif, fontSize: 20, color: colors.muted },
  podName: { fontFamily: fonts.semibold, fontSize: 15, color: colors.ink, textAlign: 'center' },
  podScore: { fontFamily: fonts.serif, fontSize: 22, color: colors.ink },
  board: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  rank: { width: 22, fontFamily: fonts.serif, fontSize: 18, color: colors.muted },
  boardName: { flex: 1, fontFamily: fonts.semibold, fontSize: 16, color: colors.ink },
  boardScore: { fontFamily: fonts.semibold, fontSize: 16, color: colors.ink },
  highlights: { gap: 10 },
  highlight: { backgroundColor: colors.card, borderRadius: 18, padding: 14, gap: 4, borderWidth: 1, borderColor: colors.line },
  highlightName: { fontFamily: fonts.serif, fontSize: 26, color: colors.ink },
  highlightMeta: { fontFamily: fonts.sans, color: colors.inkSoft, fontSize: 15 },
  waiting: { fontFamily: fonts.medium, color: colors.muted, textAlign: 'center', minHeight: 48 },
  awards: { gap: 8 },
  award: { backgroundColor: colors.card, borderRadius: 16, padding: 12, gap: 2, borderWidth: 1, borderColor: colors.line },
  awardTitle: { fontFamily: fonts.semibold, color: colors.accent, fontSize: 12, letterSpacing: 1, textTransform: 'uppercase' },
  awardName: { fontFamily: fonts.serif, fontSize: 24, color: colors.ink },
  memory: { flexDirection: 'row', gap: 12, backgroundColor: colors.card, borderRadius: 16, padding: 10, borderWidth: 1, borderColor: colors.line },
  thumb: { width: 72, height: 72, borderRadius: 12, backgroundColor: colors.paper2 },
  memoryCopy: { flex: 1, gap: 2 },
  memoryPlace: { fontFamily: fonts.semibold, fontSize: 16, color: colors.ink },
  credits: { gap: 8, marginTop: 8 },
  section: { fontFamily: fonts.semibold, color: colors.muted, fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase' },
  credit: { fontFamily: fonts.semibold, color: colors.accent, fontSize: 15, lineHeight: 20 },
  creditMeta: { fontFamily: fonts.sans, color: colors.muted, fontSize: 13 },
});
