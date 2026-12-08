import localFont from "next/font/local";

// Bundled instead of next/font/google: the build must not depend on reaching
// Google Fonts (CI and the VPS image build failed when it did not answer).
// Latin subsets from Fontsource, SIL Open Font License (fonts/OFL.txt).

const poppins = localFont({
  // 800: lo usa el badge ROOT de la sidebar; sin cargarlo el navegador lo
  // sintetiza (faux-bold) y se ve distinto al resto de la app.
  src: [
    { path: "./fonts/poppins-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/poppins-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "./fonts/poppins-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "./fonts/poppins-latin-700-normal.woff2", weight: "700", style: "normal" },
    { path: "./fonts/poppins-latin-800-normal.woff2", weight: "800", style: "normal" },
  ],
  variable: "--font-heading",
  display: "swap",
});

const inter = localFont({
  src: "./fonts/inter-latin-wght-normal.woff2",
  weight: "100 900",
  variable: "--font-body",
  display: "swap",
});

const fonts = {
  heading: poppins,
  body: inter,
  // `accent` reuses Poppins until RootLayoutShell stops reading it (MEJ-20261112-root-layout-font-accent).
  accent: poppins,
};

export default fonts;
