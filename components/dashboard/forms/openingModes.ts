import { usageModes, type UsageMode } from './model';

/** The short, customer-facing labels for the ways a form can open or be placed. */
export const openingModeLabels: Record<UsageMode, string> = {
  click: 'Opens on click',
  auto: 'Pops up on its own',
  inline: 'Embedded',
};

const isOpeningMode = (value: unknown): value is UsageMode => (usageModes as readonly unknown[]).includes(value);

/**
 * Reads the backend's current mode contract while keeping old forms working.
 * The server's `modes` array is authoritative and its order is preserved.
 */
export function openingModesFromBehavior(behavior: { modes?: unknown; mode?: unknown; trigger?: unknown } | null | undefined): UsageMode[] {
  const modes = Array.isArray(behavior?.modes) ? behavior.modes.filter(isOpeningMode) : [];
  if (modes.length) return [...new Set(modes)];
  if (isOpeningMode(behavior?.mode)) return [behavior.mode];

  // Very old forms did not persist either mode field. Keep the existing
  // trigger-based inference for those records without changing runtime behavior.
  const trigger = behavior?.trigger && typeof behavior.trigger === 'object' ? behavior.trigger as Record<string, unknown> : {};
  return [trigger.clickOn && trigger.delaySeconds == null && trigger.scrollPercent == null && !trigger.exitIntent ? 'click' : 'auto'];
}

export function openingModeLabel(mode: UsageMode): string {
  return openingModeLabels[mode];
}

export function openingModeLabelList(modes: readonly UsageMode[] | undefined): string[] {
  return (modes ?? []).map(openingModeLabel);
}

export function openingModeText(modes: readonly UsageMode[] | undefined): string {
  return openingModeLabelList(modes).join(', ');
}
