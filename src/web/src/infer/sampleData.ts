import type { Field, FieldType } from "../schema/spec";

const pick = <T,>(arr: T[], seed: string) => {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return arr[h % arr.length];
};

const people = ["Alex Johnson", "Maria Garcia", "Chen Wei", "Priya Patel", "Sam Taylor"];
const companies = ["Contoso Ltd", "Fabrikam Inc", "Adventure Works", "Northwind Traders", "Litware"];
const choices = ["Active", "Preferred", "Standard", "Prospect", "High"];

// Deterministic sample values so a mockup looks the same on every render.
export function choiceOptions(f: Field, type: FieldType): string[] {
  const own = (f.options ?? []).filter(Boolean);
  if (own.length) return own;
  if (type === "twoOptions") return ["Yes", "No"];
  if (type === "lookup") return /owner|manager|contact|created|modified/i.test(f.label) ? people : companies;
  return choices;
}

export function sampleValue(f: Field, type: FieldType): string {
  if (f.value !== undefined) return f.value;
  const l = f.label;
  const day = String(1 + (l.length * 3) % 28).padStart(2, "0");
  switch (type) {
    case "email": return pick(["alex.johnson", "maria.garcia", "info"], l) + "@contoso.com";
    case "phone": return "(555) 01" + (10 + (l.length * 7) % 90) + "-" + (1000 + (l.length * 131) % 9000);
    case "url": return "https://www.contoso.com";
    case "currency": return "$" + (50000 + (l.length * 17341) % 900000).toLocaleString("en-US") + ".00";
    case "percent": return (20 + (l.length * 13) % 80) + "%";
    case "number": return String(10 + (l.length * 37) % 500);
    case "date": return "12/" + day + "/2026";
    case "datetime": return "12/" + day + "/2026 9:30 AM";
    case "choice": return f.options?.filter(Boolean)[0] ?? pick(choices, l);
    case "twoOptions": return f.options?.filter(Boolean)[0] ?? "No";
    case "lookup": return f.options?.filter(Boolean)[0] ?? (/owner|manager|contact|created|modified/i.test(l) ? pick(people, l) : pick(companies, l));
    case "multiline": return "Sample text describing this record, written to give the mockup a realistic feel.";
    default: return /full name|contact name/i.test(l) ? pick(people, l) : /name/i.test(l) ? pick(companies, l) : "Sample " + l.toLowerCase();
  }
}

const hash = (s: string) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const topics = ["Follow up on proposal", "Quarterly business review", "Renewal discussion", "Product demo", "Pricing questions", "Onboarding kickoff"];
const activityTypes = ["Email", "Phone Call", "Task", "Appointment"];

// Subgrid columns when none are given, guessed from the related table's name.
export function defaultColumns(table: string): string[] {
  if (/contact/i.test(table)) return ["Full Name", "Email", "Business Phone", "Job Title"];
  if (/opportunit/i.test(table)) return ["Topic", "Est. Revenue (currency)", "Est. Close Date", "Status"];
  if (/case|incident/i.test(table)) return ["Case Title", "Case Number", "Priority", "Created On"];
  if (/activit/i.test(table)) return ["Subject", "Activity Type", "Owner", "Due Date"];
  if (/lead/i.test(table)) return ["Name", "Topic", "Status", "Created On"];
  if (/connection/i.test(table)) return ["Name", "Role", "Description"];
  if (/audit/i.test(table)) return ["Changed Date", "Changed By", "Event", "Changed Field"];
  return ["Name", "Owner", "Status", "Created On"];
}

// A value for row `row` of a subgrid column; varies by row so the grid looks real.
export function sampleCell(label: string, type: FieldType, row: number): string {
  const at = <T,>(arr: T[]) => arr[(hash(label) + row) % arr.length];
  const day = String(1 + ((hash(label) + row * 5) % 28)).padStart(2, "0");
  if (/full name/i.test(label)) return people[row % people.length];
  if (/changed by|^owner$/i.test(label)) return at(people);
  if (/job title|role/i.test(label)) return at(["Purchasing Manager", "CEO", "Sales Director", "IT Lead", "Buyer"]);
  if (/activity type|^event$/i.test(label)) return at(/event/i.test(label) ? ["Update", "Create", "Assign"] : activityTypes);
  if (/topic|subject|title/i.test(label)) return at(topics);
  if (/city/i.test(label)) return at(["Seattle", "Redmond", "Chicago", "Boston", "Austin", "Denver"]);
  if (/country|region/i.test(label)) return at(["United States", "Canada", "United Kingdom", "Germany"]);
  if (/state|province/i.test(label) && type === "text") return at(["WA", "IL", "MA", "TX", "CO"]);
  if (/number/i.test(label) && type === "text") return "CAS-0" + (1042 + row * 37) + "-K7M2";
  switch (type) {
    case "email": return people[row % people.length].toLowerCase().replace(" ", ".") + "@contoso.com";
    case "phone": return "(555) 01" + (20 + row * 7) + "-" + (1000 + ((row + 1) * 1371) % 9000);
    case "currency": return "$" + (15000 + ((hash(label) + row * 12750) % 250000)).toLocaleString("en-US") + ".00";
    case "date": return "12/" + day + "/2026";
    case "datetime": return "12/" + day + "/2026 10:" + String(10 + row * 7).padStart(2, "0") + " AM";
    case "choice": return at(/priority/i.test(label) ? ["High", "Normal", "Low"] : /status/i.test(label) ? ["Active", "Open", "Won", "In Progress"] : choices);
    case "lookup": return at(/owner|manager|contact|created|modified/i.test(label) ? people : companies);
    case "multiline": return at(["Primary buyer", "Technical contact", "Executive sponsor"]);
    default: return /name/i.test(label) ? at(companies) : "Sample " + label.toLowerCase() + " " + (row + 1);
  }
}

export type TimelineEntry = { kind: string; subject: string; by: string; when: string };

const defaultTimeline = [
  "email: Proposal for Q1 2027",
  "phone: Follow-up call about pricing",
  "note: Customer wants a demo of the mobile app",
  "task: Send updated quote",
  "appointment: Quarterly business review",
];

// Entries are "type: subject"; type is one of note, email, phone, task, appointment, post.
export function timelineEntries(f: Field): TimelineEntry[] {
  const own = (f.options ?? []).filter((o) => o.trim());
  return (own.length ? own : defaultTimeline).map((line, i) => {
    const m = line.match(/^\s*(\w+)\s*:\s*(.*)$/);
    const kind = m ? m[1].toLowerCase() : "note";
    return {
      kind,
      subject: (m ? m[2] : line).trim(),
      by: people[(i + 1) % people.length],
      when: "12/" + String(Math.max(1, 8 - i)).padStart(2, "0") + "/2026 " + (9 + (i % 4)) + ":" + String(15 * (i % 4)).padStart(2, "0") + " AM",
    };
  });
}
