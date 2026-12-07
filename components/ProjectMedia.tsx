"use client";

import { useEffect, useRef, useState } from "react";
import { useInView, useMotionValueEvent, useReducedMotion, type MotionValue } from "framer-motion";
import { mediaKind } from "@/lib/content/media";

// Media reveal as a card arrives: the frame unmasks from a rounded inset (12% 9%, 28px radius)
// to the full frame (18px radius) while the content settles from a 1.08 zoom. Both are
// scroll-linked (no duration), so they track the hand.
function paintReveal(el: HTMLElement, progress: number) {
  const p = Math.min(1, Math.max(0, progress));
  const r = 1 - p;
  el.style.clipPath = `inset(${12 * r}% ${9 * r}% ${12 * r}% ${9 * r}% round ${18 + 10 * r}px)`;
  el.style.transform = r === 0 ? "none" : `scale(${1 + 0.08 * r})`;
}

/**
 * A project's image, GIF or video inside the stacked cards.
 *
 * - Every kind reveals with scroll as its card slides in.
 * - Videos load only near the viewport, play while their card is the front of the stack, and
 *   pause once the next card covers them. A button pauses/plays (WCAG 2.2.2), and a thin bar
 *   shows playback.
 * - Reduced motion: no reveal, no autoplay (a Play button instead), and a GIF is replaced by its
 *   poster when one is set.
 */
export default function ProjectMedia({
  src,
  poster,
  alt,
  index,
  total,
  stackProgress,
  arrive,
}: {
  src: string;
  poster: string;
  alt: string;
  index: number;
  total: number;
  stackProgress: MotionValue<number>;
  /** 0 when the card starts entering the viewport, 1 when it has settled in the stack. */
  arrive: MotionValue<number>;
}) {
  const kind = mediaKind(src);
  const reduce = useReducedMotion();
  const frameRef = useRef<HTMLDivElement>(null);
  const revealRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);

  // Written straight to the element: a style switched off mid-life (reduced motion turning on
  // after hydration) must not leave a stale mask, since masked-out areas can't be clicked.
  useMotionValueEvent(arrive, "change", (v) => {
    if (!reduce && revealRef.current) paintReveal(revealRef.current, v);
  });
  useEffect(() => {
    if (revealRef.current) paintReveal(revealRef.current, reduce ? 1 : arrive.get());
  }, [reduce, arrive]);

  // Load a video only once it's within a screen of the viewport.
  const near = useInView(frameRef, { margin: "100% 0px", once: true });
  const visible = useInView(frameRef, { amount: 0.35 });

  // Front of the stack: from when this card settles until the next one starts covering it.
  const isFront = (p: number) => {
    const start = (index - 0.5) / total;
    const end = index === total - 1 ? Infinity : (index + 0.5) / total;
    return p >= start && p < end;
  };
  const [front, setFront] = useState(() => isFront(stackProgress.get()));
  useMotionValueEvent(stackProgress, "change", (p) => {
    const next = isFront(p);
    if (next !== front) setFront(next);
  });

  const [userPaused, setUserPaused] = useState(false);
  const [userStarted, setUserStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const shouldPlay = kind === "video" && near && visible && front && !userPaused && (!reduce || userStarted);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || kind !== "video") return;
    if (shouldPlay) {
      video.play().catch(() => {
        /* autoplay refused (e.g. data saver): the Play button still works */
      });
    } else video.pause();
  }, [shouldPlay, kind]);

  // Playback bar: written straight to the element each frame while playing.
  useEffect(() => {
    const video = videoRef.current;
    const bar = barRef.current;
    if (!video || !bar || !playing) return;
    let frame = 0;
    const tick = () => {
      if (video.duration) bar.style.transform = `scaleX(${video.currentTime / video.duration})`;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  const toggle = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      setUserStarted(true);
      setUserPaused(false);
      void video.play().catch(() => {});
    } else {
      setUserPaused(true);
      video.pause();
    }
  };

  const still = kind === "gif" && reduce && poster ? poster : src;

  return (
    // The shadow sits outside the clipped layer, so it follows the revealed shape.
    <div
      ref={frameRef}
      className="relative w-full flex justify-center items-center"
      style={{ filter: "drop-shadow(0 20px 45px rgba(0, 0, 0, 0.28))" }}
    >
      <div ref={revealRef} className="relative max-w-full will-change-transform">
        {kind === "video" ? (
          <video
            ref={videoRef}
            src={near ? src : undefined}
            poster={poster || undefined}
            muted
            loop
            playsInline
            preload={near ? "metadata" : "none"}
            aria-label={alt}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            className="block w-auto h-auto max-h-[40vh] md:max-h-[62vh] max-w-full rounded-[18px] object-contain bg-black/20"
          />
        ) : (
          <img
            src={still}
            alt={alt}
            loading={index === 0 ? "eager" : "lazy"}
            className="block w-auto h-auto max-h-[40vh] md:max-h-[62vh] max-w-full object-contain transition-[scale] duration-700 group-hover:scale-[1.03]"
          />
        )}

        {kind === "video" && (
          <>
            {/* Playback progress: constant motion, so linear by nature */}
            <span aria-hidden="true" className="absolute inset-x-4 bottom-3 h-[3px] rounded-full bg-white/25 overflow-hidden">
              <span ref={barRef} className="absolute inset-0 origin-left bg-white/90" style={{ transform: "scaleX(0)" }} />
            </span>
            <button
              type="button"
              onClick={toggle}
              aria-label={playing ? `Pause ${alt} video` : `Play ${alt} video`}
              className="pointer-events-auto absolute right-3 top-3 w-9 h-9 rounded-full bg-black/45 backdrop-blur-md text-white flex items-center justify-center transition-[background-color,scale] duration-150 ease-out-strong hover:bg-black/60 active:scale-[0.97]"
            >
              {playing ? (
                <svg aria-hidden="true" viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="currentColor">
                  <rect x="6" y="5" width="4" height="14" rx="1" />
                  <rect x="14" y="5" width="4" height="14" rx="1" />
                </svg>
              ) : (
                <svg aria-hidden="true" viewBox="0 0 24 24" className="w-3.5 h-3.5 translate-x-px" fill="currentColor">
                  <path d="M7 5.5v13a1 1 0 0 0 1.52.85l10.4-6.5a1 1 0 0 0 0-1.7L8.52 4.65A1 1 0 0 0 7 5.5Z" />
                </svg>
              )}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
