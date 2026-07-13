import { Metadata } from "next";
import LandingPage from "./landing/page";

export const metadata: Metadata = {
  title: "DevMate — AI-Powered Development Workspace",
  description: "Research, generate, debug, and ship code across domains with your AI dev team. From general Q&A to web dev, ML, and data science — all in one workspace.",
  keywords: ["AI development", "code generation", "debugging", "AI agents", "developer tools", "DevMate"],
  authors: [{ name: "DevMate" }],
  creator: "DevMate",
  publisher: "DevMate",
  robots: "index, follow",
  openGraph: {
    title: "DevMate — AI-Powered Development Workspace",
    description: "Build smarter with your AI dev team. Research, generate, debug, and ship code across domains.",
    type: "website",
    siteName: "DevMate",
  },
  twitter: {
    card: "summary_large_image",
    title: "DevMate — AI-Powered Development Workspace",
    description: "Build smarter with your AI dev team.",
  },
  icons: {
    icon: "/icon.svg",
    shortcut: "/icon.svg",
    apple: "/devmate-app-icon.svg",
  },
};

export default function RootPage() {
  return <LandingPage />;
}