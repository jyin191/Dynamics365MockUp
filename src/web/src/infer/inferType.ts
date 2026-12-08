import type { Field, FieldType } from "../schema/spec";
import { fieldTypes } from "../schema/spec";

const rules: [RegExp, FieldType][] = [
  [/e-?mail/i, "email"],
  [/phone|mobile|fax|telephone/i, "phone"],
  [/website|url|link/i, "url"],
  [/revenue|amount|price|cost|budget|balance|credit limit|salary|fee/i, "currency"],
  [/percent|probability|%/i, "percent"],
  [/date\s*time|timestamp/i, "datetime"],
  [/\bdate\b|birthday|^(start|end|due|close)\b|\b(created|modified) on\b/i, "date"],
  [/description|notes?|comments?|summary/i, "multiline"],
  [/owner|parent|primary contact|customer|manager|related|regarding|created by|modified by/i, "lookup"],
  [/status|type|category|industry|rating|priority|source|stage|reason|preferred|origin|size|terms/i, "choice"],
  [/^(do not|is |has |allow|active)|\bflag\b|\bhold\b/i, "twoOptions"],
  [/\bcount\b|number of|employees|quantity|qty|\bage\b/i, "number"],
];

export function inferType(field: Pick<Field, "label" | "type">): FieldType {
  if (field.type && (fieldTypes as readonly string[]).includes(field.type)) return field.type;
  return rules.find(([re]) => re.test(field.label))?.[1] ?? "text";
}
