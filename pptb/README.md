# Dynamics 365 Mockup

Design Dynamics 365 model-driven app **mockups and wireframes before committing to a solution**. Build and demonstrate realistic forms, views, dashboards, navigation, ribbons and business process flows without creating or changing tables, columns, apps or solutions in Dataverse.

It is designed for solution architects, functional consultants, business analysts, makers, product owners, UX designers and delivery teams to validate requirements, explore alternatives, gather feedback and communicate a proposed design before implementation.

![Dynamics 365 Mockup editor in the dark theme](https://raw.githubusercontent.com/jyin191/Dynamics365MockUp/main/pptb/screenshots/editor-dark.png)

## Features

- Forms with tabs, sections, header fields, subgrids, timeline and business process flow
- Views, dashboards, site map areas and related tables
- Editable command bar ribbons for forms, views and dashboards
- Customizable theme and icons
- Import an existing table (main form, views and business process flow) from the connected environment. Nothing is written to the environment.
- Export screenshots (PNG) and a design document (Word, HTML or Markdown)
- Save and open mockups as `.mockup.json` files

## Usage

1. Open the tool and start from the sample, or choose Add table, then Import from the environment.
2. Edit fields, views, ribbons and theme in the editor.
3. Export screenshots or a design document, or save the mockup file.

## Connection

The tool works without a connection. Only **Import from the environment** needs one. It reads read-only metadata: the table definition and columns, one main form, the views and the business process flow. Nothing is written to the environment.

## Theme

The editor follows the Power Platform ToolBox light or dark theme and updates when you change it. The mockup preview keeps the Dynamics 365 look.

The same tool is also available for XrmToolBox as the NuGet package `D365Mockup.XrmToolBox`.

## AI Assistance

Much of this tool's code was written with AI coding assistants (GitHub Copilot). The author reviews, tests and is responsible for the result.

## Source and issues

https://github.com/jyin191/Dynamics365MockUp

## License

MIT
