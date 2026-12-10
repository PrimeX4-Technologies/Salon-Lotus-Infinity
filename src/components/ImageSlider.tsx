import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type TouchEvent,
} from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

/**
 * Crossfading image slideshow.
 * - Autoplays when there is more than one image; pauses on hover, when off-screen,
 *   and for visitors who prefer reduced motion.
 * - `interactive` adds arrows, clickable dots and swipe. Use `interactive={false}` inside
 *   another button/link (dots are then decorative, so no button is nested in a button).
 * - Images that fail to load are skipped; `fallback` shows if none load.
 * Put it in a sized, `overflow-hidden` parent; it fills it. Arrows appear on hover of an ancestor with `group`.
 */
export function ImageSlider({
  images,
  alt,
  fallback,
  interactive = true,
  intervalMs = 4500,
}: {
  images: string[];
  alt: string;
  fallback?: ReactNode;
  interactive?: boolean;
  intervalMs?: number;
}) {
  const [failed, setFailed] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [inView, setInView] = useState(true);
  const rootRef = useRef<HTMLDivElement>(null);
  const touchStart = useRef<number | null>(null);
  // Stagger cards in a grid so they do not all change at the same moment.
  const jitter = useRef(Math.floor(Math.random() * 1500));

  const list = useMemo(
    () => images.filter((src) => !failed.includes(src)),
    [images, failed],
  );
  const count = list.length;
  const active = count ? index % count : 0;
  const reduceMotion = useMemo(
    () =>
      typeof window !== "undefined" &&
      !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
    [],
  );

  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setInView(entry?.isIntersecting ?? false);
      },
      { threshold: 0.2 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (count < 2 || hovered || !inView || reduceMotion) return;
    const id = window.setInterval(
      () => setIndex((i) => (i + 1) % count),
      intervalMs + jitter.current,
    );
    return () => window.clearInterval(id);
  }, [count, hovered, inView, reduceMotion, intervalMs]);

  const go = (delta: number) => setIndex((active + delta + count) % count);
  const stop = (event: { stopPropagation: () => void }) =>
    event.stopPropagation();

  const onTouchEnd = (event: TouchEvent) => {
    if (!interactive || touchStart.current === null || count < 2) return;
    const touchEndX = event.changedTouches[0]?.clientX;
    const startX = touchStart.current;
    touchStart.current = null;

    if (touchEndX === undefined) return;

    const delta = touchEndX - startX;

    if (Math.abs(delta) > 40) go(delta < 0 ? 1 : -1);
  };

  if (count === 0) {
    return <div className="h-full w-full">{fallback}</div>;
  }

  return (
    <div
      ref={rootRef}
      className="relative h-full w-full overflow-hidden"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onTouchStart={(e) => {
        touchStart.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={onTouchEnd}
    >
      {list.map((src, i) => (
        <img
          key={src}
          src={src}
          alt={i === active ? alt : ""}
          aria-hidden={i !== active}
          loading={i === 0 ? "eager" : "lazy"}
          onError={() => setFailed((current) => [...current, src])}
          className={`absolute inset-0 h-full w-full object-cover transition-all duration-700 ease-in-out motion-reduce:transition-none ${
            i === active
              ? "scale-100 opacity-100 group-hover:scale-105"
              : "scale-105 opacity-0"
          }`}
        />
      ))}

      {count > 1 && interactive && (
        <>
          <button
            type="button"
            aria-label="Previous image"
            onClick={(e) => {
              stop(e);
              go(-1);
            }}
            className="absolute left-2 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white opacity-0 transition hover:bg-black/80 focus-visible:opacity-100 group-hover:opacity-100 max-md:opacity-100"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Next image"
            onClick={(e) => {
              stop(e);
              go(1);
            }}
            className="absolute right-2 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white opacity-0 transition hover:bg-black/80 focus-visible:opacity-100 group-hover:opacity-100 max-md:opacity-100"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </>
      )}

      {count > 1 && (
        <div className="absolute inset-x-0 bottom-2.5 z-10 flex justify-center gap-1.5">
          {list.map((src, i) => {
            const dotClass = `h-1.5 rounded-full transition-all duration-300 ${
              i === active
                ? "w-5 bg-[#d4af37]"
                : "w-1.5 bg-white/50 hover:bg-white/80"
            }`;
            return interactive ? (
              <button
                key={src}
                type="button"
                aria-label={`Show image ${i + 1}`}
                aria-current={i === active}
                onClick={(e) => {
                  stop(e);
                  setIndex(i);
                }}
                className={dotClass}
              />
            ) : (
              <span key={src} aria-hidden="true" className={dotClass} />
            );
          })}
        </div>
      )}
    </div>
  );
}
