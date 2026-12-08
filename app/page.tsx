"use client";

import { MotionConfig } from "framer-motion";
import Loader from "@/components/Loader";
import Navbar from "@/components/Navbar";
import Hero from "@/components/Hero";
import AboutMe from "@/components/AboutMe";
import About from "@/components/About";
import ProjectsStack from "@/components/ProjectsStack";
import Skills from "@/components/Skills";
import Experience from "@/components/Experience";
import Testimonials from "@/components/Testimonials";
import Footer from "@/components/Footer";
import SectionSeparator from "@/components/SectionSeparator";

export default function Home() {
  return (
    <MotionConfig reducedMotion="user">
      <Loader />
      <Navbar />

      <main>
        <Hero />

        <SectionSeparator />

        <About /> {/* What I Do */}

        <SectionSeparator />

        <ProjectsStack /> {/* Selected Work */}

        <SectionSeparator />

        <AboutMe /> {/* About Me */}

        <SectionSeparator />

        <Skills />

        <SectionSeparator />

        <Experience />

        <SectionSeparator />

        <Testimonials />
      </main>

      <Footer />
    </MotionConfig>
  );
}
