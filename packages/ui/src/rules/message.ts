/** Both Send and the keyboard shortcut must leave an unfinished draft alone. */
export function messageToSend(
  text: string,
  {
    composing,
    working,
    disabled,
  }: {
    readonly composing: boolean;
    readonly working: boolean;
    readonly disabled: boolean;
  },
): string | null {
  if (composing || working || disabled) {
    return null;
  }
  return text.trim() || null;
}
