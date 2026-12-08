import type { Field } from "../schema/spec";
import { inferType } from "./inferType";

// "Est. Revenue (currency)" -> { label: "Est. Revenue", type: "currency" }
export function parseColumn(c: string): Field & { type: NonNullable<Field["type"]> } {
  const m = c.trim().match(/^(.*)\((\w+)\)$/);
  const label = (m ? m[1] : c).trim();
  return { label, type: inferType({ label, type: m?.[2] as Field["type"] }) };
}

export const columnOf = (f: Field): string => (f.type ? `${f.label} (${f.type})` : f.label);
