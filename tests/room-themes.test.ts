import { describe, expect, it } from 'vitest';
import { createDefaultSettings } from '../src/shared/constants';
import { ROOM_THEMES, ROOM_THEME_LIST, buildRoomDioramaSvg } from '../src/shared/room-themes';

describe('Focus Room diorama themes', () => {
  it('defines 6 curated themes and defaults to study with starter props', () => {
    expect(ROOM_THEME_LIST).toHaveLength(6);
    const defaults = createDefaultSettings();
    expect(defaults.roomTheme).toBe('study');
    expect(defaults.roomProps).toEqual(['window', 'plant', 'lamp', 'rug']);
    for (const id of ROOM_THEME_LIST) {
      expect(ROOM_THEMES[id].name.length).toBeGreaterThan(2);
    }
  });

  it('renders SVG diorama selectively based on enabled props', () => {
    const full = buildRoomDioramaSvg('moonlit', ['window', 'plant', 'lamp', 'books', 'rug', 'garland']);
    expect(full).toContain('rm-window');
    expect(full).toContain('rm-plant');
    expect(full).toContain('rm-lamp');
    expect(full).toContain('rm-books');
    expect(full).toContain('rm-rug');
    expect(full).toContain('rm-garland');

    const minimal = buildRoomDioramaSvg('rainy', ['window']);
    expect(minimal).toContain('rm-window');
    expect(minimal).not.toContain('rm-plant');
    expect(minimal).not.toContain('rm-garland');
  });
});
