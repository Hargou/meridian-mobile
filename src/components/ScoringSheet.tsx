import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { modalAnimation } from '../lib/motion';
import { colors, fonts } from '../theme';
import { Button, Kicker } from './ui';

export function ScoringSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  return (
    <Modal visible={open} animationType={modalAnimation(reducedMotion)} transparent onRequestClose={onClose}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close scoring" style={styles.back} onPress={onClose}>
        <Pressable style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 18) }]} onPress={() => undefined}>
          <Kicker>Scoring</Kicker>
          <Text style={styles.title}>Five thousand for place. Five thousand for time.</Text>
          <Text style={styles.body}>
            <Text style={styles.strong}>Place. </Text>
            A pin on the spot is 5,000. Points fall off smoothly with distance, so the right region still counts and the wrong continent does not.
          </Text>
          <Text style={styles.body}>
            <Text style={styles.strong}>When. </Text>
            The year is worth up to 2,500, the date up to 1,500, and the time of day up to 1,000. A near miss keeps most of its points.
          </Text>
          <Text style={styles.body}>
            <Text style={styles.strong}>Owner. </Text>
            When the host turns it on, naming who took the photo is worth 1,000 more.
          </Text>
          <Button label="Got it" onPress={onClose} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  back: { flex: 1, backgroundColor: 'rgba(20,18,14,0.4)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.paper,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 22,
    gap: 12,
  },
  title: { fontFamily: fonts.serif, fontSize: 30, lineHeight: 32, color: colors.ink },
  body: { fontFamily: fonts.sans, fontSize: 16, lineHeight: 22, color: colors.inkSoft },
  strong: { fontFamily: fonts.semibold, color: colors.ink },
});
