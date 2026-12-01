import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

const css = readFileSync(new URL('../src/ui/tokens.css', import.meta.url), 'utf8');
const colors = new Map(
  Array.from(
    css.matchAll(/--(color-[\w-]+):\s*(#[\da-f]{3}(?:[\da-f]{3})?);/gu),
    ([, name, hex]) => [name, hex],
  ),
);
const panel = 'color-panel';

function luminance(name: string): number {
  const hex = colors.get(name);
  if (hex === undefined) throw new Error(`Missing color token: ${name}`);

  const digits = hex.slice(1);
  const rgb =
    digits.length === 3 ? Array.from(digits, (digit) => digit.repeat(2)).join('') : digits;
  const channels = [0, 2, 4].map((at) => parseInt(rgb.slice(at, at + 2), 16) / 255);
  const [red = 0, green = 0, blue = 0] = channels.map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  );

  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(first: string, second: string): number {
  const [a, b] = [luminance(first), luminance(second)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

describe('design-token contrast', () => {
  test.each([
    'color-text',
    'color-text-secondary',
    'color-text-tertiary',
    'color-high-voltage',
    'color-low-voltage',
    'color-pneumatic',
    'color-hydraulic',
    'color-mechanical',
    'color-error',
    'color-link',
    'color-link-visited',
  ])('%s is readable on the panel at 4.5:1', (foreground) => {
    expect(contrast(foreground, panel)).toBeGreaterThanOrEqual(4.5);
  });

  test.each([
    ['color-control-border', panel],
    ['color-focus', 'color-app'],
    ['color-focus', panel],
    ['color-focus', 'color-raised'],
    ['color-focus', 'color-scene-horizon'],
    ['color-focus', 'color-scene-top'],
  ])('%s is visible on %s at 3:1', (foreground, background) => {
    expect(contrast(foreground, background)).toBeGreaterThanOrEqual(3);
  });
});
