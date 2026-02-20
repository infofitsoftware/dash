# Component Documentation

## BVS Dashboard - Component API Reference

This document provides comprehensive documentation for all components in the BVS Dashboard design system, including props, usage examples, and best practices.

---

## Table of Contents

1. [Layout Components](#layout-components)
2. [Data Display Components](#data-display-components)
3. [Navigation Components](#navigation-components)
4. [Form Components](#form-components)
5. [Feedback Components](#feedback-components)
6. [Overlay Components](#overlay-components)

---

## Layout Components

### Sidebar

Navigation sidebar component with collapsible functionality.

**Props:**
- `activeSection` (string, required): Currently active section ID
- `onSectionChange` (function, required): Callback when section changes

**Usage:**
```jsx
<Sidebar
  activeSection="dashboard"
  onSectionChange={(section) => setActiveSection(section)}
/>
```

**Features:**
- Collapsible sidebar
- Search functionality
- Keyboard navigation
- Mobile drawer support

---

### Header

Application header component with breadcrumbs and filters.

**Props:**
- `activeSection` (string, required): Currently active section
- `onSectionChange` (function): Callback for section changes
- `dateRange` (object): Date range filter object
- `monthRange` (object): Month range filter object
- `selectedTenant` (string): Selected tenant filter
- `showTenantFilter` (boolean): Show tenant filter
- `tenantRequired` (boolean): Tenant selection required

**Usage:**
```jsx
<Header
  activeSection="dashboard"
  dateRange={{ start: '2024-01-01', end: '2024-01-31' }}
  selectedTenant="all"
  showTenantFilter={true}
/>
```

---

### Footer

Application footer with brand information and links.

**Props:** None (static component)

**Usage:**
```jsx
<Footer />
```

---

## Data Display Components

### MetricCard

Displays a single metric with value, label, and optional change indicator.

**Props:**
- `metric` (object, required): Metric data object
  - `label` (string): Metric label
  - `value` (number|string): Metric value
  - `unit` (string, optional): Unit suffix
  - `change` (number, optional): Change percentage
  - `trend` (string, optional): 'up' | 'down' | 'neutral'
  - `helper` (string, optional): Tooltip text
  - `precision` (number, optional): Decimal precision

**Usage:**
```jsx
<MetricCard
  metric={{
    label: 'Total Sessions',
    value: 1234,
    unit: 'sessions',
    change: 12.5,
    trend: 'up',
    helper: 'Total number of sessions in the selected period'
  }}
/>
```

---

### DataTable

Displays tabular data with sorting and export functionality.

**Props:**
- `data` (array, required): Array of data objects
- `columns` (array, required): Column definitions
  - `key` (string): Data key
  - `header` (string): Column header
  - `format` (function, optional): Custom formatter
- `title` (string, optional): Table title
- `loading` (boolean, optional): Loading state

**Usage:**
```jsx
<DataTable
  data={users}
  columns={[
    { key: 'name', header: 'Name' },
    { key: 'email', header: 'Email' },
    { key: 'role', header: 'Role' }
  ]}
  title="User List"
/>
```

---

### ProgressBar

Displays progress as a percentage bar.

**Props:**
- `value` (number, required): Progress value (0-100)
- `label` (string, optional): Progress label
- `showValue` (boolean, optional): Show percentage value
- `variant` (string, optional): 'default' | 'success' | 'warning' | 'danger'

**Usage:**
```jsx
<ProgressBar
  value={75}
  label="Upload Progress"
  showValue={true}
  variant="success"
/>
```

---

## Navigation Components

### Breadcrumbs

Displays breadcrumb navigation trail.

**Props:**
- `items` (array, required): Array of breadcrumb items
  - `label` (string): Breadcrumb label
  - `href` (string, optional): Link URL
  - `active` (boolean, optional): Active state

**Usage:**
```jsx
<Breadcrumbs
  items={[
    { label: 'Home', href: '/' },
    { label: 'Dashboard', href: '/dashboard' },
    { label: 'Reports', active: true }
  ]}
/>
```

---

### FilterBar

Filter bar component with multiple filter options.

**Props:**
- `filters` (array, required): Filter definitions
- `activeFilters` (object, required): Current filter values
- `onFilterChange` (function, required): Filter change callback
- `loading` (boolean, optional): Loading state

**Usage:**
```jsx
<FilterBar
  filters={filterDefinitions}
  activeFilters={{
    dateRange: { start: '2024-01-01', end: '2024-01-31' },
    tenant: 'all'
  }}
  onFilterChange={(filters) => setFilters(filters)}
/>
```

---

### FilterDropdown

Dropdown filter component with search functionality.

**Props:**
- `label` (string, required): Filter label
- `options` (array, required): Filter options
- `value` (any, optional): Selected value
- `onChange` (function, required): Change callback
- `showSearch` (boolean, optional): Enable search
- `formatOption` (function, optional): Custom option formatter
- `clearLabel` (string, optional): Clear option label

**Usage:**
```jsx
<FilterDropdown
  label="Tenant"
  options={tenants}
  value={selectedTenant}
  onChange={(value) => setSelectedTenant(value)}
  showSearch={true}
/>
```

---

### FilterIndicator

Displays active filters with clear functionality.

**Props:**
- `dateRange` (object, optional): Active date range
- `monthRange` (object, optional): Active month range
- `location` (string, optional): Selected location/tenant
- `recordCount` (number, optional): Number of records
- `onClear` (function, optional): Clear filters callback

**Usage:**
```jsx
<FilterIndicator
  dateRange={{ start: '2024-01-01', end: '2024-01-31' }}
  location="Tenant A"
  recordCount={150}
  onClear={handleClearFilters}
/>
```

---

## Form Components

### DateRangePicker

Date range selection component with presets.

**Props:**
- `value` (object, optional): Selected date range `{ start, end }`
- `onChange` (function, required): Change callback
- `presets` (array, optional): Preset options
- `minDate` (string, optional): Minimum selectable date
- `maxDate` (string, optional): Maximum selectable date

**Usage:**
```jsx
<DateRangePicker
  value={{ start: '2024-01-01', end: '2024-01-31' }}
  onChange={(range) => setDateRange(range)}
/>
```

---

## Feedback Components

### LoadingSpinner

Loading spinner component.

**Props:**
- `size` (string, optional): 'sm' | 'md' | 'lg'
- `variant` (string, optional): 'default' | 'primary'
- `label` (string, optional): Loading label

**Usage:**
```jsx
<LoadingSpinner size="md" label="Loading data..." />
```

---

### SkeletonLoader

Skeleton loading placeholder.

**Props:**
- `type` (string, required): 'card' | 'chart' | 'table' | 'text'
- `count` (number, optional): Number of skeletons
- `width` (string, optional): Custom width
- `height` (string, optional): Custom height

**Usage:**
```jsx
<SkeletonLoader type="card" count={3} />
<SkeletonLoader type="chart" />
```

---

### EmptyState

Empty state component for when no data is available.

**Props:**
- `icon` (string|element, optional): Custom icon
- `title` (string, optional): Empty state title
- `message` (string, optional): Empty state message
- `variant` (string, optional): 'default' | 'noData' | 'noResults' | 'noAccess' | 'noConnection' | 'empty' | 'search' | 'filter'
- `actionLabel` (string, optional): Primary action label
- `onAction` (function, optional): Primary action callback
- `secondaryActionLabel` (string, optional): Secondary action label
- `onSecondaryAction` (function, optional): Secondary action callback
- `illustration` (element, optional): Custom illustration
- `size` (string, optional): 'sm' | 'md' | 'lg'

**Usage:**
```jsx
<EmptyState
  title="No Data Available"
  message="There is no data to display for the selected filters."
  variant="noData"
  actionLabel="Clear Filters"
  onAction={handleClearFilters}
/>
```

---

### ErrorState

Error state component for displaying errors.

**Props:**
- `error` (Error|string, optional): Error object or message
- `title` (string, optional): Error title
- `message` (string, optional): Error message
- `variant` (string, optional): 'error' | 'critical'
- `onRetry` (function, optional): Retry callback
- `onGoBack` (function, optional): Go back callback
- `onContactSupport` (function, optional): Contact support callback
- `showDetails` (boolean, optional): Show error details
- `size` (string, optional): 'sm' | 'md' | 'lg'

**Usage:**
```jsx
<ErrorState
  title="Error Loading Data"
  message="Failed to load data. Please try again."
  variant="error"
  onRetry={handleRetry}
/>
```

---

## Overlay Components

### Modal

Modal dialog component with focus management.

**Props:**
- `isOpen` (boolean, required): Modal open state
- `onClose` (function, required): Close callback
- `title` (string, required): Modal title
- `children` (node, required): Modal content
- `size` (string, optional): 'small' | 'medium' | 'large' | 'fullscreen'
- `footer` (node, optional): Footer content
- `closeOnOverlayClick` (boolean, optional): Close on overlay click
- `closeOnEscape` (boolean, optional): Close on Escape key
- `showCloseButton` (boolean, optional): Show close button

**Usage:**
```jsx
<Modal
  isOpen={isOpen}
  onClose={() => setIsOpen(false)}
  title="User Details"
  size="large"
>
  <div>Modal content</div>
</Modal>
```

**Features:**
- Focus trapping
- Body scroll lock
- Escape key support
- Overlay click to close
- Stacking support

---

### ErrorBoundary

Error boundary component for catching React errors.

**Props:**
- `children` (node, required): Child components
- `fallback` (function, optional): Custom fallback render
- `showDetails` (boolean, optional): Show error details
- `onError` (function, optional): Error callback

**Usage:**
```jsx
<ErrorBoundary
  showDetails={false}
  onError={(error, errorInfo) => {
    console.error('Error caught:', error, errorInfo)
  }}
>
  <App />
</ErrorBoundary>
```

---

## Component Best Practices

### ✅ Do's

1. **Use Semantic Props**: Use descriptive, semantic prop names
2. **Provide Defaults**: Set sensible default values for optional props
3. **Validate Props**: Use PropTypes or TypeScript for prop validation
4. **Handle Edge Cases**: Handle null/undefined values gracefully
5. **Accessibility**: Include ARIA attributes and keyboard support
6. **Documentation**: Document all props and usage examples

### ❌ Don'ts

1. **Don't Mutate Props**: Never mutate props directly
2. **Don't Skip Validation**: Always validate required props
3. **Don't Ignore Accessibility**: Always include accessibility features
4. **Don't Use Magic Values**: Use design tokens for styling
5. **Don't Create Duplicates**: Reuse existing components

---

## Resources

- [Design System](./DESIGN_SYSTEM.md)
- [Style Guide](./STYLE_GUIDE.md)
- [Accessibility Guidelines](./ACCESSIBILITY_GUIDELINES.md)

---

## Version

**Component Documentation Version**: 1.0.0  
**Last Updated**: 2024
