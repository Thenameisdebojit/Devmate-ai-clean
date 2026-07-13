'use client';

import MegaMenu from './Navigation/MegaMenu';

export default function Navigation({ onOpenAuth }: { onOpenAuth: () => void }) {
  return <MegaMenu onOpenAuth={onOpenAuth} />;
}