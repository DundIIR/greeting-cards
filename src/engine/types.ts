export type DataValue = string | number | boolean;
export interface SceneDef {
  id: string;
  title: string;
  kicker?: string;
  body?: readonly string[];
  art?: string;
  tone?: "winter" | "hearth" | "paper" | "midnight";
  buttonLabel?: string;
  /** Confirming this scene opens the physical gift. */ unlockGift?: string;
  /** A stable interaction flag to permit leaving this scene for the first time. */ requires?: string;
}
export interface CardConfig {
  id: string;
  slug: string;
  title: string;
  theme: string;
  scenes: readonly SceneDef[];
  /** Stable migrations for removed scenes in older saved stories. */
  sceneAliases?: Readonly<Record<string, string>>;
}
export interface Progress {
  sceneId: string;
  furthestId: string;
  gifts: string[];
  flags: string[];
  data: Record<string, DataValue>;
  completed: boolean;
  /** Permanent reward access is independent of the current playthrough. */
  bookmarksUnlocked: boolean;
  /** Browsing rewards must never unlock story gates or overwrite the active run. */
  archiveScene?: "keepsakes" | "deck-story" | "globe";
  sound: boolean;
}
export interface SceneContentProps {
  scene: SceneDef;
  progress: Progress;
  next: () => void;
  back: () => void;
  go: (id: string) => void;
  restart: () => void;
  mark: (flag: string) => void;
  setData: (key: string, value: DataValue) => void;
  effect: (id: string) => void;
  openDice?: () => void;
}
