import * as Haptics from 'expo-haptics';

export function tapFeedback() {
  void Haptics.selectionAsync();
}

export function confirmFeedback() {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
}

export function successFeedback() {
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
}

export function tickFeedback() {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
}
