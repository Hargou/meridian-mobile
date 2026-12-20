import { useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { TIMER_MAX_SEC, TIMER_MIN_SEC, TIMER_PRESETS } from '../types';
import { colors, fonts, hit } from '../theme';
import { Segment } from './ui';

export function TimerField({ seconds, onChange }: { seconds: number; onChange: (seconds: number) => void }) {
  const on = seconds > 0;
  const remembered = useRef(seconds > 0 ? seconds : 60);
  if (seconds > 0) remembered.current = seconds;
  const [custom, setCustom] = useState(String(remembered.current));

  function applyCustom(text: string) {
    const digits = text.replace(/[^\d]/g, '').slice(0, 3);
    setCustom(digits);
    const n = Number(digits);
    if (Number.isInteger(n) && n >= TIMER_MIN_SEC && n <= TIMER_MAX_SEC) onChange(n);
  }

  function commitCustom() {
    const n = Number(custom);
    if (!Number.isInteger(n) || n < TIMER_MIN_SEC) {
      setCustom(String(TIMER_MIN_SEC));
      onChange(TIMER_MIN_SEC);
      return;
    }
    if (n > TIMER_MAX_SEC) {
      setCustom(String(TIMER_MAX_SEC));
      onChange(TIMER_MAX_SEC);
      return;
    }
    onChange(n);
  }

  return (
    <View style={styles.wrap}>
      <Segment
        label="Timer"
        value={on ? 'on' : 'off'}
        options={[
          { value: 'on', label: 'On' },
          { value: 'off', label: 'Off' },
        ]}
        onChange={(next) => onChange(next === 'on' ? remembered.current || 60 : 0)}
      />
      {on && (
        <>
          <Segment
            label="Length"
            value={TIMER_PRESETS.includes(seconds as (typeof TIMER_PRESETS)[number]) ? seconds : -1}
            options={TIMER_PRESETS.map((value) => ({ value, label: `${value}s` }))}
            onChange={(next) => {
              setCustom(String(next));
              onChange(next);
            }}
          />
          <View style={styles.custom}>
            <Text style={styles.label}>Custom seconds</Text>
            <TextInput
              value={custom}
              onChangeText={applyCustom}
              onBlur={commitCustom}
              keyboardType="number-pad"
              accessibilityLabel="Custom timer seconds"
              style={styles.input}
            />
          </View>
          <Text style={styles.fine}>
            {TIMER_MIN_SEC}–{TIMER_MAX_SEC} seconds. Off waits until everyone locks in.
          </Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  custom: { gap: 6 },
  label: {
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
  fine: { fontFamily: fonts.sans, color: colors.muted, fontSize: 14, lineHeight: 19 },
});
