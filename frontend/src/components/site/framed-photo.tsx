/** A picture shown whole (never cropped) in a fixed frame; a blurred copy of it fills the sides, so no shape leaves empty bars. */
export function FramedPhoto({ src, alt, className = '' }: { src: string; alt: string; className?: string }) {
  return (
    <div className={`relative overflow-hidden ${className}`}>
      <img src={src} alt="" aria-hidden="true" loading="lazy" decoding="async" draggable={false} className="absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-xl" />
      <img src={src} alt={alt} loading="lazy" decoding="async" draggable={false} className="relative h-full w-full object-contain" />
    </div>
  );
}
