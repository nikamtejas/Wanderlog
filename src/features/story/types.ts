import type { Step } from '../steps/types';

/** A step as others may see it. Location is null when the traveller hides it. */
export type StoryStep = Omit<Step, 'lat' | 'lng'> & { lat: number | null; lng: number | null };

export const hasLocation = (step: StoryStep): step is StoryStep & { lat: number; lng: number } =>
  step.lat !== null && step.lng !== null;

/** Steps the map can show (hidden places have no location), typed as full Steps. */
export const mappableSteps = (steps: readonly StoryStep[]) => steps.filter(hasLocation);
