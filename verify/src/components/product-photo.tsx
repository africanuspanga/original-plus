import Image from "next/image";
import { Package } from "lucide-react";

/** Product photos are shot on white, so they sit on white with no frame of their own. */
export function ProductPhoto({ src, alt, size, className = "", priority }: {
  src: string | null | undefined; alt: string; size: number; className?: string; priority?: boolean;
}) {
  if (!src) {
    return (
      <span className={`grid shrink-0 place-items-center bg-raised text-mute ${className}`}>
        <Package size={18} strokeWidth={1.5} aria-hidden />
      </span>
    );
  }
  return (
    <Image src={src} alt={alt} width={size} height={size} priority={priority}
      unoptimized={src.startsWith("/api/")} className={`shrink-0 bg-white object-contain ${className}`} />
  );
}
