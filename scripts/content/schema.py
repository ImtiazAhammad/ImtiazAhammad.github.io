"""The shape of content/site.json, mirrored from lib/content/types.ts. Change both together.

Validation runs before every write of site.json, so a malformed database row can never reach the
build: the build falls back to the committed copy instead.
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, field_validator


class Model(BaseModel):
    # Section documents are edited as free-form JSON in the database: ignore unknown keys rather
    # than fail the build on them; required keys must still be present.
    model_config = ConfigDict(extra="ignore")


class Profile(Model):
    name: str
    shortName: str
    role: str
    tagline: str
    metaDescription: str
    email: str
    phone: str
    location: str
    github: str
    linkedin: str
    resume: str
    avatar: str
    statusLeft: str
    statusRight: str


class Hero(Model):
    greeting: str
    titleMain: str
    titleScript: str
    intro: str
    photo: str


class WhatIDo(Model):
    label: str
    before: str
    highlight: str
    after: str


class SplitIntro(Model):
    label: str
    titlePlain: str
    titleScript: str


class ProjectsIntro(SplitIntro):
    subtitle: str


class AboutMe(SplitIntro):
    paragraphs: list[str]
    photo: str
    photoCaption: str
    currentCompany: str
    currentRole: str
    currentLogo: str
    focusChips: list[str]
    signature: str


class SkillsIntro(SplitIntro):
    subtitle: str
    floatingIcons: list[str]


class ExperienceIntro(Model):
    label: str
    title: str
    subtitle: str


class Footer(Model):
    kicker: str
    lead: str
    verbs: list[str]
    closing: str
    video: str


class Stat(Model):
    label: str
    value: int | float
    suffix: str

    @field_validator("value")
    @classmethod
    def whole_numbers_as_int(cls, v: int | float) -> int | float:
        return int(v) if float(v).is_integer() else v


class Project(Model):
    year: str
    title: str
    description: str
    tags: list[str]
    image: str
    poster: str = ""
    accent: str
    link: str
    linkLabel: str


class Skill(Model):
    name: str
    icon: str
    note: str


class SkillGroup(Model):
    title: str
    skills: list[Skill]


class Experience(Model):
    period: str
    role: str
    company: str
    location: str
    tagColor: Literal["green", "blue", "gray"]
    logo: str
    highlights: list[str]


class Testimonial(Model):
    quote: str
    name: str
    role: str
    avatar: str
    label: str


class SiteContent(Model):
    profile: Profile
    hero: Hero
    whatIDo: WhatIDo
    projectsIntro: ProjectsIntro
    aboutMe: AboutMe
    skillsIntro: SkillsIntro
    experienceIntro: ExperienceIntro
    testimonialsIntro: SplitIntro
    footer: Footer
    stats: list[Stat]
    projects: list[Project]
    skillGroups: list[SkillGroup]
    experiences: list[Experience]
    testimonials: list[Testimonial]


SECTION_KEYS = (
    "profile",
    "hero",
    "whatIDo",
    "projectsIntro",
    "aboutMe",
    "skillsIntro",
    "experienceIntro",
    "testimonialsIntro",
    "footer",
)


def validate(data: dict) -> dict:
    """Return the content normalised to exactly the documented shape. Raises ValidationError."""
    return SiteContent.model_validate(data).model_dump(mode="json")
