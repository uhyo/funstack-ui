export const GITHUB_URL = "https://github.com/uhyo/funstack-ui";
export const ISSUES_URL = `${GITHUB_URL}/issues`;

export type NavItem = {
  path: string;
  label: string;
  external?: boolean;
  /** Shown next to the label, e.g. "coming soon". */
  badge?: string;
  /** A sub-heading inside the section; consecutive items with the same group share it. */
  group?: string;
};

export type NavSection = {
  label: string;
  items: NavItem[];
};

export const conceptNavItems: NavItem[] = [
  { path: "/concepts/action-props", label: "Actions" },
  { path: "/concepts/action-errors", label: "Action errors" },
  { path: "/concepts/pending-and-optimistic", label: "Pending, optimistic, Suspense" },
  { path: "/concepts/transitions", label: "Transitions & ViewTransition" },
  { path: "/concepts/browser-owned-state", label: "Browser-owned state" },
  { path: "/concepts/server-components", label: "Server Components" },
  { path: "/concepts/event-log", label: "Event log" },
];

export const guideNavItems: NavItem[] = [
  { path: "/concepts/action-details", label: "Action details and types" },
  { path: "/concepts/render", label: "Replacing the element (render)" },
  { path: "/concepts/direction-and-locales", label: "Direction and locales" },
  { path: "/concepts/dates", label: "Dates and Temporal" },
  { path: "/concepts/experimental", label: "Experimental features" },
  { path: "/concepts/nextjs", label: "Next.js App Router" },
  { path: "/concepts/react-router", label: "React Router framework mode" },
  { path: "/concepts/content-security-policy", label: "Content Security Policy" },
  { path: "/concepts/ai-agents", label: "Using with AI agents" },
];

// Grouped by kind, so a reader looking for "a form control" or "an overlay" scans a few names.
export const componentNavItems: NavItem[] = [
  { path: "/components/button", label: "Button", group: "Buttons" },
  { path: "/components/exclusive-actions", label: "ExclusiveActions", group: "Buttons" },
  { path: "/components/toggle", label: "Toggle", group: "Buttons" },
  { path: "/components/toggle-group", label: "ToggleGroup", group: "Buttons" },
  { path: "/components/toolbar", label: "Toolbar", group: "Buttons" },
  { path: "/components/tabs", label: "Tabs", group: "Disclosure" },
  { path: "/components/accordion", label: "Accordion", group: "Disclosure" },
  { path: "/components/collapsible", label: "Collapsible", group: "Disclosure" },
  { path: "/components/navigation-menu", label: "NavigationMenu", group: "Disclosure" },
  { path: "/components/tooltip", label: "Tooltip", group: "Overlays" },
  { path: "/components/hover-card", label: "HoverCard", group: "Overlays" },
  { path: "/components/popover", label: "Popover", group: "Overlays" },
  { path: "/components/dialog", label: "Dialog", group: "Overlays" },
  { path: "/components/alert-dialog", label: "AlertDialog", group: "Overlays" },
  { path: "/components/drawer", label: "Drawer", group: "Overlays" },
  { path: "/components/menu", label: "Menu", group: "Overlays" },
  { path: "/components/context-menu", label: "Context menu (Menu)", group: "Overlays" },
  { path: "/components/menubar", label: "Menubar (Menu)", group: "Overlays" },
  { path: "/components/toast", label: "Toast", group: "Overlays" },
  { path: "/components/field", label: "Field and Form", group: "Forms" },
  { path: "/components/checkbox", label: "Checkbox", group: "Forms" },
  { path: "/components/checkbox-group", label: "CheckboxGroup", group: "Forms" },
  { path: "/components/radio-group", label: "RadioGroup", group: "Forms" },
  { path: "/components/switch", label: "Switch", group: "Forms" },
  { path: "/components/select", label: "Select", group: "Forms" },
  { path: "/components/combobox", label: "Combobox", group: "Forms" },
  { path: "/components/multi-select", label: "MultiSelect", group: "Forms" },
  { path: "/components/calendar", label: "Calendar", group: "Forms" },
  { path: "/components/date-field", label: "DateField", group: "Forms" },
  { path: "/components/date-picker", label: "DatePicker", group: "Forms" },
  { path: "/components/slider", label: "Slider", group: "Forms" },
  { path: "/components/number-field", label: "NumberField", group: "Forms" },
  { path: "/components/otp-field", label: "OTPField", group: "Forms" },
  { path: "/components/text-field", label: "TextField", group: "Forms" },
  { path: "/components/file-upload", label: "FileUpload", group: "Forms" },
  { path: "/components/listbox", label: "Listbox", group: "Collections" },
  { path: "/components/tag-group", label: "TagGroup", group: "Collections" },
  { path: "/components/tree", label: "Tree", group: "Collections" },
  { path: "/components/grid", label: "Grid", group: "Collections" },
  { path: "/components/progress", label: "Progress", group: "Output" },
  { path: "/components/meter", label: "Meter", group: "Output" },
  { path: "/components/avatar", label: "Avatar", group: "Output" },
  { path: "/components/separator", label: "Separator", group: "Layout" },
  { path: "/components/scroll-area", label: "Scroll areas (recipe)", group: "Layout" },
];

// Site-wide documentation navigation, rendered by the sidebar and the mobile menu.
export const docsNavSections: NavSection[] = [
  {
    label: "Introduction",
    items: [
      { path: "/why", label: "Why FUNSTACK UI" },
      { path: "/", label: "Overview" },
      { path: "/getting-started", label: "Getting started" },
    ],
  },
  { label: "Concepts", items: conceptNavItems },
  { label: "Guides", items: guideNavItems },
  { label: "Components", items: componentNavItems },
  {
    label: "Resources",
    items: [
      { path: "/roadmap", label: "Roadmap & changelog" },
      { path: GITHUB_URL, label: "GitHub", external: true },
    ],
  },
];
