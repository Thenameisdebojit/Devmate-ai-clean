import { redirect } from 'next/navigation'

export default function Home() {
  // Always send users directly to the new domain-based experience.
  // This avoids flashing the legacy chat layout on initial load.
  redirect('/domain/general')
}
