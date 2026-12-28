# Dynamics 365 Mockup for XrmToolBox

> **Design the app before you build it.** Sketch realistic Dynamics 365 forms, views, dashboards, ribbons and business process flows — and show them to stakeholders — without creating a single table or column in Dataverse.

**Install:** Power Platform ToolBox — search **Dynamics 365 Mockup** ([`@jyin191/d365-mockup`](https://www.npmjs.com/package/@jyin191/d365-mockup) on npm). XrmToolBox Tool Library listing is pending approval; the NuGet package is [`D365Mockup.XrmToolBox`](https://www.nuget.org/packages/D365Mockup.XrmToolBox). Works offline; a connection is only needed to import existing tables.

Design Dynamics 365 model-driven app **mockups and wireframes before committing to a solution**. Build and demonstrate realistic forms, views, dashboards, navigation, ribbons and business process flows without creating or changing tables, columns, apps or solutions in Dataverse.

It is designed for solution architects, functional consultants, business analysts, makers, product owners, UX designers and delivery teams to validate requirements, explore alternatives, gather feedback and communicate a proposed design before implementation.

![Icon](icon.png)

## Features

- **Forms**: tabs, sections, fields (text, choice, two options, lookup, date and more), header fields, business process flow, a Related tab, subgrids and a timeline. Click to edit, or drag and drop to rearrange.
- **Views and dashboards**: configure columns and sample rows, open a record from a view, and build chart and list dashboards.
- **App shell**: app name, site map areas and navigation, editable ribbons on forms, lists and dashboards, theme presets, an app logo and table icons.
- **Tables**: sketch new tables (mockup only) or import existing ones, including a chosen form, views and the BPF, from the connected environment.
- **Export**: PNG screenshots and a design document (Word, HTML or Markdown). Everything is stored as one JSON file you can save, reopen and edit directly.

![Dynamics 365 Mockup editor](https://raw.githubusercontent.com/jyin191/Dynamics365MockUp/main/pptb/screenshots/editor-dark.png)



## Install

Power Platform ToolBox — search **Dynamics 365 Mockup** ([`@jyin191/d365-mockup`](https://www.npmjs.com/package/@jyin191/d365-mockup) on npm). XrmToolBox Tool Library listing is pending approval; the NuGet package is [`D365Mockup.XrmToolBox`](https://www.nuget.org/packages/D365Mockup.XrmToolBox). The tool works without a connection; a connection is only needed to import tables.

Requires the Microsoft Edge WebView2 Runtime, which is preinstalled on Windows 10 and 11.

## Build from source

Prerequisites: Node.js 18 or later and the .NET SDK.

```powershell
cd src\web
npm install
npm run build
cd ..\MockupPlugin
dotnet pack -c Release   # writes artifacts\D365Mockup.XrmToolBox.<version>.nupkg
```

- `src/web` contains the React and Fluent UI app.
- `src/MockupPlugin` contains the XrmToolBox plugin that hosts the app in WebView2.

The NuGet package version comes from `<Version>` in `XrmMockup.csproj`, so bump it before each release.

## Power Platform ToolBox

The same web app also runs in [Power Platform ToolBox](https://www.powerplatformtoolbox.com) as the npm package `@jyin191/d365-mockup`. It is versioned independently of the NuGet package, using `version` in `pptb/package.json`.

```powershell
cd pptb
npm install
npm run build      # builds src/web into pptb/dist
cd dist
npx pptb-validate
npm publish --access public
```

`src/web/src/host/pptb.ts` adapts the app to the Power Platform ToolBox APIs, and `src/web/src/host/importer.ts` reads table metadata through the Dataverse Web API.

## License

[MIT](LICENSE)
