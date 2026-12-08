// Shape of content/site.json. Mirrored in scripts/content/schema.py, which validates the file
// before every build: change both together.

export interface Profile {
  name: string;
  shortName: string;
  role: string;
  tagline: string;
  metaDescription: string;
  email: string;
  phone: string;
  location: string;
  github: string;
  linkedin: string;
  resume: string;
  avatar: string;
  statusLeft: string;
  statusRight: string;
}

export interface Hero {
  greeting: string;
  titleMain: string;
  titleScript: string;
  intro: string;
  photo: string;
}

export interface WhatIDo {
  label: string;
  before: string;
  highlight: string;
  after: string;
}

/** A heading set in two styles: plain text, then the handwritten accent. */
export interface SplitIntro {
  label: string;
  titlePlain: string;
  titleScript: string;
}

export interface ProjectsIntro extends SplitIntro {
  subtitle: string;
}

export interface AboutMe extends SplitIntro {
  paragraphs: string[];
  photo: string;
  photoCaption: string;
  currentCompany: string;
  currentRole: string;
  currentLogo: string;
  focusChips: string[];
  signature: string;
}

export interface SkillsIntro extends SplitIntro {
  subtitle: string;
  /** Icon references (see lib/content/icons.ts) floating around the robot. */
  floatingIcons: string[];
}

export interface ExperienceIntro {
  label: string;
  title: string;
  subtitle: string;
}

export interface FooterContent {
  kicker: string;
  lead: string;
  verbs: string[];
  closing: string;
  video: string;
}

export interface Stat {
  label: string;
  value: number;
  suffix: string;
}

export interface Project {
  year: string;
  title: string;
  description: string;
  tags: string[];
  /** Image, GIF or video (.mp4/.webm); see lib/content/media.ts. */
  image: string;
  /** Still shown before a video loads and, under reduced motion, instead of a video or GIF. */
  poster: string;
  accent: string;
  link: string;
  linkLabel: string;
}

export interface Skill {
  name: string;
  /** Icon reference (see lib/content/icons.ts); empty shows a monogram. */
  icon: string;
  note: string;
}

export interface SkillGroup {
  title: string;
  skills: Skill[];
}

export type TagColor = "green" | "blue" | "gray";

export interface Experience {
  period: string;
  role: string;
  company: string;
  location: string;
  tagColor: TagColor;
  /** Empty shows the generic building icon. */
  logo: string;
  /** **double asterisks** mark bold runs. */
  highlights: string[];
}

export interface Testimonial {
  quote: string;
  name: string;
  role: string;
  avatar: string;
  label: string;
}

export interface SiteContent {
  profile: Profile;
  hero: Hero;
  whatIDo: WhatIDo;
  projectsIntro: ProjectsIntro;
  aboutMe: AboutMe;
  skillsIntro: SkillsIntro;
  experienceIntro: ExperienceIntro;
  testimonialsIntro: SplitIntro;
  footer: FooterContent;
  stats: Stat[];
  projects: Project[];
  skillGroups: SkillGroup[];
  experiences: Experience[];
  testimonials: Testimonial[];
}
