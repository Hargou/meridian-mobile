import Slider from '@react-native-community/slider';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { daysInMonth, withWhen } from '../lib/dates';
import { PERIODS, formatClock, monthName, periodForHour } from '../lib/format';
import { clampYear, guessYearBounds, photoYearBounds, singleYear } from '../lib/years';
import type { WhenParts } from '../types';
import { colors, fonts, hit } from '../theme';

const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

export function TimeControls({
  value,
  onChange,
  minYear,
  maxYear,
  mode = 'photo',
  onGestureActive,
}: {
  value: WhenParts;
  onChange: (next: WhenParts) => void;
  minYear?: number;
  maxYear?: number;
  /** Play uses the room span. Photo tagging keeps the years the server will store. */
  mode?: 'guess' | 'photo';
  onGestureActive?: (active: boolean) => void;
}) {
  const bounds =
    mode === 'guess' ? guessYearBounds(minYear, maxYear, value.year) : photoYearBounds(value.year);
  const year = clampYear(value.year, bounds.minYear, bounds.maxYear);
  const days = daysInMonth(year, value.month);
  const lockedYear = singleYear(bounds);

  function update(partial: Partial<WhenParts>) {
    const next = withWhen({ ...value, year }, partial);
    next.year = clampYear(next.year, bounds.minYear, bounds.maxYear);
    const cap = daysInMonth(next.year, next.month);
    if (next.day > cap) next.day = cap;
    if (
      next.year === value.year &&
      next.month === value.month &&
      next.day === value.day &&
      next.hour === value.hour &&
      next.minute === value.minute
    ) {
      return;
    }
    onChange(next);
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.labelRow}>
        <Text style={styles.label}>Year</Text>
        <Text style={styles.value}>{year}</Text>
      </View>
      {lockedYear ? (
        <Text style={styles.lockedYear}>Every photo in this room is from {year}.</Text>
      ) : (
        <View style={styles.yearRow}>
          <Step compact label="−" accessibilityLabel="Decrease year" disabled={year <= bounds.minYear} onPress={() => update({ year: year - 1 })} />
          <Slider
            style={styles.slider}
            minimumValue={bounds.minYear}
            maximumValue={bounds.maxYear}
            step={1}
            value={year}
            minimumTrackTintColor={colors.accent}
            maximumTrackTintColor={colors.line}
            thumbTintColor={colors.ink}
            accessibilityLabel="Year"
            onSlidingStart={() => onGestureActive?.(true)}
            onSlidingComplete={(next) => {
              onGestureActive?.(false);
              update({ year: next });
            }}
            onValueChange={(next) => update({ year: next })}
          />
          <Step compact label="+" accessibilityLabel="Increase year" disabled={year >= bounds.maxYear} onPress={() => update({ year: year + 1 })} />
        </View>
      )}
      {!lockedYear && (
        <View style={styles.stepRow}>
          <Step label="−10" accessibilityLabel="Decrease year by 10" disabled={year <= bounds.minYear} onPress={() => update({ year: year - 10 })} />
          <Step label="+10" accessibilityLabel="Increase year by 10" disabled={year >= bounds.maxYear} onPress={() => update({ year: year + 10 })} />
        </View>
      )}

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
              accessibilityLabel={monthName(month)}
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
        <Step label="−" accessibilityLabel="Previous day" onPress={() => update({ day: value.day - 1 })} />
        <Text style={styles.dayReadout}>
          {value.day} / {days}
        </Text>
        <Step label="+" accessibilityLabel="Next day" onPress={() => update({ day: value.day + 1 })} />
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
              accessibilityLabel={`${period.label}, ${period.hint}`}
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
        <Step label="− hour" accessibilityLabel="Previous hour" onPress={() => update({ hour: value.hour - 1 })} />
        <Step label="+ hour" accessibilityLabel="Next hour" onPress={() => update({ hour: value.hour + 1 })} />
      </View>
      <View style={styles.minutes}>
        {[0, 15, 30, 45].map((minute) => {
          const selected = value.minute === minute;
          return (
            <Pressable
              key={minute}
              accessibilityRole="button"
              accessibilityLabel={`${minute} minutes`}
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

function Step({
  label,
  accessibilityLabel,
  onPress,
  disabled = false,
  compact = false,
}: {
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
  disabled?: boolean;
  compact?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.step, compact && styles.stepCompact, disabled && styles.stepOff]}
    >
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
  lockedYear: { fontFamily: fonts.sans, color: colors.inkSoft, fontSize: 15, lineHeight: 21 },
  yearRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  slider: { flex: 1, height: 44 },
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
  stepCompact: { flex: 0, minWidth: 52, width: 52 },
  stepOff: { opacity: 0.35 },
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
