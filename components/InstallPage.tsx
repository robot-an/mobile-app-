import React from "react";
import Link from "next/link";
import { anFonts } from "@/components/landing/fonts";
import AnFigure from "@/components/landing/AnFigure";

/** Khung chung của trang cài app cho iPhone (/ios) và Android (/android). */
export default function InstallPage({
  title,
  lead,
  action,
  steps,
  children,
}: {
  title: string;
  lead: string;
  action: React.ReactNode;
  steps: React.ReactNode[];
  children?: React.ReactNode;
}) {
  return (
    <div className={`${anFonts} flex-none min-h-full w-full bg-sky-400 text-navy-900 font-sans`} style={{ fontFamily: "var(--an-body), system-ui, sans-serif" }}>
      <div className="mx-auto w-full max-w-5xl px-5 pt-5 pb-12 grid gap-x-12 lg:grid-cols-2 lg:items-center lg:min-h-screen">
        <div className="lg:col-start-2">
          <Link href="/landing" className="inline-flex items-center min-h-[44px] font-bold underline underline-offset-4">
            Về trang Robot An
          </Link>
          <h1 className="font-head font-extrabold text-3xl sm:text-5xl leading-tight tracking-tight mt-2">{title}</h1>
          <p className="mt-3 text-base sm:text-lg font-medium max-w-md">{lead}</p>
          <div className="mt-5">{action}</div>
          <ol className="mt-6 bg-white rounded-3xl p-5 sm:p-6 space-y-4">
            {steps.map((s, i) => (
              <li key={i} className="flex gap-3.5 items-start text-base leading-snug">
                <span className="font-head font-extrabold flex-none w-9 h-9 rounded-xl bg-sun grid place-items-center">{i + 1}</span>
                <span className="pt-1.5">{s}</span>
              </li>
            ))}
          </ol>
          {children}
        </div>
        <div className="hidden lg:block lg:col-start-1 lg:row-start-1">
          <AnFigure face={11} />
        </div>
      </div>
    </div>
  );
}

export const installButton =
  "inline-flex items-center justify-center min-h-[56px] px-7 rounded-2xl bg-navy-900 text-white text-lg font-extrabold active:scale-95 transition-transform";
