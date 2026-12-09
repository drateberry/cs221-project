import "server-only";
import { db } from "@/lib/env";
import type { DilemmaRange } from "@/lib/study";

export type Settings = {
  dilemmaRange: DilemmaRange;
  activeDilemmaIds: string[];
  turnLimit: number;
  isOpen: boolean;
  sessionCode: string;
};

type Row = {
  dilemmas_min: number;
  dilemmas_max: number;
  active_dilemma_ids: string;
  turn_limit: number;
  is_open: number;
  session_code: string;
};

export async function getSettings(): Promise<Settings> {
  const r = await (await db()).prepare("SELECT * FROM settings WHERE id = 1").first<Row>();
  if (!r) throw new Error("settings row missing; run the migrations");
  let ids: unknown = [];
  try {
    ids = JSON.parse(r.active_dilemma_ids);
  } catch {
    /* treat as none */
  }
  return {
    dilemmaRange: { min: r.dilemmas_min, max: r.dilemmas_max },
    activeDilemmaIds: Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string") : [],
    turnLimit: r.turn_limit,
    isOpen: r.is_open === 1,
    sessionCode: r.session_code,
  };
}
