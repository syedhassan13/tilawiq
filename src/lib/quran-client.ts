"use client";
import { useEffect, useState } from "react";
import type { QuranMeta, QuranWeights } from "./engine/types";
import { makeCore, type Core } from "./planning";

let corePromise: Promise<Core> | null = null;
let coreSync: Core | null = null;

export function loadCore(): Promise<Core> {
  corePromise ??= Promise.all([fetch("/quran/meta.json").then((r) => r.json() as Promise<QuranMeta>), fetch("/quran/weights.json").then((r) => r.json() as Promise<QuranWeights>)]).then(([m, w]) => (coreSync = makeCore(m, w)));
  return corePromise;
}
export const getCore = (): Core => {
  if (!coreSync) throw new Error("Quran core not loaded yet");
  return coreSync;
};
export const coreReady = () => coreSync !== null;

export type TextKind = "arabic" | "en.sahih" | "ur.jalandhry";
const texts = new Map<TextKind, Promise<string[]>>();
export function loadText(kind: TextKind): Promise<string[]> {
  if (!texts.has(kind)) texts.set(kind, fetch(`/quran/${kind}.json`).then((r) => r.json()));
  return texts.get(kind)!;
}

export function useCore(): Core | null {
  const [c, setC] = useState<Core | null>(coreSync);
  useEffect(() => {
    let live = true;
    loadCore().then((x) => live && setC(x));
    return () => {
      live = false;
    };
  }, []);
  return c;
}

export function useTexts(kinds: TextKind[]): Partial<Record<TextKind, string[]>> {
  const [t, setT] = useState<Partial<Record<TextKind, string[]>>>({});
  const key = kinds.join(",");
  useEffect(() => {
    let live = true;
    kinds.forEach((k) => loadText(k).then((v) => live && setT((p) => ({ ...p, [k]: v }))));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return t;
}
