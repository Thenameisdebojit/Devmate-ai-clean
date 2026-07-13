import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "DevMate App — AI Development Workspace",
  description: "Your AI-powered development workspace",
};

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
