import type { FormSpecInput } from "../schema/spec";

export const accountForm: FormSpecInput = {
  entity: "account",
  entityDisplayName: "Account",
  title: "Contoso Ltd",
  subtitle: "Account",
  stages: ["Qualify", "Develop", "Propose", "Close"],
  headerFields: ["Annual Revenue (currency)", "Number of Employees", "Owner (lookup)", "Created On (date)"],
  tabs: [
    {
      name: "General",
      sections: [
        {
          name: "Account Information",
          columns: 2,
          fields: [
            "Account Name*",
            "Main Phone (phone)",
            "Email (email)",
            "Website (url)",
            "Parent Account (lookup)",
            "Primary Contact (lookup)",
            "Industry (choice)",
            "Account Rating (choice)",
          ],
        },
        {
          name: "Address",
          columns: 2,
          fields: ["Street 1", "City", "State/Province", "ZIP/Postal Code", "Country/Region (choice)", "Do Not Email (twoOptions)"],
        },
        { name: "Contacts", columns: 1, fields: ["Contacts (subgrid)"] },
        { name: "Timeline", columns: 1, fields: ["Timeline (timeline)"] },
      ],
    },
    {
      name: "Details",
      sections: [
        { name: "Description", columns: 1, fields: ["Description (multiline)"] },
        {
          name: "Financials",
          columns: 2,
          fields: ["Annual Revenue (currency)", "Credit Limit (currency)", "Payment Terms (choice)", "Credit Hold (twoOptions)"],
        },
      ],
    },
  ],
  views: [
    { name: "My Active Accounts", columns: ["Account Name", "Main Phone (phone)", "City", "Primary Contact (lookup)", "Industry (choice)"] },
    "Active Accounts",
  ],
  tables: [
    {
      entity: "contact",
      entityDisplayName: "Contact",
      title: "Alex Johnson",
      tabs: [
        {
          name: "Summary",
          sections: [
            {
              name: "Contact Information",
              columns: 2,
              fields: ["Full Name*", "Job Title", "Account Name (lookup)", "Email (email)", "Business Phone (phone)", "Mobile Phone (phone)"],
            },
            { name: "Timeline", columns: 1, fields: ["Timeline (timeline)"] },
          ],
        },
      ],
      views: [{ name: "Active Contacts", columns: ["Full Name", "Email (email)", "Business Phone (phone)", "Account Name (lookup)"] }],
    },
  ],
};
