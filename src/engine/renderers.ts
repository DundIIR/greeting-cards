import type { ComponentType } from "react";
import type { SceneContentProps } from "./types";
import { cardConfig } from "../scenes/config";
import SceneContent from "../scenes/SceneContent";
import GenericScene from "./GenericScene";
/** Register a custom renderer for a card only when the default illustrated prose isn't enough. */
const custom: Record<string, ComponentType<SceneContentProps>> = {
  [cardConfig.id]: SceneContent,
};
export const rendererFor = (id: string) =>
  Object.hasOwn(custom, id) ? custom[id] : GenericScene;
