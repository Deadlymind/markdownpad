"use client";

import dynamic from "next/dynamic";

/**
 * The header for the page that stands in for a missing one. Next.js puts that page into every other page,
 * so with a header of its own it made the editor load one that it never shows.
 */
export const LateHeader = dynamic(() => import("./header").then(({ Header }) => Header));
