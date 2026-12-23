import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, fonts, hit, radius } from '../theme';

export function Kicker({ children, light = false }: { children: string; light?: boolean }) {
  return <Text style={[styles.kicker, light && styles.kickerLight]}>{children}</Text>;
}

export function Display({ children }: { children: string }) {
  return <Text style={styles.display}>{children}</Text>;
}

export function Title({ children, light = false }: { children: string; light?: boolean }) {
  return <Text style={[styles.title, light && styles.light]}>{children}</Text>;
}

export function Lede({ children, light = false }: { children: string; light?: boolean }) {
  return <Text style={[styles.lede, light && styles.ledeLight]}>{children}</Text>;
}

export function Button({
  label,
  onPress,
  kind = 'primary',
  disabled = false,
  testID,
  style,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'line' | 'quiet' | 'light';
  disabled?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.btn,
        kind === 'primary' && styles.btnPrimary,
        kind === 'line' && styles.btnLine,
        kind === 'quiet' && styles.btnQuiet,
        kind === 'light' && styles.btnLight,
        disabled && styles.btnDisabled,
        pressed && !disabled && styles.pressed,
        style,
      ]}
    >
      <Text
        style={[
          styles.btnLabel,
          kind === 'primary' && styles.btnLabelPrimary,
          kind === 'line' && styles.btnLabelLine,
          kind === 'quiet' && styles.btnLabelQuiet,
          kind === 'light' && styles.btnLabelLight,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  testID,
  autoCapitalize = 'words',
  autoCorrect = false,
  maxLength,
  keyboardType = 'default',
  onBlur,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  testID?: string;
  autoCapitalize?: 'none' | 'words' | 'characters';
  autoCorrect?: boolean;
  maxLength?: number;
  keyboardType?: 'default' | 'number-pad';
  onBlur?: () => void;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        testID={testID}
        accessibilityLabel={label}
        autoCapitalize={autoCapitalize}
        autoCorrect={autoCorrect}
        maxLength={maxLength}
        keyboardType={keyboardType}
        onBlur={onBlur}
        returnKeyType="done"
        style={styles.input}
      />
    </View>
  );
}

export function Segment<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.segmentBlock}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View accessibilityRole="tablist" style={styles.segment}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={String(option.value)}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => onChange(option.value)}
              style={[styles.segmentItem, selected && styles.segmentOn]}
            >
              <Text style={[styles.segmentText, selected && styles.segmentTextOn]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function ToggleRow({
  title,
  detail,
  value,
  onChange,
}: {
  title: string;
  detail: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={title}
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      style={styles.toggle}
    >
      <View style={styles.toggleCopy}>
        <Text style={styles.toggleTitle}>{title}</Text>
        <Text style={styles.toggleDetail}>{detail}</Text>
      </View>
      <View style={[styles.switchTrack, value && styles.switchTrackOn]}>
        <View style={[styles.switchThumb, value && styles.switchThumbOn]} />
      </View>
    </Pressable>
  );
}

export function Avatar({ name, color, size = 36 }: { name: string; color: string; size?: number }) {
  return (
    <View style={[styles.avatar, { backgroundColor: color, width: size, height: size, borderRadius: size / 2 }]}>
      <Text style={[styles.avatarText, { fontSize: size * 0.4 }]}>{name.trim().slice(0, 1).toUpperCase() || '?'}</Text>
    </View>
  );
}

export function Mast({ right, light = false }: { right?: ReactNode; light?: boolean }) {
  return (
    <View style={styles.mast}>
      <Text style={[styles.brand, light && styles.light]}>Meridian</Text>
      <View>{right}</View>
    </View>
  );
}

export function Meter({ value, max }: { value: number; max: number }) {
  const width = `${Math.max(0, Math.min(100, (value / Math.max(max, 1)) * 100))}%`;
  return (
    <View style={styles.meter}>
      <View style={[styles.meterFill, { width }]} />
    </View>
  );
}

export function ErrorText({ children }: { children: string }) {
  return <Text style={styles.error}>{children}</Text>;
}

const styles = StyleSheet.create({
  kicker: {
    color: colors.accent,
    fontFamily: fonts.semibold,
    fontSize: 12,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  kickerLight: { color: '#e7b2ac' },
  display: {
    fontFamily: fonts.serif,
    color: colors.ink,
    fontSize: 46,
    lineHeight: 48,
    letterSpacing: -1.2,
    marginBottom: 18,
  },
  title: {
    fontFamily: fonts.serif,
    color: colors.ink,
    fontSize: 34,
    lineHeight: 36,
    letterSpacing: -0.8,
  },
  light: { color: colors.cream },
  lede: {
    fontFamily: fonts.sans,
    color: colors.inkSoft,
    fontSize: 16,
    lineHeight: 22,
  },
  ledeLight: { color: 'rgba(239,234,224,0.78)' },
  btn: {
    minHeight: hit,
    borderRadius: radius,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  btnPrimary: { backgroundColor: colors.accent },
  btnLine: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: colors.ink },
  btnLight: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: 'rgba(239,234,224,0.4)' },
  btnQuiet: { backgroundColor: 'transparent' },
  btnDisabled: { opacity: 0.45 },
  pressed: { opacity: 0.82, transform: [{ scale: 0.99 }] },
  btnLabel: { fontFamily: fonts.semibold, fontSize: 16 },
  btnLabelPrimary: { color: colors.card },
  btnLabelLine: { color: colors.ink },
  btnLabelLight: { color: colors.cream },
  btnLabelQuiet: { color: colors.muted },
  field: { gap: 6 },
  fieldLabel: {
    fontFamily: fonts.semibold,
    color: colors.muted,
    fontSize: 12,
    letterSpacing: 1.1,
    textTransform: 'uppercase',
  },
  input: {
    minHeight: hit,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.card,
    paddingHorizontal: 14,
    fontFamily: fonts.medium,
    fontSize: 18,
    color: colors.ink,
  },
  segmentBlock: { gap: 8 },
  segment: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  segmentItem: {
    minHeight: 44,
    minWidth: 52,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  segmentText: { fontFamily: fonts.semibold, color: colors.ink, fontSize: 15 },
  segmentTextOn: { color: colors.cream },
  toggle: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
  },
  toggleCopy: { flex: 1, gap: 2 },
  toggleTitle: { fontFamily: fonts.semibold, color: colors.ink, fontSize: 16 },
  toggleDetail: { fontFamily: fonts.sans, color: colors.muted, fontSize: 14, lineHeight: 19 },
  switchTrack: {
    width: 52,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.paper2,
    justifyContent: 'center',
    padding: 3,
  },
  switchTrackOn: { backgroundColor: colors.accent },
  switchThumb: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.card,
  },
  switchThumbOn: { alignSelf: 'flex-end' },
  avatar: { alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.card, fontFamily: fonts.semibold },
  mast: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: {
    fontFamily: fonts.serifItalic,
    fontSize: 28,
    color: colors.ink,
    letterSpacing: -0.6,
  },
  meter: {
    height: 6,
    borderRadius: 99,
    backgroundColor: colors.paper2,
    overflow: 'hidden',
    marginTop: 6,
  },
  meterFill: { height: '100%', backgroundColor: colors.accent, borderRadius: 99 },
  error: { fontFamily: fonts.medium, color: colors.accent, fontSize: 15 },
});
