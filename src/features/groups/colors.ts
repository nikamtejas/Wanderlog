import { MEMBER_COLOR_COUNT } from './roles';

/**
 * One color per member on a group trip (trip_members.color is an index 0–11). Mid-tone and
 * saturated so they read on light and dark maps and sit behind white initials.
 * The first eight match the day colors' family; the owner always gets 0, the app accent.
 */
export const memberColors = [
  '#2F6B4F', // pine
  '#C2683D', // terracotta
  '#3E6FA8', // lake blue
  '#B08A1E', // ochre
  '#8A4F8C', // plum
  '#1F8A8A', // teal
  '#A8433F', // brick
  '#6B7F2A', // olive
  '#5B5FC7', // indigo
  '#C25A86', // rose
  '#7A6A58', // driftwood
  '#2E7D9A', // fjord
] as const;

export function memberColor(index: number): string {
  const i = ((Math.trunc(index) % MEMBER_COLOR_COUNT) + MEMBER_COLOR_COUNT) % MEMBER_COLOR_COUNT;
  return memberColors[i] ?? memberColors[0];
}
