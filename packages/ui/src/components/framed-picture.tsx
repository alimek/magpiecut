/** Where a picture sits in a frame, as parts of the frame's width and height. */
export interface PicturePlace {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface FramedPictureProps {
  readonly src: string;
  /** The width of the frame divided by its height. */
  readonly ratio: number;
  readonly place: PicturePlace;
  readonly label: string;
}

const percent = (part: number) => `${part * 100}%`;

/** A picture of any shape in a frame. What it leaves empty shows a blurred copy of it. */
export function FramedPicture({ src, ratio, place, label }: FramedPictureProps) {
  const leavesSpace = place.width < 1 || place.height < 1;
  return (
    <div
      role="img"
      aria-label={label}
      className="relative mx-auto overflow-hidden rounded-sm bg-canvas"
      // As wide as its place, but never so tall that it pushes the rest of a panel away.
      style={{
        aspectRatio: ratio,
        width: `min(100%, clamp(4rem, 35dvh - 12rem, 10rem) * ${ratio})`,
      }}
    >
      {leavesSpace ? (
        <img
          src={src}
          alt=""
          className="absolute inset-0 size-full scale-125 object-cover opacity-65 blur-sm"
        />
      ) : null}
      <img
        src={src}
        alt=""
        className="absolute max-w-none object-cover"
        style={{
          left: percent(place.left),
          top: percent(place.top),
          width: percent(place.width),
          height: percent(place.height),
        }}
      />
    </div>
  );
}
