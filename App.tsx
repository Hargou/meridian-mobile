import {
  Fraunces_600SemiBold,
  Fraunces_600SemiBold_Italic,
} from '@expo-google-fonts/fraunces';
import { Outfit_400Regular, Outfit_500Medium, Outfit_600SemiBold } from '@expo-google-fonts/outfit';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { FinalScreen } from './src/screens/FinalScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { LobbyScreen } from './src/screens/LobbyScreen';
import { PlayScreen } from './src/screens/PlayScreen';
import { RevealScreen } from './src/screens/RevealScreen';
import { SessionProvider, useSession } from './src/session/SessionProvider';
import { colors, fonts } from './src/theme';

export default function App() {
  const [loaded, error] = useFonts({
    Fraunces_600SemiBold,
    Fraunces_600SemiBold_Italic,
    Outfit_400Regular,
    Outfit_500Medium,
    Outfit_600SemiBold,
  });

  if (!loaded && !error) {
    return <View style={styles.boot} />;
  }

  return (
    <SafeAreaProvider>
      <SessionProvider>
        <Root />
      </SessionProvider>
    </SafeAreaProvider>
  );
}

function Root() {
  const session = useSession();
  const insets = useSafeAreaInsets();
  const phase = session.state?.phase;
  const dark = phase === 'round';
  const syncing = Boolean(session.state) && (session.status === 'reconnecting' || session.status === 'connecting');

  return (
    <View style={[styles.fill, dark && styles.dark]}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      {syncing && (
        <View
          accessibilityLiveRegion="polite"
          accessibilityLabel="Reconnecting"
          style={[styles.banner, { top: insets.top + 6 }]}
        >
          <ActivityIndicator color={colors.card} />
          <Text style={styles.bannerText}>Reconnecting…</Text>
        </View>
      )}
      {!session.state ? <HomeScreen /> : null}
      {phase === 'lobby' && <LobbyScreen />}
      {phase === 'round' && <PlayScreen />}
      {phase === 'reveal' && <RevealScreen />}
      {phase === 'final' && <FinalScreen />}
      <View
        pointerEvents="box-none"
        style={[styles.toasts, { bottom: insets.bottom + (phase === 'round' || phase === 'lobby' ? 78 : 12) }]}
      >
        {session.toasts.map((toast) => (
          <Pressable
            key={toast.id}
            accessibilityRole="button"
            accessibilityLabel={`Dismiss ${toast.text}`}
            onPress={() => session.dismissToast(toast.id)}
            style={styles.toast}
          >
            <Text style={styles.toastText}>{toast.text}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  boot: { flex: 1, backgroundColor: colors.paper },
  fill: { flex: 1, backgroundColor: colors.paper },
  dark: { backgroundColor: colors.stage },
  banner: {
    position: 'absolute',
    top: 8,
    alignSelf: 'center',
    zIndex: 20,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    backgroundColor: colors.ink,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  bannerText: { color: colors.cream, fontFamily: fonts.medium, fontSize: 14 },
  toasts: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 24,
    gap: 8,
    zIndex: 30,
  },
  toast: {
    backgroundColor: colors.ink,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 44,
    justifyContent: 'center',
  },
  toastText: { color: colors.cream, fontFamily: fonts.medium, fontSize: 15 },
});
