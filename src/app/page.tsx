'use client';

import dynamic from 'next/dynamic';

// The game needs WebGL and local storage, so it only runs in the browser.
const Game = dynamic(() => import('../game/Game'), {
  ssr: false,
  loading: () => (
    <p style={{ position: 'fixed', inset: 0, display: 'grid', placeItems: 'center', color: '#f6efe4', background: '#141a26' }}>
      Loading RocketCatcher69
    </p>
  ),
});

export default function Page() {
  return <Game />;
}
