import { Literata } from "next/font/google";

/**
 * The slanted cut of the book face, which belongs to the same family as the upright one in the layout. Only
 * pages that show a document load it, and it goes without the axis for optical sizes: that would double the
 * file for a difference nobody sees at the size of running text. The browser fetches it when there is a
 * slanted word to show, and not before everything else on every page.
 */
export const slanted = Literata({ variable: "--font-literata-slanted", subsets: ["latin"], style: "italic", display: "swap", preload: false });
