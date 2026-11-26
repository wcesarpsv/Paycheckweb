# PaycheckRB visual system

## References

- The supplied Deel image uses a vertical sidebar, compact operational cards and horizontal comparisons. PaycheckRB uses those patterns for its workspace navigation and employee ranking. [Deel](https://www.deel.com/)
- The supplied BusyBusy image shows costs and hours in dense cards over a dark workspace. PaycheckRB uses a navy rail, an optional dark theme and separate project cost summaries. [BusyBusy](https://busybusy.com/)
- The supplied Gusto image shows a compact payroll table and clearly distinguished form actions. PaycheckRB uses quiet table headers, readable numeric columns and a primary action for entry submission. [Gusto](https://gusto.com/)
- ClockShark organizes its public product around time tracking and job workflows. PaycheckRB keeps attendance in Time Entries. [ClockShark](https://www.clockshark.com/)
- The QuickBooks Canada public site emphasizes financial reporting and payroll. PaycheckRB groups export, date filters and financial history in Reports. [QuickBooks Canada](https://quickbooks.intuit.com/ca/)

These are design references. The application uses original layout decisions and retains its own naming, components and data.

## Implementation

Navy `#111f32` anchors the sidebar. The light canvas uses slate `#edf2f6`, with white cards and ink `#132337`. Emerald `#08785c` marks primary actions, with lighter emerald chart colors and status surfaces. Dark mode uses `#111b2a` on the canvas and `#19283a` on cards. All values are PaycheckRB design tokens.

The font stack uses Inter when installed, followed by system sans-serif. Cards use 13px radii, controls use 8px radii and numeric reports use tabular figures. The sidebar collapses to an icon rail on desktop and opens as a drawer on smaller screens. The header keeps the language and theme controls visible.

The dashboard leads with period controls and six indicators, followed by the payroll trend, employee and site comparisons, and recent entries. Tables scroll independently on narrow screens. No reference imagery is reproduced. The chart data comes from the authenticated payroll endpoints in the application.
