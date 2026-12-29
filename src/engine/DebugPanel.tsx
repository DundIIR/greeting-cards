import { useRef, useState, type MouseEventHandler } from "react";
import type { CardConfig, Progress } from "./types";
export default function DebugPanel({
  card,
  progress,
  go,
  reset,
  replay,
  toggle,
  sound,
  soundAvailable,
}: {
  card: CardConfig;
  progress: Progress;
  go: (id: string) => void;
  reset: () => void;
  replay: () => void;
  toggle: MouseEventHandler<HTMLButtonElement>;
  sound: boolean;
  soundAvailable: boolean;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <aside
      className="gc-debug"
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.preventDefault();
          setOpen(false);
          trigger.current?.focus();
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        Мастерская
      </button>
      {open && (
        <div>
          <label>
            Перейти к сцене
            <select
              value={progress.sceneId}
              onChange={(e) => go(e.target.value)}
            >
              {card.scenes.map((s, i) => (
                <option key={s.id} value={s.id}>
                  {i + 1}. {s.title}
                </option>
              ))}
            </select>
          </label>
          <p>Открытые печати: {progress.gifts.join(", ") || "нет"}</p>
          <button onClick={replay}>Повтор анимации</button>
          <button onClick={toggle} disabled={!soundAvailable}>
            {!soundAvailable
              ? "Звук недоступен"
              : sound
                ? "Выключить звук"
                : "Включить звук"}
          </button>
          <button onClick={() => go(card.scenes.at(-1)!.id)}>К финалу</button>
          <button onClick={reset}>Сбросить тестовое прохождение</button>
        </div>
      )}
    </aside>
  );
}
