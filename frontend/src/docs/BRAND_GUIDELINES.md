# Brand Guidelines

## BVS Dashboard - Brand Identity

### Brand Colors

#### Primary Brand Color
- **Primary Accent**: `#4A90A4` (Teal Blue)
  - Use for: Primary actions, links, accents, brand elements
  - RGB: 74, 144, 164
  - HSL: 195°, 38%, 47%

#### Secondary Brand Colors
- **Secondary Accent**: `#2E7D8F` (Darker Teal)
- **Success**: `#10B981` (Green)
- **Warning**: `#F59E0B` (Orange)
- **Danger**: `#EF4444` (Red)
- **Info**: `#3B82F6` (Blue)

#### Neutral Palette
- **Background Primary**: `#FFFFFF`
- **Background Secondary**: `#F8FAFC`
- **Background Tertiary**: `#F1F5F9`
- **Text Primary**: `#0F172A`
- **Text Secondary**: `#475569`
- **Text Muted**: `#94A3B8`
- **Border**: `#E2E8F0`

### Typography

#### Font Family
- **Primary**: Inter (Google Fonts)
- **Fallback**: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', sans-serif
- **Monospace**: 'JetBrains Mono', 'Fira Code', 'Consolas', monospace

#### Font Scale (8px base)
- **XS**: 8px (0.5rem)
- **SM**: 10px (0.625rem)
- **Base**: 12px (0.75rem)
- **MD**: 14px (0.875rem)
- **LG**: 16px (1rem)
- **XL**: 20px (1.25rem)
- **2XL**: 24px (1.5rem)
- **3XL**: 32px (2rem)
- **4XL**: 40px (2.5rem)

#### Font Weights
- **Normal**: 400
- **Medium**: 500
- **Semibold**: 600
- **Bold**: 700

### Logo Usage

#### Logo Placement
- **Sidebar**: Top-left, 48x48px icon with text
- **Footer**: 48x48px icon with full branding
- **Favicon**: 32x32px, 16x16px variants

#### Logo Colors
- **Light Background**: Full color gradient (`#4A90A4` to `#5BA3B8`)
- **Dark Background**: White or light variant
- **Monochrome**: Use brand primary color

#### Logo Sizing
- **Minimum Size**: 24x24px
- **Recommended**: 48x48px
- **Large Display**: 80x80px

### Spacing System

Based on 8px grid system:
- **1**: 4px (0.25rem)
- **2**: 8px (0.5rem)
- **3**: 12px (0.75rem)
- **4**: 16px (1rem)
- **5**: 24px (1.5rem)
- **6**: 32px (2rem)
- **7**: 48px (3rem)
- **8**: 64px (4rem)

### Border Radius

- **Small**: 6px
- **Medium**: 10px
- **Large**: 16px
- **XL**: 24px

### Shadows

- **Small**: `0 1px 2px rgba(0, 0, 0, 0.05)`
- **Medium**: `0 4px 8px rgba(0, 0, 0, 0.08)`
- **Large**: `0 8px 32px rgba(0, 0, 0, 0.12)`

### Brand Voice

#### Tone
- Professional
- Clear and concise
- Data-driven
- Trustworthy
- Healthcare-focused

#### Language Guidelines
- Use active voice
- Be specific with metrics
- Avoid jargon when possible
- Prioritize clarity over cleverness
- Use healthcare-appropriate terminology

### Iconography

#### Icon Style
- **Line Weight**: 2px
- **Style**: Outlined, minimal
- **Size**: 16px, 20px, 24px standard sizes
- **Color**: Inherit from parent or use brand colors

### Animation Principles

#### Timing
- **Fast**: 150ms
- **Normal**: 250ms
- **Slow**: 350ms

#### Easing
- **Default**: `cubic-bezier(0.4, 0, 0.2, 1)`
- **Ease Out**: `cubic-bezier(0, 0, 0.2, 1)`
- **Ease In**: `cubic-bezier(0.4, 0, 1, 1)`

### Accessibility Standards

#### Color Contrast
- **Normal Text**: Minimum 4.5:1
- **Large Text**: Minimum 3:1
- **UI Components**: Minimum 3:1

#### Focus Indicators
- **Outline**: 2px solid brand primary
- **Offset**: 2px

### Usage Examples

#### Do's
✅ Use brand colors consistently
✅ Maintain proper spacing
✅ Follow typography scale
✅ Use appropriate icon sizes
✅ Ensure accessibility compliance

#### Don'ts
❌ Don't modify brand colors
❌ Don't use custom fonts
❌ Don't break spacing system
❌ Don't use low contrast colors
❌ Don't skip accessibility features

### Brand Assets

#### Required Assets
- Logo (SVG, PNG)
- Favicon (multiple sizes)
- App Icons (iOS, Android)
- Social Media Images (OG, Twitter)

#### File Formats
- **Vector**: SVG (preferred)
- **Raster**: PNG (with transparency)
- **Icons**: SVG or icon font

### Implementation

All brand elements are implemented using CSS custom properties defined in:
- `frontend/src/styles/colors.css` - Color system
- `frontend/src/index.css` - Typography and design tokens
- `frontend/src/styles/components.css` - Component styling

### Version

**Brand Guidelines Version**: 1.0.0
**Last Updated**: 2024
