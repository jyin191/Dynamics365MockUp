import { useEffect, useState } from "react";
import {
  Button, Checkbox, Dialog, DialogActions, DialogBody, DialogContent, DialogSurface, DialogTitle,
  Field, Input, Radio, RadioGroup, Text, makeStyles, tokens,
} from "@fluentui/react-components";
import type { FormSpec } from "../schema/spec";
import { pluralize } from "../schema/defaults";
import { blankTable, generatedTable, nameClash, type TableRef } from "../model/tables";

const useStyles = makeStyles({
  form: { display: "flex", flexDirection: "column", gap: "10px" },
  muted: { color: tokens.colorNeutralForeground3 },
});

const logical = (prefix: string, display: string) =>
  `${prefix.trim().replace(/_+$/, "")}_${display.toLowerCase().replace(/[^a-z0-9]+/g, "")}`;

// Adds a table that only exists in the mockup, marked "new" so the design document lists it as to be created.
export function NewTableDialog({ open, app, onClose, onCreate }: {
  open: boolean;
  app: FormSpec;
  onClose: () => void;
  onCreate: (table: FormSpec, addNav: boolean) => void;
}) {
  const s = useStyles();
  const [display, setDisplay] = useState("");
  const [plural, setPlural] = useState("");
  const [prefix, setPrefix] = useState("new");
  const [entity, setEntity] = useState("");
  const [layout, setLayout] = useState("sample");
  const [addNav, setAddNav] = useState(true);

  useEffect(() => {
    if (!open) return;
    setDisplay(""); setPlural(""); setEntity(""); setLayout("sample"); setAddNav(true);
  }, [open]);

  const name = display.trim();
  const ref: TableRef = {
    entityDisplayName: name,
    pluralName: plural.trim() || pluralize(name),
    entity: entity.trim() || logical(prefix, name),
  };
  const clash = name ? nameClash(app, ref) : undefined;
  const create = () => {
    const table = layout === "blank" ? blankTable(ref) : generatedTable(ref);
    onCreate({ ...table, status: "new" }, addNav);
  };

  return (
    <Dialog open={open} onOpenChange={(_, d) => { if (!d.open) onClose(); }}>
      <DialogSurface>
        <form onSubmit={(e) => { e.preventDefault(); if (name && !clash) create(); }}>
          <DialogBody>
            <DialogTitle>New table</DialogTitle>
            <DialogContent className={s.form}>
              <Field label="Display name" required
                validationMessage={clash ? `"${clash.entityDisplayName}" (${clash.entity}) already uses this name.` : undefined}>
                <Input autoFocus value={display} placeholder="e.g. Project" onChange={(_, d) => setDisplay(d.value)} />
              </Field>
              <Field label="Plural name">
                <Input value={plural} placeholder={name ? pluralize(name) : "e.g. Projects"} onChange={(_, d) => setPlural(d.value)} />
              </Field>
              <div style={{ display: "flex", gap: 8 }}>
                <Field label="Publisher prefix" style={{ width: 120 }}>
                  <Input value={prefix} onChange={(_, d) => setPrefix(d.value)} />
                </Field>
                <Field label="Logical name" style={{ flex: 1 }}>
                  <Input value={entity} placeholder={name ? logical(prefix, name) : "new_project"} onChange={(_, d) => setEntity(d.value)} />
                </Field>
              </div>
              <Field label="Start with">
                <RadioGroup value={layout} onChange={(_, d) => setLayout(d.value)}>
                  <Radio value="sample" label="Typical columns guessed from the name, plus a timeline" />
                  <Radio value="blank" label="Just Name and Owner" />
                </RadioGroup>
              </Field>
              <Checkbox checked={addNav} onChange={(_, d) => setAddNav(!!d.checked)} label="Add to the navigation" />
              <Text size={200} className={s.muted}>
                The table exists only in the mockup and is marked "New (to be created)" in the design document. Nothing is created in Dataverse.
              </Text>
            </DialogContent>
            <DialogActions>
              <Button appearance="secondary" onClick={onClose}>Cancel</Button>
              <Button appearance="primary" type="submit" disabled={!name || !!clash}>Create</Button>
            </DialogActions>
          </DialogBody>
        </form>
      </DialogSurface>
    </Dialog>
  );
}
