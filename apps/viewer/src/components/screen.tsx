import type { Action, Area, Variant } from "@golden-flows/core";
import { type CSSProperties, type ReactNode, useState } from "react";
import { pictureAddress } from "../data.ts";
import { useDifference } from "../difference.ts";
import { useNear } from "../use_near.ts";

interface ScreenProps {
  readonly image: string;
  /** What it shows, or empty when the text next to it says so already. */
  readonly alt: string;
  /** The size it will have, so nothing moves when it arrives. */
  readonly variant: Pick<Variant, "width" | "height"> | undefined;
  /** Loads even when it isn't on the screen yet. */
  readonly eager?: boolean;
  /** What lies on top of the picture. */
  readonly children?: ReactNode;
}

/** One recorded screen. */
export function Screen({ image, alt, variant, eager = false, children }: ScreenProps) {
  const [failed, setFailed] = useState<string>();
  const { width = 393, height = 852 } = variant ?? {};
  return (
    <span
      className="relative block overflow-hidden rounded-screen bg-well ring-1 ring-line"
      style={{ aspectRatio: `${width} / ${height}` }}
    >
      {failed === image ? (
        <span className="absolute inset-0 grid place-items-center p-2 text-center text-quiet text-xs">
          Picture missing
        </span>
      ) : (
        <img
          src={pictureAddress(image)}
          alt={alt}
          width={width}
          height={height}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          className="block h-auto w-full"
          onError={() => setFailed(image)}
        />
      )}
      {children}
    </span>
  );
}

const RING = 5;

/** Where an action happens. A little larger than that, so the ring doesn't cover it. */
export const placeOf = ({
  x,
  y,
  width,
  height,
}: NonNullable<Action["hotspot"]>): CSSProperties => ({
  left: `calc(${x * 100}% - ${RING}px)`,
  top: `calc(${y * 100}% - ${RING}px)`,
  width: `calc(${width * 100}% + ${RING * 2}px)`,
  height: `calc(${height * 100}% + ${RING * 2}px)`,
});

/** Where the user acts, shown while someone points at the screen or has the focus on it. */
export function Hotspot({ action }: { action: Action | undefined }) {
  return action?.hotspot && <span className="hotspot" style={placeOf(action.hotspot)} />;
}

/** A screen with an outline around everything that isn't as it was in `before`. */
export function ChangedScreen({
  before,
  small = false,
  children,
  ...screen
}: ScreenProps & { readonly before: string | undefined; readonly small?: boolean }) {
  const [near, isNear] = useNear<HTMLSpanElement>();
  const difference = useDifference(
    { before: before ?? "", after: screen.image },
    isNear && before !== undefined,
  );
  return (
    <span ref={near} className="block">
      <Screen {...screen}>
        {difference !== undefined &&
          difference !== "failed" &&
          difference.areas.map((area) => (
            <span
              key={`${area.x} ${area.y}`}
              className={`changed-area ${small ? "changed-area-small" : ""}`}
              style={percent(area)}
            />
          ))}
        {children}
      </Screen>
    </span>
  );
}

const percent = ({ x, y, width, height }: Area): CSSProperties => ({
  left: `${x * 100}%`,
  top: `${y * 100}%`,
  width: `${width * 100}%`,
  height: `${height * 100}%`,
});
