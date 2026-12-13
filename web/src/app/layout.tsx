import type { Metadata } from "next";
import "katex/dist/katex.min.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Socrates 3D Lab — AI Socratic Voice + Interactive 3D Science Studio",
  description:
    "Curriculum-grounded Socratic voice examiner with live prerequisite concept graph and declarative 3D scientific simulations.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#0B0F19] text-[#F8FAFC] antialiased">
        {children}
      </body>
    </html>
  );
}
