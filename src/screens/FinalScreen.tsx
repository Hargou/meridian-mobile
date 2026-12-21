import * as Linking from 'expo-linking';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar, Button, Kicker, Mast } from '../components/ui';
import { formatDistance, formatPoints, formatTimeGap } from '../lib/format';
import { useSession } from '../session/SessionProvider';
import { colors, fonts } from '../theme';

export function FinalScreen() {
  const session = useSession();
  const insets = useSafeAreaInsets();
  const state = session.state;
  const final = state?.final;
  if (!state || !final) return null;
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
          <Text style={styles.home} onPress={session.leave}>
            Home
          </Text>
        }
      />
      <Kicker>That’s a wrap</Kicker>
      <Text style={styles.title}>{top[0] ? `${top[0].name} takes the table.` : 'No scores this game.'}</Text>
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
      {state.canControl ? (
        <Button testID="play-again" label="Play again" onPress={() => session.send({ type: 'again' })} />
      ) : (
        <Text style={styles.waiting}>Waiting for the host to play again.</Text>
      )}
      <Button kind="line" label="Back to the start" onPress={session.leave} />
      {final.credits.length > 0 && (
        <View style={styles.credits}>
          <Text style={styles.section}>Demo photo credits</Text>
          {final.credits.map((credit) => (
            <Text key={credit.source} style={styles.credit} onPress={() => void Linking.openURL(credit.source)}>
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
  credits: { gap: 8, marginTop: 8 },
  section: { fontFamily: fonts.semibold, color: colors.muted, fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase' },
  credit: { fontFamily: fonts.semibold, color: colors.accent, fontSize: 15, lineHeight: 20 },
  creditMeta: { fontFamily: fonts.sans, color: colors.muted, fontSize: 13 },
});
