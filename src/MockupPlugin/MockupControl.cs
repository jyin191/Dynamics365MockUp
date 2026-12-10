using System;
using System.IO;
using System.Reflection;
using System.Windows.Forms;
using Microsoft.Web.WebView2.WinForms;
using Newtonsoft.Json.Linq;
using XrmToolBox.Extensibility;

namespace XrmMockup
{
    public class MockupControl : PluginControlBase
    {
        private const string HostName = "mockup.local";
        private const string DevUrl = "http://localhost:5173";
        private readonly WebView2 _web = new WebView2
        {
            Dock = DockStyle.Fill,
            DefaultBackgroundColor = System.Drawing.Color.FromArgb(245, 245, 245),
        };

        public MockupControl()
        {
            Controls.Add(_web);
            Load += async (s, e) => await InitWebAsync();
        }

        private async System.Threading.Tasks.Task InitWebAsync()
        {
            var pluginDir = Path.Combine(Path.GetDirectoryName(Assembly.GetExecutingAssembly().Location), "XrmMockup");
            try
            {
                Microsoft.Web.WebView2.Core.CoreWebView2Environment.SetLoaderDllFolderPath(
                    Path.Combine(pluginDir, "native", Environment.Is64BitProcess ? "x64" : "x86"));
            }
            catch (InvalidOperationException)
            {
                // The host or another plugin already used WebView2 in this process,
                // so the loader path is fixed; continue with the loader already in use.
            }

            // Per-plugin user data folder; the default location may not be writable.
            var userData = Path.Combine(Path.GetTempPath(), "XrmMockup.WebView2");
            var env = await Microsoft.Web.WebView2.Core.CoreWebView2Environment.CreateAsync(null, userData);
            await _web.EnsureCoreWebView2Async(env);

            _web.CoreWebView2.WebMessageReceived += (s, e) => OnWebMessage(e.WebMessageAsJson);

#if DEBUG
            _web.Source = new Uri(DevUrl);
#else
            var dir = Path.Combine(pluginDir, "web");
            _web.CoreWebView2.SetVirtualHostNameToFolderMapping(
                HostName, dir, Microsoft.Web.WebView2.Core.CoreWebView2HostResourceAccessKind.Allow);
            _web.Source = new Uri("https://" + HostName + "/index.html");
#endif
        }

        private void OnWebMessage(string json)
        {
            var msg = JObject.Parse(json);
            switch ((string)msg["type"])
            {
                case "ready":
                    SendHello();
                    break;
                case "savePng":
                    SavePng((string)msg["suggestedName"], (string)msg["dataUrl"]);
                    break;
                case "saveFile":
                    SaveFile((string)msg["suggestedName"], (string)msg["content"]);
                    break;
                case "ping":
                    Post(new JObject { ["type"] = "pong", ["payload"] = "pong: " + (string)msg["payload"] });
                    break;
                case "openSpec":
                    OpenSpec();
                    break;
                case "saveSpec":
                    SaveSpec((string)msg["suggestedName"], (string)msg["json"]);
                    break;
                case "listEntities":
                    ExecuteMethod(ListEntities);
                    break;
                case "listForms":
                    var formsOf = (string)msg["logicalName"];
                    ExecuteMethod(() => ListForms(formsOf));
                    break;
                case "loadEntity":
                    var logicalName = (string)msg["logicalName"];
                    var formId = Guid.TryParse((string)msg["formId"], out var id) ? id : (Guid?)null;
                    ExecuteMethod(() => LoadEntity(logicalName, formId));
                    break;
            }
        }

        private void ListEntities()
        {
            WorkAsync(new WorkAsyncInfo
            {
                Message = "Loading tables...",
                Work = (w, a) => a.Result = MetadataImporter.ListEntities(Service),
                PostWorkCallBack = a =>
                {
                    if (a.Error != null) PostError(a.Error.Message);
                    else Post(new JObject { ["type"] = "entities", ["items"] = (JArray)a.Result });
                },
            });
        }

        // Errors are returned with the reply rather than as "error", which would close the import dialog.
        private void ListForms(string logicalName)
        {
            WorkAsync(new WorkAsyncInfo
            {
                Message = "Loading forms...",
                Work = (w, a) => a.Result = MetadataImporter.ListForms(Service, logicalName),
                PostWorkCallBack = a => Post(new JObject
                {
                    ["type"] = "forms",
                    ["logicalName"] = logicalName,
                    ["items"] = a.Error == null ? (JArray)a.Result : new JArray(),
                    ["error"] = a.Error?.Message,
                }),
            });
        }

        private void LoadEntity(string logicalName, Guid? formId)
        {
            WorkAsync(new WorkAsyncInfo
            {
                Message = "Reading " + logicalName + "...",
                Work = (w, a) => a.Result = MetadataImporter.BuildSpec(Service, logicalName, formId),
                PostWorkCallBack = a =>
                {
                    if (a.Error != null) { PostError(a.Error.Message); return; }
                    var result = (MetadataImporter.ImportResult)a.Result;
                    Post(new JObject
                    {
                        ["type"] = "specLoaded",
                        ["fileName"] = null,
                        ["note"] = result.Summary,
                        ["imported"] = true,
                        ["json"] = result.Spec.ToString(),
                    });
                },
            });
        }

        private void PostError(string message) => Post(new JObject { ["type"] = "error", ["message"] = message });

        private const string SpecFilter = "Mockup spec (*.mockup.json)|*.mockup.json|JSON (*.json)|*.json";

        private void OpenSpec()
        {
            using (var dlg = new OpenFileDialog { Filter = SpecFilter, Title = "Open mockup spec" })
            {
                if (dlg.ShowDialog(this) != DialogResult.OK) return;
                Post(new JObject
                {
                    ["type"] = "specLoaded",
                    ["fileName"] = Path.GetFileName(dlg.FileName),
                    ["json"] = File.ReadAllText(dlg.FileName),
                });
            }
        }

        private void SaveSpec(string suggestedName, string json)
        {
            using (var dlg = new SaveFileDialog { Filter = SpecFilter, Title = "Save mockup spec", FileName = suggestedName })
            {
                if (dlg.ShowDialog(this) != DialogResult.OK) return;
                File.WriteAllText(dlg.FileName, json);
                Post(new JObject { ["type"] = "specSaved", ["fileName"] = Path.GetFileName(dlg.FileName) });
            }
        }

        private void SaveFile(string suggestedName, string content)
        {
            var ext = Path.GetExtension(suggestedName ?? "").ToLowerInvariant();
            var filter = ext == ".doc" ? "Word document (*.doc)|*.doc"
                : ext == ".md" ? "Markdown (*.md)|*.md"
                : ext == ".html" ? "HTML document (*.html)|*.html"
                : "All files (*.*)|*.*";
            using (var dlg = new SaveFileDialog { Filter = filter, Title = "Export document", FileName = suggestedName })
            {
                if (dlg.ShowDialog(this) != DialogResult.OK) return;
                File.WriteAllText(dlg.FileName, content ?? "", new System.Text.UTF8Encoding(false));
                Post(new JObject { ["type"] = "fileSaved", ["fileName"] = Path.GetFileName(dlg.FileName) });
            }
        }

        private void SavePng(string suggestedName, string dataUrl)
        {
            var comma = dataUrl?.IndexOf(',') ?? -1;
            if (comma < 0) { PostError("Screenshot data was empty."); return; }
            using (var dlg = new SaveFileDialog { Filter = "PNG image (*.png)|*.png", Title = "Export screenshot", FileName = suggestedName })
            {
                if (dlg.ShowDialog(this) != DialogResult.OK) return;
                File.WriteAllBytes(dlg.FileName, Convert.FromBase64String(dataUrl.Substring(comma + 1)));
                Post(new JObject { ["type"] = "pngSaved", ["fileName"] = Path.GetFileName(dlg.FileName) });
            }
        }

        private void SendHello()
        {
            var connection = ConnectionDetail?.ConnectionName;
            Post(new JObject { ["type"] = "hello", ["connection"] = connection, ["userName"] = null });
            if (Service == null) return;

            WorkAsync(new WorkAsyncInfo
            {
                Message = "Reading current user...",
                Work = (w, a) =>
                {
                    var who = (Microsoft.Crm.Sdk.Messages.WhoAmIResponse)Service.Execute(new Microsoft.Crm.Sdk.Messages.WhoAmIRequest());
                    var user = Service.Retrieve("systemuser", who.UserId, new Microsoft.Xrm.Sdk.Query.ColumnSet("fullname"));
                    a.Result = user.GetAttributeValue<string>("fullname");
                },
                PostWorkCallBack = a =>
                {
                    // A failed lookup is not worth an error message; the mockup keeps its default user.
                    if (a.Error == null && a.Result is string name && name.Length > 0)
                        Post(new JObject { ["type"] = "hello", ["connection"] = connection, ["userName"] = name });
                },
            });
        }

        private void Post(JObject message) => _web.CoreWebView2.PostWebMessageAsJson(message.ToString());

        public override void UpdateConnection(
            Microsoft.Xrm.Sdk.IOrganizationService newService,
            McTools.Xrm.Connection.ConnectionDetail detail,
            string actionName, object parameter)
        {
            base.UpdateConnection(newService, detail, actionName, parameter);
            if (_web.CoreWebView2 != null) SendHello();
        }
    }
}
