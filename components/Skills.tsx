"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { EASE_OUT } from "@/lib/entrance";
import { content, type Skill } from "@/lib/content";
import { iconUrl, monogram } from "@/lib/content/icons";
import RobotScene from "./RobotScene";

const { skillsIntro, skillGroups } = content;

/** Spots around the robot, alternating left and right, as [side, horizontal %, top %]. */
const SPOTS: Array<["left" | "right", number, number]> = [
  ["left", 8, 16], ["right", 12, 18],
  ["left", 20, 30], ["right", 22, 34],
  ["left", 6, 46], ["right", 9, 50],
  ["left", 18, 62], ["right", 23, 66],
  ["left", 10, 78], ["right", 14, 80],
  ["left", 27, 12], ["right", 28, 10],
];
const PROXIMITY_PX = 240;

/** Icon tile that falls back to a monogram when there is no icon or it fails to load. */
function SkillIcon({ skill, className }: { skill: Pick<Skill, "name" | "icon">; className: string }) {
  const url = iconUrl(skill.icon);
  const [broken, setBroken] = useState(false);
  if (!url || broken) {
    return (
      <span aria-hidden="true" className={`${className} font-bold text-[#0281e0] font-[family-name:var(--font-geist-mono)] text-xs`}>
        {monogram(skill.name)}
      </span>
    );
  }
  return (
    <img src={url} alt="" aria-hidden="true" loading="lazy" onError={() => setBroken(true)} className={`${className} object-contain`} />
  );
}

/** Icons that drift around the robot and brighten as the pointer comes near. */
function FloatingIcons({ stageRef }: { stageRef: React.RefObject<HTMLDivElement | null> }) {
  const iconRefs = useRef<Array<HTMLDivElement | null>>([]);
  const icons = skillsIntro.floatingIcons.slice(0, SPOTS.length);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    let frame = 0;
    let pointer: { x: number; y: number } | null = null;

    const paint = () => {
      frame = 0;
      for (const el of iconRefs.current) {
        if (!el) continue;
        let near = 0;
        if (pointer) {
          const r = el.getBoundingClientRect();
          const d = Math.hypot(pointer.x - (r.left + r.width / 2), pointer.y - (r.top + r.height / 2));
          near = Math.max(0, Math.min(1, (PROXIMITY_PX - d) / PROXIMITY_PX));
        }
        el.style.opacity = String(0.45 + near * 0.55);
        el.style.filter = `grayscale(${Math.round((1 - near) * 100)}%)`;
        el.style.transform = `scale(${1 + near * 0.15})`;
      }
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const onMove = (e: PointerEvent) => {
      pointer = { x: e.clientX, y: e.clientY };
      schedule();
    };
    const onLeave = () => {
      pointer = null;
      schedule();
    };
    stage.addEventListener("pointermove", onMove);
    stage.addEventListener("pointerleave", onLeave);
    return () => {
      stage.removeEventListener("pointermove", onMove);
      stage.removeEventListener("pointerleave", onLeave);
      cancelAnimationFrame(frame);
    };
  }, [stageRef]);

  return (
    <div aria-hidden="true" className="absolute inset-0 z-[3] pointer-events-none hidden sm:block">
      {icons.map((icon, i) => {
        const [side, x, top] = SPOTS[i];
        return (
          <div
            key={`${icon}-${i}`}
            className="absolute skills-float"
            style={{ top: `${top}%`, [side]: `${x}%`, animationDelay: `${-i * 1.3}s` }}
          >
            <div
              ref={(el) => {
                iconRefs.current[i] = el;
              }}
              className="flex items-center justify-center w-14 h-14 md:w-[72px] md:h-[72px] rounded-full bg-white/70 backdrop-blur-md border border-slate-200/80 shadow-[0_8px_30px_rgba(2,129,224,0.08)] transition-[opacity,filter,scale,transform] duration-200 ease-out-strong"
              style={{ opacity: 0.45, filter: "grayscale(100%)" }}
            >
              <SkillIcon skill={{ name: icon, icon }} className="w-7 h-7 md:w-9 md:h-9" />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function Skills() {
  const stageRef = useRef<HTMLDivElement>(null);

  return (
    <section id="skills" className="relative bg-[#f9fdff]">
      {/* Robot stage */}
      <div ref={stageRef} className="relative h-svh min-h-[560px] max-h-[1000px] overflow-hidden">
        <RobotScene className="absolute inset-x-0 top-[6%] bottom-0 z-[1]" />

        {/* Fade the robot into the page at the bottom so the title stays legible */}
        <div className="absolute inset-x-0 bottom-0 h-[45%] z-[2] pointer-events-none bg-gradient-to-b from-transparent via-[#f9fdff]/75 to-[#f9fdff]" />

        <FloatingIcons stageRef={stageRef} />

        <div className="absolute inset-x-0 bottom-[8%] z-[4] px-6 text-center pointer-events-none select-none">
          <motion.span
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ duration: 0.5, ease: EASE_OUT }}
            className="text-xs font-bold tracking-[0.25em] text-blue-600 uppercase inline-flex items-center gap-2 mb-3 font-[family-name:var(--font-inter-display)]"
          >
            <span className="text-[9px]">◆</span> {skillsIntro.label}
          </motion.span>
          <h2 className="leading-[0.85] tracking-tighter">
            <span className="inline-block overflow-hidden align-bottom py-1">
              <motion.span
                initial={{ y: "100%", opacity: 0 }}
                whileInView={{ y: "0%", opacity: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 0.7, ease: EASE_OUT }}
                className="inline-block text-[clamp(3.4rem,10vw,8.5rem)] font-extrabold text-gray-900 uppercase font-[family-name:var(--font-zalando)]"
              >
                {skillsIntro.titlePlain}
              </motion.span>
            </span>{" "}
            <span className="inline-block overflow-hidden align-bottom py-1 pr-[0.2em] -mr-[0.2em]">
              <motion.span
                initial={{ y: "100%", opacity: 0 }}
                whileInView={{ y: "0%", opacity: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 0.7, ease: EASE_OUT, delay: 0.15 }}
                className="inline-block text-[clamp(2.6rem,7vw,6rem)] text-blue-500 font-semibold lowercase font-[family-name:var(--font-caveat)]"
              >
                {skillsIntro.titleScript}
              </motion.span>
            </span>
          </h2>
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.25, ease: EASE_OUT }}
            className="mt-4 text-sm md:text-base text-gray-500 max-w-xl mx-auto font-medium leading-relaxed text-balance font-[family-name:var(--font-inter-display)]"
          >
            {skillsIntro.subtitle}
          </motion.p>
        </div>
      </div>

      {/* Skill groups */}
      <div className="max-w-[1520px] mx-auto px-8 md:px-16 lg:px-24 pt-8 pb-24 md:pb-32 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 md:gap-6">
        {skillGroups.map((group, gi) => (
          <motion.div
            key={`${gi}-${group.title}`}
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.6, delay: gi * 0.06, ease: EASE_OUT }}
            className="bg-white rounded-3xl border border-gray-100 shadow-[0_12px_36px_rgba(0,0,0,0.04)] p-6"
          >
            <h3 className="text-[11px] font-bold tracking-[0.2em] text-gray-400 uppercase mb-5 font-[family-name:var(--font-inter-display)]">
              {group.title}
            </h3>
            <ul className="flex flex-col gap-4">
              {group.skills.map((skill, si) => (
                <li key={`${si}-${skill.name}`} className="flex items-start gap-3.5">
                  <span className="w-10 h-10 shrink-0 rounded-xl bg-[#f8fafc] border border-gray-100 flex items-center justify-center">
                    <SkillIcon skill={skill} className="w-5.5 h-5.5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-gray-900 font-[family-name:var(--font-inter-display)] leading-tight">
                      {skill.name}
                    </span>
                    {skill.note && (
                      <span className="block text-xs text-gray-500 font-medium mt-1 leading-snug font-[family-name:var(--font-inter-display)]">
                        {skill.note}
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
