import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { daysInMonth, withWhen } from '../lib/dates';
import { PERIODS, formatClock, monthName, periodForHour } from '../lib/format';
import { YEAR_MAX, YEAR_MIN, type WhenParts } from '../types';
import { colors, fonts, hit } from '../theme';

const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

export function TimeControls({ value, onChange }: { value: WhenParts; onChange: (next: WhenParts) => void }) {
  const days = daysInMonth(value.year, value.month);

  function update(partial: Partial<WhenParts>) {
    onChange(withWhen(value, partial));
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.labelRow}>
        <Text style={styles.label}>Year</Text>
        <Text style={styles.value}>{value.year}</Text>
      </View>
      <View style={styles.stepRow}>
        <Step label="−10" onPress={() => update({ year: value.year - 10 })} />
        <Step label="−" onPress={() => update({ year: Math.max(YEAR_MIN, value.year - 1) })} />
        <Step label="+" onPress={() => update({ year: Math.min(YEAR_MAX, value.year + 1) })} />
        <Step label="+10" onPress={() => update({ year: value.year + 10 })} />
      </View>

      <View style={styles.labelRow}>
        <Text style={styles.label}>Month</Text>
        <Text style={styles.value}>{monthName(value.month)}</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.months}>
        {MONTHS.map((month) => {
          const selected = month === value.month;
          return (
            <Pressable
              key={month}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => update({ month })}
              style={[styles.chip, selected && styles.chipOn]}
            >
              <Text style={[styles.chipText, selected && styles.chipTextOn]}>{monthName(month, true)}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={styles.labelRow}>
        <Text style={styles.label}>Day</Text>
        <Text style={styles.value}>{value.day}</Text>
      </View>
      <View style={styles.stepRow}>
        <Step label="−" onPress={() => update({ day: value.day - 1 })} />
        <Text style={styles.dayReadout}>
          {value.day} / {days}
        </Text>
        <Step label="+" onPress={() => update({ day: value.day + 1 })} />
      </View>

      <View style={styles.labelRow}>
        <Text style={styles.label}>Time</Text>
        <Text style={styles.value}>{formatClock(value.hour, value.minute)}</Text>
      </View>
      <View style={styles.periods}>
        {PERIODS.map((period) => {
          const selected = periodForHour(value.hour) === period.id;
          return (
            <Pressable
              key={period.id}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => update({ hour: period.hour, minute: 0 })}
              style={[styles.period, selected && styles.chipOn]}
            >
              <Text style={[styles.chipText, selected && styles.chipTextOn]}>{period.label}</Text>
              <Text style={[styles.hint, selected && styles.chipTextOn]}>{period.hint}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.stepRow}>
        <Step label="− hour" onPress={() => update({ hour: value.hour - 1 })} />
        <Step label="+ hour" onPress={() => update({ hour: value.hour + 1 })} />
      </View>
      <View style={styles.minutes}>
        {[0, 15, 30, 45].map((minute) => {
          const selected = value.minute === minute;
          return (
            <Pressable
              key={minute}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => update({ minute })}
              style={[styles.chip, selected && styles.chipOn]}
            >
              <Text style={[styles.chipText, selected && styles.chipTextOn]}>{String(minute).padStart(2, '0')}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Step({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.step}>
      <Text style={styles.stepText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 6 },
  label: {
    fontFamily: fonts.semibold,
    color: colors.muted,
    fontSize: 12,
    letterSpacing: 1.1,
    textTransform: 'uppercase',
  },
  value: { fontFamily: fonts.serif, fontSize: 22, color: colors.ink },
  stepRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  step: {
    minHeight: hit,
    minWidth: 64,
    flex: 1,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  stepText: { fontFamily: fonts.semibold, fontSize: 16, color: colors.ink },
  dayReadout: { fontFamily: fonts.medium, fontSize: 16, color: colors.inkSoft, minWidth: 72, textAlign: 'center' },
  months: { gap: 8, paddingVertical: 2 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { fontFamily: fonts.semibold, color: colors.ink, fontSize: 15 },
  chipTextOn: { color: colors.cream },
  periods: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  period: {
    minHeight: 52,
    minWidth: 92,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.card,
  },
  hint: { fontFamily: fonts.sans, color: colors.muted, fontSize: 12 },
  minutes: { flexDirection: 'row', gap: 8 },
});
