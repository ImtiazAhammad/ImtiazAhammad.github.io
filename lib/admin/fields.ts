// What the admin can edit, as data: one definition per section and per list table. The forms are
// generated from these. Section keys and field keys mirror lib/content/types.ts; list fields are
// database column names.

export type FieldType =
  | "text"
  | "textarea"
  | "url"
  | "email"
  | "number"
  | "color"
  | "select"
  | "image"
  | "file"
  | "icon"
  | "list";

export interface Field {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  help?: string;
  options?: string[];
  /** For "file": which uploads fit. For "image": "visual" also allows GIF and video. */
  accept?: "pdf" | "video" | "visual";
  /** For "list": edit each item as a paragraph, or as an icon reference. */
  item?: "line" | "paragraph" | "icon";
  /** For "text": suggestions shown as you type. */
  suggestions?: string[];
}

export type SectionKey =
  | "profile"
  | "hero"
  | "whatIDo"
  | "projectsIntro"
  | "aboutMe"
  | "skillsIntro"
  | "experienceIntro"
  | "testimonialsIntro"
  | "footer";

export interface SectionDef {
  key: SectionKey;
  title: string;
  description: string;
  fields: Field[];
}

const ICON_HELP =
  'A Devicon name ("pytorch"), a Simple Icons name with "si:" ("si:langchain"), an uploaded image, or empty for initials.';

export const SECTIONS: SectionDef[] = [
  {
    key: "profile",
    title: "Profile & contact",
    description: "Your name, links and resume. Used across the navbar, hero, footer and search results.",
    fields: [
      { key: "name", label: "Full name", type: "text", required: true },
      { key: "shortName", label: "Short name", type: "text", required: true, help: "Shown in the navbar pill." },
      { key: "role", label: "Role", type: "text", required: true },
      { key: "tagline", label: "Tagline", type: "text", required: true, help: "Used when the site is shared." },
      { key: "metaDescription", label: "Search description", type: "textarea", required: true },
      { key: "email", label: "Email", type: "email", required: true },
      { key: "phone", label: "Phone", type: "text" },
      { key: "location", label: "Location", type: "text" },
      { key: "github", label: "GitHub URL", type: "url" },
      { key: "linkedin", label: "LinkedIn URL", type: "url" },
      { key: "resume", label: "Resume (PDF)", type: "file", accept: "pdf", required: true },
      { key: "avatar", label: "Navbar avatar", type: "image" },
      { key: "statusLeft", label: "Hero bottom-left text", type: "text" },
      { key: "statusRight", label: "Hero bottom-right text", type: "text" },
    ],
  },
  {
    key: "hero",
    title: "Hero",
    description: "The first screen.",
    fields: [
      { key: "greeting", label: "Greeting", type: "text", required: true },
      { key: "titleMain", label: "Big title", type: "text", required: true },
      { key: "titleScript", label: "Handwritten title", type: "text", required: true },
      { key: "intro", label: "Intro", type: "textarea", required: true },
      { key: "photo", label: "Photo (cut-out)", type: "image", required: true },
    ],
  },
  {
    key: "whatIDo",
    title: "What I Do",
    description: "The big statement with one highlighted word.",
    fields: [
      { key: "label", label: "Label", type: "text", required: true },
      { key: "before", label: "Text before the highlight", type: "textarea", required: true },
      { key: "highlight", label: "Highlighted word", type: "text", required: true },
      { key: "after", label: "Text after the highlight", type: "textarea" },
    ],
  },
  {
    key: "projectsIntro",
    title: "Selected Work heading",
    description: "The heading above the project cards.",
    fields: [
      { key: "label", label: "Label", type: "text", required: true },
      { key: "titlePlain", label: "Title", type: "text", required: true },
      { key: "titleScript", label: "Handwritten title", type: "text", required: true },
      { key: "subtitle", label: "Subtitle", type: "textarea" },
    ],
  },
  {
    key: "aboutMe",
    title: "About Me",
    description: "Photo, current role and biography.",
    fields: [
      { key: "label", label: "Label", type: "text", required: true },
      { key: "titlePlain", label: "Title", type: "text", required: true },
      { key: "titleScript", label: "Handwritten title", type: "text", required: true },
      { key: "paragraphs", label: "Biography", type: "list", item: "paragraph", required: true },
      { key: "photo", label: "Polaroid photo", type: "image", required: true },
      { key: "photoCaption", label: "Polaroid caption", type: "text" },
      { key: "currentCompany", label: "Current company", type: "text" },
      { key: "currentRole", label: "Current role", type: "text" },
      { key: "currentLogo", label: "Company logo", type: "image" },
      { key: "focusChips", label: "Focus chips", type: "list" },
      { key: "signature", label: "Signature", type: "text" },
    ],
  },
  {
    key: "skillsIntro",
    title: "Skills heading & robot",
    description: "The title over the robot and the icons floating around it. The skills themselves are under Skills.",
    fields: [
      { key: "label", label: "Label", type: "text", required: true },
      { key: "titlePlain", label: "Big title", type: "text", required: true },
      { key: "titleScript", label: "Handwritten title", type: "text" },
      { key: "subtitle", label: "Subtitle", type: "textarea" },
      { key: "floatingIcons", label: "Floating icons (up to 12)", type: "list", item: "icon", help: ICON_HELP },
    ],
  },
  {
    key: "experienceIntro",
    title: "Experience heading",
    description: "The heading above the timeline.",
    fields: [
      { key: "label", label: "Label", type: "text", required: true },
      { key: "title", label: "Title", type: "text", required: true },
      { key: "subtitle", label: "Subtitle", type: "textarea", help: "Hidden on short screens." },
    ],
  },
  {
    key: "testimonialsIntro",
    title: "Testimonials heading",
    description: "The heading above the testimonials.",
    fields: [
      { key: "label", label: "Label", type: "text", required: true },
      { key: "titlePlain", label: "Title", type: "text", required: true },
      { key: "titleScript", label: "Handwritten title", type: "text" },
    ],
  },
  {
    key: "footer",
    title: "Footer",
    description: "The closing call to action.",
    fields: [
      { key: "kicker", label: "Small line above", type: "text" },
      { key: "lead", label: "Headline start", type: "text", required: true },
      { key: "verbs", label: "Rotating words", type: "list", required: true },
      { key: "closing", label: "Headline end", type: "text", required: true },
      { key: "video", label: "Video", type: "file", accept: "video" },
    ],
  },
];

export type ListTable = "projects" | "experiences" | "testimonials" | "stats" | "skill_groups" | "skills";

export type Row = Record<string, unknown> & { id: string; visible: boolean; sort_order: number };

export interface ListDef {
  table: ListTable;
  title: string;
  singular: string;
  description: string;
  fields: Field[];
  defaults: Record<string, unknown>;
  summary: (row: Row) => string;
  detail?: (row: Row) => string;
  thumb?: (row: Row) => string;
}

const str = (v: unknown) => (typeof v === "string" ? v : "");

export const LISTS: Record<Exclude<ListTable, "skill_groups" | "skills">, ListDef> = {
  projects: {
    table: "projects",
    title: "Projects",
    singular: "project",
    description: "The stacked cards in Selected Work, numbered in this order.",
    fields: [
      { key: "title", label: "Title", type: "text", required: true },
      { key: "year", label: "Year", type: "text" },
      { key: "description", label: "Description", type: "textarea", required: true },
      { key: "tags", label: "Tags", type: "list" },
      {
        key: "image",
        label: "Media",
        type: "image",
        accept: "visual",
        help: "An image, GIF, or MP4/WebM video. Videos play while the card is in front and pause when covered.",
      },
      {
        key: "poster",
        label: "Poster (for video or GIF)",
        type: "image",
        help: "A still shown while a video loads, and instead of motion for visitors who prefer reduced motion.",
      },
      { key: "accent", label: "Accent colour", type: "color" },
      { key: "link", label: "Link", type: "url" },
      {
        key: "link_label",
        label: "Button label",
        type: "text",
        suggestions: ["View Code", "Company Site", "Live Demo", "Read Case Study"],
      },
    ],
    defaults: { title: "", year: String(new Date().getFullYear()), description: "", tags: [], image: "", poster: "", accent: "#0281e0", link: "", link_label: "View Code" },
    summary: (r) => str(r.title),
    detail: (r) => [str(r.year), ...(Array.isArray(r.tags) ? r.tags.slice(0, 3) : [])].filter(Boolean).join(" · "),
    thumb: (r) => str(r.poster) || str(r.image),
  },
  experiences: {
    table: "experiences",
    title: "Experience",
    singular: "role",
    description: "The cards on the horizontal timeline, left to right.",
    fields: [
      { key: "role", label: "Role", type: "text", required: true },
      { key: "company", label: "Company", type: "text", required: true },
      { key: "period", label: "Period", type: "text", required: true, help: "e.g. Sept '25 — Present" },
      { key: "location", label: "Location", type: "text" },
      { key: "tag_color", label: "Period pill colour", type: "select", options: ["green", "blue", "gray"] },
      { key: "logo", label: "Logo", type: "image", help: "Empty shows a generic icon." },
      { key: "highlights", label: "Highlights", type: "list", item: "paragraph", help: "Wrap words in **double asterisks** for bold." },
    ],
    defaults: { role: "", company: "", period: "", location: "", tag_color: "blue", logo: "", highlights: [] },
    summary: (r) => `${str(r.role)} · ${str(r.company)}`,
    detail: (r) => str(r.period),
    thumb: (r) => str(r.logo),
  },
  testimonials: {
    table: "testimonials",
    title: "Testimonials",
    singular: "testimonial",
    description: "The paper cards in Kind Words.",
    fields: [
      { key: "quote", label: "Quote", type: "textarea", required: true },
      { key: "name", label: "Name", type: "text", required: true },
      { key: "role", label: "Role", type: "text" },
      { key: "avatar", label: "Photo or logo", type: "image" },
      { key: "label", label: "Handwritten caption", type: "text" },
    ],
    defaults: { quote: "", name: "", role: "", avatar: "", label: "" },
    summary: (r) => str(r.name),
    detail: (r) => str(r.quote).slice(0, 90),
    thumb: (r) => str(r.avatar),
  },
  stats: {
    table: "stats",
    title: "Stats",
    singular: "stat",
    description: "The numbers under What I Do.",
    fields: [
      { key: "value", label: "Number", type: "number", required: true },
      { key: "suffix", label: "Suffix", type: "text", help: 'e.g. "+" or "%"' },
      { key: "label", label: "Label", type: "text", required: true },
    ],
    defaults: { value: 0, suffix: "", label: "" },
    summary: (r) => `${String(r.value ?? "")}${str(r.suffix)} ${str(r.label)}`,
  },
};

export const SKILL_GROUP_DEF: ListDef = {
  table: "skill_groups",
  title: "Skill groups",
  singular: "group",
  description: "The cards under the robot. Each group holds its skills.",
  fields: [{ key: "title", label: "Group title", type: "text", required: true }],
  defaults: { title: "" },
  summary: (r) => str(r.title),
};

export const SKILL_DEF: ListDef = {
  table: "skills",
  title: "Skills",
  singular: "skill",
  description: "",
  fields: [
    { key: "name", label: "Name", type: "text", required: true },
    { key: "icon", label: "Icon", type: "icon", help: ICON_HELP },
    { key: "note", label: "Short note", type: "text" },
  ],
  defaults: { name: "", icon: "", note: "" },
  summary: (r) => str(r.name),
  detail: (r) => str(r.note),
};

/** Required fields that are empty, by label. */
export function missingRequired(fields: Field[], values: Record<string, unknown>): string[] {
  return fields
    .filter((f) => f.required)
    .filter((f) => {
      const v = values[f.key];
      if (Array.isArray(v)) return v.filter((x) => String(x).trim()).length === 0;
      if (f.type === "number") return v === "" || v === null || v === undefined || Number.isNaN(Number(v));
      return String(v ?? "").trim() === "";
    })
    .map((f) => f.label);
}

/** Every content path in use, for "can I delete this file?". */
export function pathsIn(value: unknown, into = new Set<string>()): Set<string> {
  if (typeof value === "string") {
    if (value.startsWith("/")) into.add(value);
  } else if (Array.isArray(value)) value.forEach((v) => pathsIn(v, into));
  else if (value && typeof value === "object") Object.values(value).forEach((v) => pathsIn(v, into));
  return into;
}
