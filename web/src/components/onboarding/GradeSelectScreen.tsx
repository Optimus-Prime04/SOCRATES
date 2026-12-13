"use client";

import React from "react";
import { ArrowRight, LogOut } from "lucide-react";
import { GRADE_CATALOG } from "@/lib/curriculum";
import { useStudioStore } from "@/store/useStudioStore";

export function GradeSelectScreen() {
  const authUser = useStudioStore((s) => s.auth_user);
  const selectedGrade = useStudioStore((s) => s.selected_grade);
  const selectGrade = useStudioStore((s) => s.selectGrade);
  const signOut = useStudioStore((s) => s.signOut);

  return (
    <div className="flex min-h-screen flex-col bg-[#0B0C0E] text-[#F4F4F5]">
      <header className="flex items-center justify-between border-b border-white/[0.06] bg-[#111216] px-6 py-4">
        <span className="text-lg font-extrabold tracking-tight text-white">
          SOCRATES
        </span>
        {authUser && (
          <div className="flex items-center gap-3">
            <span className="text-xs text-zinc-400">{authUser.email}</span>
            <button
              type="button"
              onClick={signOut}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#1B1D22] px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-[#252832] hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        )}
      </header>

      <main className="animate-screen-enter mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center px-6 py-10">
        <div className="mb-8 space-y-2">
          <p className="text-xs font-medium text-[#60A5FA]">
            Welcome{authUser ? `, ${authUser.name}` : ""}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Choose your grade focus
          </h1>
          <p className="text-sm text-zinc-400">
            Select Grade 10, Grade 11, or Grade 12 to tailor your NCERT/CBSE 3D
            labs, chapter syllabus portion, equations, and Socratic voice
            checks.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {GRADE_CATALOG.map((item, idx) => {
            const isCurrent = selectedGrade === item.grade;
            return (
              <button
                key={item.grade}
                type="button"
                onClick={() => selectGrade(item.grade)}
                style={{ animationDelay: `${idx * 75}ms` }}
                className={`animate-card-enter group flex flex-col justify-between rounded-2xl border p-6 text-left transition-all duration-200 hover:-translate-y-0.5 ${
                  isCurrent
                    ? "border-[#0266FF] bg-[#181C26]"
                    : "border-white/[0.08] bg-[#141519] hover:border-white/20 hover:bg-[#1A1C21]"
                }`}
              >
                <div>
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className="rounded-full bg-[#212531] px-3 py-1 text-xs font-semibold text-[#60A5FA]">
                      {item.title}
                    </span>
                    <ArrowRight className="h-4 w-4 text-zinc-500 transition-transform group-hover:translate-x-1 group-hover:text-white" />
                  </div>
                  <h2 className="text-lg font-bold text-white">{item.title}</h2>
                  <p className="mt-0.5 text-[11px] font-medium text-[#93C5FD]">
                    {item.board_label}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                    {item.subtitle}
                  </p>
                  <ul className="mt-4 space-y-1.5 text-xs text-zinc-300">
                    {item.focus_topics.map((topic) => (
                      <li key={topic} className="flex items-center gap-2">
                        <span className="h-1.5 w-1.5 rounded-full bg-zinc-500" />
                        <span>{topic}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6">
                  <span className="inline-flex w-full items-center justify-center rounded-full bg-[#0266FF] px-4 py-2 text-xs font-semibold text-white group-hover:bg-[#1D74FF]">
                    Select {item.title}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </main>
    </div>
  );
}
