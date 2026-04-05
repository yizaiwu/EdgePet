import { useState, useEffect } from 'react';
import { listen } from '@tauri-apps/api/event';
import { getPet } from '../lib/db';
import type { Pet } from '../lib/types';

export function usePet() {
  const [pet, setPet] = useState<Pet | null>(null);
  const [loading, setLoading] = useState(true);

  const refetch = async () => {
    const p = await getPet();
    setPet(p);
    setLoading(false);
  };

  useEffect(() => {
    refetch();
    const unlisten = listen('pet:updated', () => refetch());
    return () => { unlisten.then(fn => fn()); };
  }, []);

  return { pet, loading, refetch, setPet };
}
