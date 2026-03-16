import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Space_Grotesk, Noto_Sans_SC } from "next/font/google";
import "./globals.css";

const sans = Space_Grotesk({
  variable: "--font-sans",
  subsets: ["latin"],
});

const mono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
});

const cn = Noto_Sans_SC({
  variable: "--font-cn",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Prime Radiant - Swarm Intelligence Simulation Engine",
  description: "Upload any unstructured document and simulate emergent social dynamics across millions of agents to find local optima in complex environments.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${sans.variable} ${mono.variable} ${cn.variable}`}>
        {children}
      </body>
    </html>
  );
}
