# Keyboard Shortcuts

This document lists all keyboard shortcuts available in the BVS Dashboard application.

## Global Shortcuts

| Shortcut | Action | Description |
|----------|--------|-------------|
| `Tab` | Navigate forward | Move focus to the next interactive element |
| `Shift + Tab` | Navigate backward | Move focus to the previous interactive element |
| `Enter` / `Space` | Activate | Activate focused button or link |
| `Escape` | Close / Cancel | Close modals, dropdowns, or cancel actions |
| `Alt + M` | Toggle mobile menu | Open/close mobile navigation menu (mobile only) |

## Navigation Shortcuts

| Shortcut | Action | Description |
|----------|--------|-------------|
| `Alt + D` | Go to Dashboard | Navigate to main dashboard/overview |
| `Alt + A` | Go to Audit Trail | Navigate to audit trail section |
| `Alt + U` | Go to App Usage | Navigate to app usage section |
| `Alt + P` | Go to Practitioners | Navigate to practitioners section |
| `Alt + N` | Go to Pending Notes | Navigate to pending notes section |
| `Alt + W` | Go to Weekly Reports | Navigate to weekly reports section |

## Sidebar Navigation

| Shortcut | Action | Description |
|----------|--------|-------------|
| `Arrow Down` | Next item | Move to next navigation item |
| `Arrow Up` | Previous item | Move to previous navigation item |
| `Enter` / `Space` | Select | Activate selected navigation item |
| `Escape` | Clear search | Clear sidebar search (when search is focused) |

## Filter Controls

| Shortcut | Action | Description |
|----------|--------|-------------|
| `Alt + F` | Focus filters | Move focus to filter controls |
| `Alt + C` | Clear filters | Clear all active filters |

## Table Navigation

| Shortcut | Action | Description |
|----------|--------|-------------|
| `Arrow Right` | Next cell | Move to next table cell (when table is focused) |
| `Arrow Left` | Previous cell | Move to previous table cell |
| `Arrow Down` | Next row | Move to next table row |
| `Arrow Up` | Previous row | Move to previous table row |
| `Home` | First cell | Move to first cell in current row |
| `End` | Last cell | Move to last cell in current row |
| `Ctrl + Home` | First row | Move to first row |
| `Ctrl + End` | Last row | Move to last row |

## Data Actions

| Shortcut | Action | Description |
|----------|--------|-------------|
| `Alt + E` | Export CSV | Export current table data to CSV |
| `Alt + R` | Refresh | Refresh current data |

## Modal/Dialog Shortcuts

| Shortcut | Action | Description |
|----------|--------|-------------|
| `Escape` | Close modal | Close the currently open modal |
| `Tab` | Next element | Move to next focusable element (focus trapped) |
| `Shift + Tab` | Previous element | Move to previous focusable element |

## Search Shortcuts

| Shortcut | Action | Description |
|----------|--------|-------------|
| `Ctrl + K` / `Cmd + K` | Focus search | Focus the sidebar search input |
| `Escape` | Clear search | Clear search input and remove focus |

## Accessibility Notes

- All shortcuts use `Alt` as the modifier key to avoid conflicts with browser shortcuts
- Shortcuts are not case-sensitive
- Some shortcuts may be disabled when focus is in input fields to prevent conflicts
- Screen reader users can navigate using standard screen reader commands
- Keyboard navigation is fully supported throughout the application

## Browser Compatibility

- All shortcuts work in modern browsers (Chrome, Firefox, Safari, Edge)
- Mac users should use `Cmd` instead of `Ctrl` where applicable
- Some shortcuts may vary slightly on different operating systems

## Customization

Keyboard shortcuts can be customized by modifying the `createKeyboardShortcuts` function in `frontend/src/utils/a11y.js`.
