import { useCallback } from "react";

/**
 * Fills its box. Decorative: the label next to it says what it shows.
 *
 * An image that left the page still loads. Without its address it stops, so the images on screen
 * don't wait for the ones scrolled past. The address has to go while the image is still on the
 * page: Chromium never frees an image that loses it later, nor the screen it was on.
 */
export function ThumbnailImage({ src }: { readonly src: string }) {
  const load = useCallback(
    (image: HTMLImageElement) => {
      image.src = src;
      return () => image.removeAttribute("src");
    },
    [src],
  );
  return <img ref={load} alt="" decoding="async" className="size-full object-cover" />;
}
