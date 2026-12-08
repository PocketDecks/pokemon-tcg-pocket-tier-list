/**
 * One card preview may be open across the page at a time. The store holds the
 * id of the preview that owns the screen; opening another releases the first,
 * so pressing a new eye closes whatever was already showing.
 */

let activeId: string | null = null;
const listeners = new Set<() => void>();

const emit = (): void => {
  for (const listener of listeners) listener();
};

export const subscribeToActivePreview = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const activePreview = (): string | null => activeId;

export const claimPreview = (id: string): void => {
  if (activeId === id) return;
  activeId = id;
  emit();
};

export const releasePreview = (id: string): void => {
  if (activeId !== id) return;
  activeId = null;
  emit();
};
