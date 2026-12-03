/**
 * Ask Kit's opening question, by the hour the page opened. A property
 * manager's day runs from morning rounds to locking up, and Kit asks where
 * in it you are. Each one fits one line on a 320px phone, so keep them short.
 */
export function kitChatHeading(hour: number): string {
  if (hour >= 5 && hour < 12) return 'Where to first today?';
  if (hour >= 12 && hour < 18) return "What's next on your rounds?";
  return "What's left before lock-up?";
}
