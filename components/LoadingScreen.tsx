"use client";

import React from "react";
import AnFigure from "@/components/landing/AnFigure";
import { anFonts } from "@/components/landing/fonts";

export default function LoadingScreen({ message = "An đang dậy, chờ xíu nha..." }: { message?: string }) {
  return (
    <div className={`an-sky ${anFonts}`} role="status">
      <div className="an-wait">
        <AnFigure view="head" face={2} />
        {message}
      </div>
    </div>
  );
}
