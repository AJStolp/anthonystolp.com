import Image from "next/image";
import { cn } from "@/lib/utils";

// A path served from public/, which next/image can resize without any host
// config. Protocol relative URLs ("//host/x.jpg") start with "/" too but are
// remote, and next/image throws on them. A query string throws as well under
// Next 16's default images.localPatterns, so those stay on the plain img.
export function isLocalPhoto(src: string): boolean {
  return src.startsWith("/") && !src.startsWith("//") && !src.includes("?");
}

// Listing photos come from properties.photo_url, which the admin form accepts
// as any string. Local files go through next/image so a phone gets a resized
// WebP instead of the full source. Anything else renders as a plain img,
// because next/image errors on hosts missing from images.remotePatterns.
//
// Fills its parent, which must be positioned and sized (relative plus an
// aspect or height class), the same contract as next/image's fill.
export function PropertyPhoto({
  src,
  alt,
  sizes,
  className,
  eager = false,
}: {
  src: string;
  alt: string;
  sizes: string;
  className?: string;
  /** Above the fold on its page, so load it straight away. */
  eager?: boolean;
}) {
  if (isLocalPhoto(src)) {
    return (
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        preload={eager}
        className={className}
      />
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : undefined}
      className={cn("absolute inset-0 h-full w-full", className)}
    />
  );
}
