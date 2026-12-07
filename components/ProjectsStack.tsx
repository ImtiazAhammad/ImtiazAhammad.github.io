"use client";

import { useRef } from "react";
import { motion, useScroll, useTransform, type MotionValue } from "framer-motion";
import { content, type Project } from "@/lib/content";

const { projects, projectsIntro } = content;
import { EASE_OUT } from "@/lib/entrance";
import TextReveal from "./TextReveal";
import ProjectMedia from "./ProjectMedia";

function StackCard({
  project,
  index,
  total,
  progress,
}: {
  project: Project;
  index: number;
  total: number;
  progress: MotionValue<number>;
}) {
  // Each card starts shrinking only once the next card begins to cover it, and the front
  // (last) card never shrinks. Deeper cards end smaller, so their top edges peek out above
  // the cards in front of them: 0.8 / 0.85 / 0.9 / 0.95 / 1 with five cards.
  const start = index / total;
  const target = 1 - (total - 1 - index) * 0.05;
  const scale = useTransform(progress, [start, 1], [1, target]);

  // A zero-height marker in normal flow just above the card: unlike the sticky card itself it
  // keeps moving with the page, so it measures the card's arrival exactly.
  const markerRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress: arrive } = useScroll({ target: markerRef, offset: ["start end", "start start"] });

  return (
    <>
    <div ref={markerRef} aria-hidden="true" className="h-0 shrink-0" />
    <div
      className="sticky w-full h-svh flex items-center justify-center"
      style={{ zIndex: index + 10, top: `calc(${index} * var(--stack-step))` }}
    >
      <motion.div
        // Scaling from the top edge keeps each card's top at its sticky offset, so the
        // cards behind always peek out above the one in front.
        style={{ scale, transformOrigin: "top center" }}
        className="w-full h-full rounded-[24px] overflow-hidden relative shadow-[0_20px_60px_rgba(0,0,0,0.18)] border-t border-white/20 flex items-center justify-center group will-change-transform motion-reduce:transform-none!"
      >
          {/* Sheet Sky Background */}
          <div className="absolute inset-0 w-full h-full pointer-events-none select-none z-[1]">
            <img
              src="/background.avif"
              alt=""
              className="w-full h-full object-cover object-center scale-105"
            />
            {/* Subtle overlay for contrast */}
            <div className="absolute inset-0 bg-[#0281e0]/10 mix-blend-multiply" />
            <div className="absolute inset-0 bg-slate-900/15" />
          </div>

          {/* Grid content inside the sheet */}
          <div className="relative z-[2] w-full h-full grid grid-cols-1 md:grid-cols-[46fr_54fr] content-start md:content-center gap-4 md:gap-12 items-center px-6 pt-[72px] pb-6 sm:px-10 sm:pb-10 md:p-14">
            {/* Left Column: Glass Card Container */}
            <motion.div
              initial={{ opacity: 0 }}
              whileInView={{ opacity: 1 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.5, ease: EASE_OUT }}
              className="bg-white/10 backdrop-blur-xl border border-white/20 p-6 sm:p-8 md:p-10 rounded-[32px] shadow-2xl text-white relative overflow-hidden"
            >
              {/* Radial glow background on glass card */}
              <div
                className="absolute inset-0 opacity-15 group-hover:opacity-25 transition-opacity duration-500 pointer-events-none rounded-[32px]"
                style={{
                  background: `radial-gradient(circle at 70% 30%, ${project.accent} 0%, transparent 60%)`,
                }}
              />

              {/* Glass card content */}
              <div className="relative z-[2]">
                <div className="flex items-center justify-between mb-4 sm:mb-5 select-none">
                  {/* Round badge */}
                  <span className="flex items-center justify-center w-8 h-8 rounded-full bg-white/15 text-white text-xs font-bold font-[family-name:var(--font-geist-mono)]">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="text-[11px] font-bold uppercase text-white/70 tracking-widest font-[family-name:var(--font-geist-mono)]">
                    {project.year}
                  </span>
                </div>

                <h3 className="text-xl sm:text-2xl md:text-3xl font-bold leading-tight mb-4 font-[family-name:var(--font-inter-display)] tracking-tight">
                  {project.title}
                </h3>

                <div className="flex flex-wrap gap-1.5 mb-5">
                  {project.tags.map((tag) => (
                    <span
                      key={tag}
                      className="px-2.5 py-0.5 text-[10px] sm:text-[11px] font-semibold rounded-full border border-white/15 bg-white/10 text-white font-[family-name:var(--font-inter-display)]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>

                <p className="text-white/85 text-xs sm:text-sm leading-relaxed mb-6 sm:mb-8 font-medium font-[family-name:var(--font-inter-display)]">
                  {project.description}
                </p>

                <a
                  href={project.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-white text-gray-900 rounded-full text-xs font-bold tracking-wider uppercase hover:bg-gray-100 transition-[background-color,scale] duration-150 ease-out-strong active:scale-[0.97] shadow-md font-[family-name:var(--font-inter-display)]"
                >
                  {project.linkLabel}
                  <svg
                    className="w-3.5 h-3.5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2.5}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M13.5 6H5.25A2.25 2.25 0 0 0 3 8.25v10.5A2.25 2.25 0 0 0 5.25 21h10.5A2.25 2.25 0 0 0 18 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25"
                    />
                  </svg>
                </a>
              </div>
            </motion.div>

            {/* Right Column: image, GIF or video, revealed as the card arrives */}
            <div className="relative z-[2] flex justify-center items-center w-full h-full overflow-visible pointer-events-none [@media(max-height:700px)]:hidden">
              <ProjectMedia
                src={project.image}
                poster={project.poster}
                alt={project.title}
                index={index}
                total={total}
                stackProgress={progress}
                arrive={arrive}
              />
            </div>
          </div>
      </motion.div>
    </div>
    </>
  );
}

export default function ProjectsStack() {
  const sectionRef = useRef<HTMLDivElement>(null);
  const stackRef = useRef<HTMLDivElement>(null);

  const { scrollYProgress: stackProgress } = useScroll({
    target: stackRef,
    offset: ["start start", "end start"],
  });

  return (
    <section id="projects" ref={sectionRef} className="relative w-full bg-[#f9fdff] pt-12">
      {/* Intro header */}
      <div className="py-24 md:py-32 flex flex-col items-center justify-center relative z-[2] px-6 text-center">
        <div className="flex flex-col items-center">
          <motion.span
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ duration: 0.5, ease: EASE_OUT }}
            className="text-xs font-bold tracking-[0.25em] text-blue-600 uppercase flex items-center gap-2 mb-4 font-[family-name:var(--font-inter-display)]"
          >
            <span className="text-[9px]">◆</span> {projectsIntro.label}
          </motion.span>
          <h2
            aria-label={`${projectsIntro.titlePlain} ${projectsIntro.titleScript}`}
            className="text-4xl md:text-5xl lg:text-6xl font-bold text-gray-900 font-[family-name:var(--font-inter-display)] leading-tight tracking-tight"
          >
            <TextReveal text={projectsIntro.titlePlain} className="mr-3" />{" "}
            <TextReveal
              text={projectsIntro.titleScript}
              by="word"
              delay={0.15}
              className="font-[family-name:var(--font-caveat)] text-blue-600 font-semibold lowercase"
            />
          </h2>
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ duration: 0.5, delay: 0.25, ease: EASE_OUT }}
            className="mt-5 text-sm md:text-base text-gray-500 max-w-xl mx-auto font-medium leading-relaxed font-[family-name:var(--font-inter-display)]"
          >
            {projectsIntro.subtitle}
          </motion.p>
        </div>
      </div>

      {/* Vertical Stacking Cards */}
      <div
        ref={stackRef}
        className="relative z-[5] w-full flex flex-col [--stack-step:16px] md:[--stack-step:32px]"
      >
        {projects.map((project, i) => (
          <StackCard
            key={`${i}-${project.title}`}
            project={project}
            index={i}
            total={projects.length}
            progress={stackProgress}
          />
        ))}
        {/* Sticky cards can't use the parent's padding, so this real element gives the last
            card room to rest at its offset while the whole stack holds for a beat. */}
        <div
          aria-hidden="true"
          className="shrink-0"
          style={{ height: `calc(${Math.max(0, projects.length - 1)} * var(--stack-step) + 30vh)` }}
        />
      </div>
    </section>
  );
}
