import localFont from "next/font/local";

/*
 * Roboto (body) is self-hosted through next/font. Afacad Flux (display) is declared with @font-face under its own
 * family name in globals.css (defect N16), so headings compute the real family and weights 500, 600 and 700.
 */
export const roboto = localFont({
  variable: "--font-roboto",
  display: "swap",
  preload: true,
  adjustFontFallback: "Arial",
  src: [
    { path: "../fonts/roboto-latin.woff2", weight: "100 900", style: "normal" },
  ],
});
