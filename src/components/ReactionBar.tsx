import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { REACTION_EMOJI } from '../lib/reactions';
import { useSession } from '../session/SessionProvider';
import { colors, fonts } from '../theme';

export function ReactionBar() {
  const session = useSession();
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>React</Text>
      <View style={styles.row}>
        {REACTION_EMOJI.map((emoji) => (
          <Pressable
            key={emoji}
            accessibilityRole="button"
            accessibilityLabel={`React ${emoji}`}
            onPress={() => {
              void Haptics.selectionAsync();
              session.react(emoji);
            }}
            style={styles.pill}
          >
            <Text style={styles.emoji}>{emoji}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  label: {
    fontFamily: fonts.semibold,
    color: colors.muted,
    fontSize: 12,
    letterSpacing: 1.1,
    textTransform: 'uppercase',
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: {
    minWidth: 48,
    minHeight: 48,
    borderRadius: 999,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emoji: { fontSize: 22 },
});
