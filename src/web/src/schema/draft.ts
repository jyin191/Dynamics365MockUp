import { formSpecSchema, type FormSpec } from "./spec";
import { accountForm } from "../data/accountForm";

export const DRAFT_KEY = "xrmmockup.draft";

export const pretty = (v: unknown) => JSON.stringify(v, null, 2);

export function validate(text: string): { spec?: FormSpec; errors: string[] } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    return { errors: ["JSON: " + (e as Error).message] };
  }
  const r = formSpecSchema.safeParse(raw);
  if (!r.success) {
    return { errors: r.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`) };
  }
  return { spec: r.data, errors: [] };
}

// Read once so the app and the JSON editor start from the same document.
const draftText = localStorage.getItem(DRAFT_KEY) ?? pretty(accountForm);
export const initialText = draftText;
export const initialSpec: FormSpec = validate(draftText).spec ?? formSpecSchema.parse(accountForm);
