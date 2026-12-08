using System;
using System.Collections.Generic;
using System.Linq;
using System.Xml.Linq;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Messages;
using Microsoft.Xrm.Sdk.Metadata;
using Microsoft.Xrm.Sdk.Query;
using Newtonsoft.Json.Linq;

namespace XrmMockup
{
    // Reads table metadata, a main form, views and the business process flow, and turns them into the web app's spec.
    internal static class MetadataImporter
    {
        public static JArray ListEntities(IOrganizationService svc)
        {
            var resp = (RetrieveAllEntitiesResponse)svc.Execute(new RetrieveAllEntitiesRequest
            {
                EntityFilters = EntityFilters.Entity,
                RetrieveAsIfPublished = false,
            });
            return new JArray(resp.EntityMetadata
                .Where(e => e.IsIntersect != true && e.IsValidForAdvancedFind == true && e.DisplayName?.UserLocalizedLabel != null)
                .OrderBy(e => e.DisplayName.UserLocalizedLabel.Label)
                .Select(e => new JObject
                {
                    ["logicalName"] = e.LogicalName,
                    ["displayName"] = e.DisplayName.UserLocalizedLabel.Label,
                }));
        }

        public sealed class ImportResult
        {
            public JObject Spec;
            public string Summary;
        }

        private const string SubgridClass = "E7A81278-8635-4D9E-8D4D-59480B391C5B";
        private const string TimelineClass = "06375649-C143-495E-A496-C962E5B4488E";

        // Active main forms, default first.
        public static JArray ListForms(IOrganizationService svc, string logicalName)
        {
            var q = new QueryExpression("systemform") { ColumnSet = new ColumnSet("formid", "name", "isdefault", "description") };
            q.Criteria.AddCondition("objecttypecode", ConditionOperator.Equal, logicalName);
            q.Criteria.AddCondition("type", ConditionOperator.Equal, 2);
            q.Criteria.AddCondition("formactivationstate", ConditionOperator.Equal, 1);
            q.AddOrder("isdefault", OrderType.Descending);
            q.AddOrder("name", OrderType.Ascending);
            return new JArray(svc.RetrieveMultiple(q).Entities.Select(e => new JObject
            {
                ["id"] = e.Id.ToString(),
                ["name"] = e.GetAttributeValue<string>("name"),
                ["isDefault"] = e.GetAttributeValue<bool>("isdefault"),
                ["description"] = e.GetAttributeValue<string>("description"),
            }));
        }

        // Caches table metadata, since subgrids and views need other tables' column names.
        private sealed class Ctx
        {
            public IOrganizationService Svc;
            private readonly Dictionary<string, EntityMetadata> _meta = new Dictionary<string, EntityMetadata>();

            public EntityMetadata Meta(string logicalName)
            {
                if (!_meta.TryGetValue(logicalName, out var m))
                {
                    m = ((RetrieveEntityResponse)Svc.Execute(new RetrieveEntityRequest
                    {
                        LogicalName = logicalName,
                        EntityFilters = EntityFilters.Entity | EntityFilters.Attributes,
                        RetrieveAsIfPublished = false,
                    })).EntityMetadata;
                    _meta[logicalName] = m;
                }
                return m;
            }

            public Dictionary<string, AttributeMetadata> Attrs(string logicalName) => Meta(logicalName).Attributes
                .Where(a => a.AttributeOf == null && a.DisplayName?.UserLocalizedLabel != null)
                .ToDictionary(a => a.LogicalName, a => a);
        }

        public static ImportResult BuildSpec(IOrganizationService svc, string logicalName, Guid? formId)
        {
            var ctx = new Ctx { Svc = svc };
            var meta = ctx.Meta(logicalName);
            var attrs = ctx.Attrs(logicalName);
            var display = meta.DisplayName?.UserLocalizedLabel?.Label ?? logicalName;
            var spec = new JObject
            {
                ["entity"] = logicalName,
                ["entityDisplayName"] = display,
            };
            var plural = meta.DisplayCollectionName?.UserLocalizedLabel?.Label;
            if (!string.IsNullOrEmpty(plural)) spec["pluralName"] = plural;
            spec["status"] = "existing";
            spec["title"] = "Sample " + display;
            spec["subtitle"] = display;

            var notes = new List<string>();
            var form = GetForm(svc, logicalName, formId);
            var xml = form?.GetAttributeValue<string>("formxml");
            JArray tabs = null;
            if (!string.IsNullOrEmpty(xml))
            {
                var doc = XDocument.Parse(xml);
                tabs = BuildTabs(ctx, doc, attrs);
                var header = BuildHeader(doc, attrs, out var dropped);
                if (header.Count > 0) spec["headerFields"] = header;
                if (dropped > 0) notes.Add($"{dropped} header field(s) beyond the first 4 skipped");
            }
            if (tabs != null) notes.Insert(0, $"form \"{form.GetAttributeValue<string>("name")}\"");
            else notes.Insert(0, "no main form, so columns were listed");
            spec["tabs"] = tabs ?? BuildTabsFromAttributes(attrs);

            try
            {
                var views = BuildViews(ctx, logicalName, attrs);
                if (views.Count > 0) { spec["views"] = views; notes.Add($"{views.Count} view(s)"); }
            }
            catch (Exception ex) { notes.Add("views skipped: " + ex.Message); }

            try
            {
                var bpf = BuildBpf(svc, logicalName, attrs, out var processName);
                if (bpf.Count > 0)
                {
                    spec["processName"] = processName;
                    spec["stages"] = bpf;
                    notes.Add($"process \"{processName}\"");
                }
            }
            catch (Exception ex) { notes.Add("process skipped: " + ex.Message); }

            return new ImportResult { Spec = spec, Summary = $"Imported {display}: " + string.Join(", ", notes) };
        }

        private static Entity GetForm(IOrganizationService svc, string logicalName, Guid? formId)
        {
            var cols = new ColumnSet("formxml", "name");
            if (formId.HasValue) return svc.Retrieve("systemform", formId.Value, cols);
            var q = new QueryExpression("systemform") { ColumnSet = cols, TopCount = 1 };
            q.Criteria.AddCondition("objecttypecode", ConditionOperator.Equal, logicalName);
            q.Criteria.AddCondition("type", ConditionOperator.Equal, 2);
            q.Criteria.AddCondition("formactivationstate", ConditionOperator.Equal, 1);
            q.AddOrder("isdefault", OrderType.Descending);
            q.AddOrder("name", OrderType.Ascending);
            return svc.RetrieveMultiple(q).Entities.FirstOrDefault();
        }

        private static bool Hidden(XElement e) =>
            string.Equals((string)e.Attribute("visible"), "false", StringComparison.OrdinalIgnoreCase);

        private static string ClassId(XElement control) =>
            ((string)control.Attribute("classid") ?? "").Trim('{', '}').ToUpperInvariant();

        private static JArray BuildTabs(Ctx ctx, XDocument doc, Dictionary<string, AttributeMetadata> attrs)
        {
            var tabs = new JArray();
            foreach (var tab in doc.Descendants("tabs").Elements("tab").Where(t => !Hidden(t)))
            {
                var sections = new JArray();
                foreach (var sec in tab.Descendants("section").Where(s => !Hidden(s)))
                {
                    var fields = new JArray();
                    foreach (var cell in sec.Descendants("cell").Where(c => !Hidden(c)))
                    {
                        var control = cell.Element("control");
                        if (control == null) continue;
                        var field = ControlToField(ctx, control, Label(cell), attrs);
                        if (field != null) fields.Add(field);
                    }
                    if (fields.Count == 0) continue;
                    int cols = int.TryParse((string)sec.Attribute("columns"), out var c) ? c : 1;
                    sections.Add(new JObject
                    {
                        ["name"] = Label(sec) ?? "Section",
                        ["columns"] = Math.Max(1, Math.Min(3, cols)),
                        ["fields"] = fields,
                    });
                }
                if (sections.Count > 0)
                    tabs.Add(new JObject { ["name"] = Label(tab) ?? "General", ["sections"] = sections });
            }
            return tabs.Count > 0 ? tabs : null;
        }

        private static JObject ControlToField(Ctx ctx, XElement control, string cellLabel, Dictionary<string, AttributeMetadata> attrs)
        {
            var classId = ClassId(control);
            if (classId == TimelineClass)
                return new JObject { ["label"] = string.IsNullOrWhiteSpace(cellLabel) ? "Timeline" : cellLabel, ["type"] = "timeline" };
            if (classId == SubgridClass)
            {
                var p = control.Element("parameters");
                var target = p?.Element("TargetEntityType")?.Value;
                if (string.IsNullOrEmpty(target)) return null;
                string label = cellLabel;
                JArray columns = null;
                try
                {
                    if (string.IsNullOrWhiteSpace(label)) label = ctx.Meta(target).DisplayCollectionName?.UserLocalizedLabel?.Label;
                    if (Guid.TryParse(p.Element("ViewId")?.Value, out var viewId))
                        columns = ViewColumns(ctx, ctx.Svc.Retrieve("savedquery", viewId, new ColumnSet("layoutxml")).GetAttributeValue<string>("layoutxml"), target);
                }
                catch { /* a missing view or table only loses the column list */ }
                var f = new JObject { ["label"] = string.IsNullOrWhiteSpace(label) ? target : label, ["type"] = "subgrid" };
                if (columns != null && columns.Count > 0) f["options"] = columns;
                return f;
            }
            var name = (string)control.Attribute("datafieldname");
            return name != null && attrs.TryGetValue(name, out var attr) ? ToField(attr, cellLabel) : null;
        }

        // Up to 4 header fields (the mockup's limit, and what a header shows without overflow).
        private static JArray BuildHeader(XDocument doc, Dictionary<string, AttributeMetadata> attrs, out int dropped)
        {
            var fields = (doc.Root?.Element("header")?.Descendants("cell") ?? Enumerable.Empty<XElement>())
                .Where(c => !Hidden(c))
                .Select(c => new { cell = c, name = (string)c.Element("control")?.Attribute("datafieldname") })
                .Where(x => x.name != null && attrs.ContainsKey(x.name))
                .Select(x => ToField(attrs[x.name], Label(x.cell)))
                .ToList();
            dropped = Math.Max(0, fields.Count - 4);
            return new JArray(fields.Take(4));
        }

        // "Label (type)" for each column of a view layout; columns from linked tables are skipped.
        private static JArray ViewColumns(Ctx ctx, string layoutXml, string entity)
        {
            if (string.IsNullOrEmpty(layoutXml)) return null;
            var attrs = ctx.Attrs(entity);
            return new JArray(XDocument.Parse(layoutXml).Descendants("cell")
                .Select(c => (string)c.Attribute("name"))
                .Where(n => n != null && !n.Contains(".") && attrs.ContainsKey(n))
                .Select(n => $"{attrs[n].DisplayName.UserLocalizedLabel.Label} ({MapType(attrs[n])})"));
        }

        // Active public views, default first.
        private static JArray BuildViews(Ctx ctx, string logicalName, Dictionary<string, AttributeMetadata> attrs)
        {
            var q = new QueryExpression("savedquery") { ColumnSet = new ColumnSet("name", "layoutxml", "isdefault"), TopCount = 10 };
            q.Criteria.AddCondition("returnedtypecode", ConditionOperator.Equal, logicalName);
            q.Criteria.AddCondition("querytype", ConditionOperator.Equal, 0);
            q.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
            q.AddOrder("isdefault", OrderType.Descending);
            q.AddOrder("name", OrderType.Ascending);
            var views = new JArray();
            foreach (var v in ctx.Svc.RetrieveMultiple(q).Entities)
            {
                var view = new JObject { ["name"] = v.GetAttributeValue<string>("name") };
                var cols = ViewColumns(ctx, v.GetAttributeValue<string>("layoutxml"), logicalName);
                if (cols != null && cols.Count > 0) view["columns"] = cols;
                views.Add(view);
            }
            return views;
        }

        // The first activated business process flow for the table, with each stage's fields.
        private static JArray BuildBpf(IOrganizationService svc, string logicalName, Dictionary<string, AttributeMetadata> attrs, out string processName)
        {
            processName = null;
            var q = new QueryExpression("workflow") { ColumnSet = new ColumnSet("name", "clientdata"), TopCount = 1 };
            q.Criteria.AddCondition("category", ConditionOperator.Equal, 4);
            q.Criteria.AddCondition("primaryentity", ConditionOperator.Equal, logicalName);
            q.Criteria.AddCondition("type", ConditionOperator.Equal, 1);
            q.Criteria.AddCondition("statecode", ConditionOperator.Equal, 1);
            q.AddOrder("name", OrderType.Ascending);
            var wf = svc.RetrieveMultiple(q).Entities.FirstOrDefault();
            var stages = new JArray();
            var data = wf?.GetAttributeValue<string>("clientdata");
            if (string.IsNullOrEmpty(data)) return stages;
            processName = wf.GetAttributeValue<string>("name");
            CollectStages(JToken.Parse(data), null, stages, attrs);
            return stages;
        }

        // clientdata nests StageStep objects; fields are the ControlStep entries (with dataFieldName) below each stage.
        private static void CollectStages(JToken token, JObject stage, JArray stages, Dictionary<string, AttributeMetadata> attrs)
        {
            if (token is JArray arr) { foreach (var t in arr) CollectStages(t, stage, stages, attrs); return; }
            if (!(token is JObject o)) return;
            if (((string)o["__class"] ?? "").StartsWith("StageStep", StringComparison.Ordinal))
            {
                stage = new JObject { ["name"] = (string)o["description"] ?? "Stage", ["fields"] = new JArray() };
                stages.Add(stage);
            }
            else if (stage != null && o["dataFieldName"] is JValue v && v.Type == JTokenType.String)
            {
                var name = (string)v;
                var label = (string)o["controlDisplayName"];
                if (string.IsNullOrWhiteSpace(label)) label = attrs.TryGetValue(name, out var a) ? a.DisplayName.UserLocalizedLabel.Label : name;
                var fields = (JArray)stage["fields"];
                if (!fields.Any(f => (string)f == label)) fields.Add(label);
            }
            foreach (var p in o.Properties()) CollectStages(p.Value, stage, stages, attrs);
        }

        private static string Label(XElement e) =>
            (string)e.Element("labels")?.Elements("label").FirstOrDefault()?.Attribute("description");

        // No main form: show the first 24 non-system columns in one section.
        private static JArray BuildTabsFromAttributes(Dictionary<string, AttributeMetadata> attrs)
        {
            var fields = new JArray(attrs.Values
                .Where(a => a.IsValidForCreate == true && a.AttributeType != AttributeTypeCode.Virtual)
                .Where(a => a.IsPrimaryId != true)
                .OrderByDescending(a => a.IsPrimaryName == true)
                .ThenBy(a => a.DisplayName.UserLocalizedLabel.Label)
                .Take(24)
                .Select(a => ToField(a, null)));
            return new JArray(new JObject
            {
                ["name"] = "General",
                ["sections"] = new JArray(new JObject { ["name"] = "Details", ["columns"] = 2, ["fields"] = fields }),
            });
        }

        private static JObject ToField(AttributeMetadata a, string labelOverride)
        {
            var f = new JObject
            {
                ["label"] = string.IsNullOrWhiteSpace(labelOverride) ? a.DisplayName.UserLocalizedLabel.Label : labelOverride,
                ["type"] = MapType(a),
            };
            if (a.RequiredLevel?.Value == AttributeRequiredLevel.ApplicationRequired || a.IsPrimaryName == true) f["required"] = true;
            if (a.IsValidForUpdate == false) f["locked"] = true;

            var options = (a as EnumAttributeMetadata)?.OptionSet?.Options?.Select(o => o.Label?.UserLocalizedLabel?.Label).ToList();
            var two = (a as BooleanAttributeMetadata)?.OptionSet;
            if (two != null) options = new List<string> { two.TrueOption?.Label?.UserLocalizedLabel?.Label, two.FalseOption?.Label?.UserLocalizedLabel?.Label };
            options = options?.Where(o => !string.IsNullOrEmpty(o)).ToList();
            if (options != null && options.Count > 0) f["options"] = new JArray(options);
            return f;
        }

        private static string MapType(AttributeMetadata a)
        {
            switch (a.AttributeType)
            {
                case AttributeTypeCode.Memo: return "multiline";
                case AttributeTypeCode.Integer:
                case AttributeTypeCode.BigInt:
                case AttributeTypeCode.Double:
                case AttributeTypeCode.Decimal: return "number";
                case AttributeTypeCode.Money: return "currency";
                case AttributeTypeCode.DateTime:
                    return (a as DateTimeAttributeMetadata)?.Format == DateTimeFormat.DateOnly ? "date" : "datetime";
                case AttributeTypeCode.Picklist:
                case AttributeTypeCode.Status:
                case AttributeTypeCode.State: return "choice";
                case AttributeTypeCode.Virtual: return a is MultiSelectPicklistAttributeMetadata ? "choice" : "text";
                case AttributeTypeCode.Boolean: return "twoOptions";
                case AttributeTypeCode.Lookup:
                case AttributeTypeCode.Customer:
                case AttributeTypeCode.Owner: return "lookup";
                case AttributeTypeCode.String:
                    switch ((a as StringAttributeMetadata)?.Format)
                    {
                        case StringFormat.Email: return "email";
                        case StringFormat.Phone: return "phone";
                        case StringFormat.Url: return "url";
                        case StringFormat.TextArea: return "multiline";
                        default: return "text";
                    }
                default: return "text";
            }
        }
    }
}
