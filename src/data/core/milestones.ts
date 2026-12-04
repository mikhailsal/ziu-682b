// The order of milestones and their tags (plan, section 16.1, ENG 24). Milestones are compared by
// their place in this table, never by number: milestone К stands between 0 and 1.
import table from '../milestones.json';

export type MilestoneId = '0' | 'К' | '1' | '2' | '3' | '4' | '5' | '6';

export interface Milestone {
  readonly id: MilestoneId;
  readonly tag: string;
  readonly title: string;
}

export const milestones = table.order as readonly Milestone[];

/** The last closed milestone; it changes in the change that closes a milestone. */
export const closedMilestone = table.closed as MilestoneId;

/** The place of a milestone in the order; an unknown one throws. */
export function milestoneIndex(id: MilestoneId): number {
  const index = milestones.findIndex((milestone) => milestone.id === id);
  if (index === -1) throw new Error(`unknown milestone ${id}`);
  return index;
}

/** Whether milestone `a` comes no later than milestone `b`. */
export function milestoneNotAfter(a: MilestoneId, b: MilestoneId): boolean {
  return milestoneIndex(a) <= milestoneIndex(b);
}
