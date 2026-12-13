import Image from "next/image";
import { cn, initialsOf } from "~/lib/utils";

/**
 * A user's profile picture, or their initials when they have none.
 * Decorative: the name is always shown or announced next to it.
 */
export function UserAvatar({
  name,
  image,
  size = 32,
  className,
}: {
  name: string;
  image: string | null;
  /** Edge length in pixels. */
  size?: number;
  className?: string;
}) {
  const classes = cn("shrink-0 rounded-md", className);

  if (image) {
    return (
      <Image
        src={image}
        alt=""
        width={size}
        height={size}
        // a data URL: nothing for the image optimizer to fetch
        unoptimized
        className={cn(classes, "object-cover")}
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={cn(
        classes,
        "bg-primary text-primary-foreground grid place-items-center font-semibold",
        size >= 64 ? "text-2xl" : "text-xs",
      )}
      style={{ width: size, height: size }}
    >
      {initialsOf(name)}
    </span>
  );
}
