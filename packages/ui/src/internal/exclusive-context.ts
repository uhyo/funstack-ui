"use client";
import { createContext } from "react";

/** Who holds a group: an object of its own per member. */
export type ExclusiveMember = object;

/** The group of an `ExclusiveActions`, for the triggers below it (conventions 2.5.2). */
export interface ExclusiveGroup {
  /** The members that hold the group, as rendered: one entry per hold. */
  readonly holders: readonly ExclusiveMember[];
  /** The same now, for a click: two members activated in one task are one run. Stable. */
  readonly holdersNow: () => readonly ExclusiveMember[];
  /** `member` holds the group until the returned function is called (again: no effect). Stable. */
  readonly hold: (member: ExclusiveMember) => () => void;
}

export const ExclusiveContext = createContext<ExclusiveGroup | null>(null);
