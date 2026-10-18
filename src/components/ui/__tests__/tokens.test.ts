import { cssColorVariables, hexToRgbChannels, palette } from '../theme/tokens';

describe('hexToRgbChannels', () => {
  it('converts hex to space-separated RGB channels', () => {
    expect(hexToRgbChannels('#FAF7F2')).toBe('250 247 242');
    expect(hexToRgbChannels('b5502f')).toBe('181 80 47');
    expect(hexToRgbChannels('#000000')).toBe('0 0 0');
  });

  it('rejects anything but 6-digit hex', () => {
    expect(() => hexToRgbChannels('#FFF')).toThrow();
    expect(() => hexToRgbChannels('rgba(0,0,0,1)')).toThrow();
  });
});

describe('palette', () => {
  it('defines the same tokens for light and dark', () => {
    expect(Object.keys(palette.dark).sort()).toEqual(Object.keys(palette.light).sort());
  });
});

describe('cssColorVariables', () => {
  it('names variables in kebab-case for tailwind.config.js', () => {
    const vars = cssColorVariables('light');
    expect(vars['--color-canvas']).toBe('250 247 242');
    expect(vars['--color-surface-muted']).toBe(hexToRgbChannels(palette.light.surfaceMuted));
    expect(vars['--color-on-accent']).toBe('255 255 255');
  });

  it('switches values with the color scheme', () => {
    expect(cssColorVariables('dark')['--color-canvas']).toBe('23 20 18');
  });
});
