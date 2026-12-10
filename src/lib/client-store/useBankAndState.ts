"use client";

import { useEffect, useState } from "react";
import { loadStaticBank, type StaticBank } from "./bank";
import {
  createEmptyState,
  readLocalState,
  subscribeLocalState,
  type LocalAppState,
} from "./storage";

export function useBankAndState(): {
  bank: StaticBank | null;
  state: LocalAppState;
  ready: boolean;
  error: string | null;
} {
  const [bank, setBank] = useState<StaticBank | null>(null);
  const [state, setState] = useState<LocalAppState>(() => createEmptyState());
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    setState(readLocalState());

    loadStaticBank()
      .then((loaded) => {
        if (!mounted) return;
        setBank(loaded);
        setState(readLocalState());
        setReady(true);
      })
      .catch((err) => {
        if (!mounted) return;
        setError(err instanceof Error ? err.message : "Erreur de chargement de la banque.");
        setReady(true);
      });

    const unsub = subscribeLocalState(() => {
      if (mounted) setState(readLocalState());
    });

    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  return { bank, state, ready, error };
}
