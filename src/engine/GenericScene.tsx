import type { SceneContentProps } from "./types";
import { ActionButton, SceneNarrative, ScenePage } from "../ui";
/** Default renderer for another card: illustration, prose, explicit transitions and physical confirmations. */
export default function GenericScene({
  scene,
  progress,
  next,
  restart,
}: SceneContentProps) {
  const art = scene.art
    ? import.meta.env.BASE_URL + scene.art.replace(/^\/+/, "")
    : undefined;
  const isLast = progress.completed && progress.sceneId === progress.furthestId;
  return (
    <ScenePage sceneId={scene.id} tone={scene.tone ?? "hearth"} art={art}>
      <SceneNarrative title={scene.title} kicker={scene.kicker}>
        {(scene.body ?? []).map((text, index) => (
          <p key={index}>{text}</p>
        ))}
      </SceneNarrative>
      <div className="scene-actions">
        <ActionButton onClick={isLast ? restart : next}>
          {scene.buttonLabel ?? (isLast ? "Открыть ещё раз" : "Продолжить")}
        </ActionButton>
      </div>
    </ScenePage>
  );
}
