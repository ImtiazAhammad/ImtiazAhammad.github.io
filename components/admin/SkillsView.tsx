"use client";

import { useState } from "react";
import { SKILL_DEF, SKILL_GROUP_DEF } from "@/lib/admin/fields";
import ListView from "./ListView";
import { navigate } from "./router";
import { Button, PageHeader } from "./ui";

export default function SkillsView() {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <>
      <PageHeader
        title="Skills"
        description="Groups of skills shown in cards under the robot. The robot's title and floating icons are under Sections → Skills heading & robot."
        actions={
          <Button size="sm" onClick={() => navigate("sections", "skillsIntro")}>
            Edit heading & robot icons
          </Button>
        }
      />
      <ListView def={SKILL_GROUP_DEF}>
        {(group) => (
          <div className="mt-3 border-t border-gray-100 pt-3">
            <Button size="sm" tone="ghost" aria-expanded={open === group.id} onClick={() => setOpen(open === group.id ? null : group.id)}>
              {open === group.id ? "▾ Hide skills" : "▸ Show skills"}
            </Button>
            {open === group.id && (
              <div className="mt-3 pl-3 border-l-2 border-[#0281e0]/20">
                <ListView def={SKILL_DEF} filter={{ column: "group_id", value: group.id }} compact />
              </div>
            )}
          </div>
        )}
      </ListView>
    </>
  );
}
