import type { Metadata } from "next";
import { cookies } from "next/headers";
import { spokenLanguages } from "@/lib/profile";
import { htmlLanguage } from "@/lib/languages";
import { LocaleProvider } from "@/components/locale";
import "@fontsource-variable/outfit";
import "@fontsource-variable/noto-sans-bengali";
import "@fontsource-variable/noto-sans-tamil";
import "@fontsource-variable/noto-sans-telugu";
import "@fontsource-variable/noto-sans-devanagari";
import "@fontsource-variable/noto-sans-gujarati";
import "@fontsource-variable/noto-sans-kannada";
import "@fontsource-variable/noto-sans-malayalam";
import "@fontsource-variable/noto-sans-gurmukhi";
import "@fontsource-variable/noto-sans-oriya";
import "./globals.css";
import "./journey.css";
import "./motion.css";
import "./activities.css";
import { Interactions } from "@/components/interactions";

export const metadata: Metadata = {
  title: "HunarLoop · Learn by doing",
  description:
    "Learn and practice real-world skills in 10+ Indian regional languages.",
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const preference = (await cookies()).get("hunarloop_locale")?.value;
  const initial = spokenLanguages.find((code) => code === preference) ?? "en";
  return (
    <html lang={htmlLanguage(initial)} data-scroll-behavior="smooth">
      <body>
        <LocaleProvider initial={initial}>
          {children}
          <Interactions />
        </LocaleProvider>
      </body>
    </html>
  );
}
