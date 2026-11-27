import "server-only";
import { db } from "@/lib/env";

export type Settings = {
  dilemmasPerParticipant: number;
  activeDilemmaIds: string[];
  turnLimit: number;
  isOpen: boolean;
  sessionCode: string;
};

type Row = {
  dilemmas_per_participant: number;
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
    dilemmasPerParticipant: r.dilemmas_per_participant,
    activeDilemmaIds: Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string") : [],
    turnLimit: r.turn_limit,
    isOpen: r.is_open === 1,
    sessionCode: r.session_code,
  };
}
