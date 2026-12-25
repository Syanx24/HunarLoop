import type { Metadata } from "next";
import "@fontsource-variable/epilogue";
import "@fontsource-variable/fraunces";
import "@fontsource-variable/fraunces/wght-italic.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "The 6:01 callback · HunarLoop",
  description:
    "Practise handling a delayed refund in English or Hinglish. See what happens when the customer calls back.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
