/**
 * Chart Utilities
 * Functions for chart export, color management, and accessibility
 */

/**
 * Consistent chart color palette
 * Matches the CSS variables in charts.css
 */
export const CHART_COLORS = [
  '#4A90A4', // Primary - matches brand
  '#3B82F6', // Info/Blue
  '#10B981', // Success/Green
  '#F59E0B', // Warning/Orange
  '#EF4444', // Danger/Red
  '#8B5CF6', // Purple
  '#14B8A6', // Teal
  '#EC4899', // Pink
  '#6366F1', // Indigo
  '#06B6D4', // Cyan
  '#F43F5E', // Rose
  '#64748B', // Slate
  '#6B7280', // Gray
]

/**
 * Get color by index (cycles through palette)
 */
export function getChartColor(index) {
  return CHART_COLORS[index % CHART_COLORS.length]
}

/**
 * Export chart as PNG
 * @param {HTMLElement} chartElement - The chart container element
 * @param {string} filename - Output filename
 */
export async function exportChartAsPNG(chartElement, filename = 'chart.png') {
  try {
    // Dynamic import to avoid breaking if package is not installed
    let html2canvas
    try {
      html2canvas = (await import('html2canvas')).default
    } catch (importError) {
      console.error('html2canvas not found. Please install it: npm install html2canvas')
      alert('Chart export requires html2canvas package. Please install it: npm install html2canvas')
      return
    }

    const canvas = await html2canvas(chartElement, {
      backgroundColor: '#ffffff',
      scale: 2,
      logging: false,
      useCORS: true,
    })
    
    canvas.toBlob((blob) => {
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
    }, 'image/png')
  } catch (error) {
    console.error('Error exporting chart as PNG:', error)
    alert('Failed to export chart as PNG. Please check the console for details.')
  }
}

/**
 * Export chart as SVG
 * @param {HTMLElement} chartElement - The chart container element (should contain SVG)
 * @param {string} filename - Output filename
 */
export function exportChartAsSVG(chartElement, filename = 'chart.svg') {
  try {
    const svgElement = chartElement.querySelector('svg')
    if (!svgElement) {
      throw new Error('No SVG element found in chart')
    }

    // Clone the SVG to avoid modifying the original
    const clonedSvg = svgElement.cloneNode(true)
    
    // Set background color if needed
    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect')
    rect.setAttribute('width', '100%')
    rect.setAttribute('height', '100%')
    rect.setAttribute('fill', '#ffffff')
    clonedSvg.insertBefore(rect, clonedSvg.firstChild)

    // Serialize SVG
    const serializer = new XMLSerializer()
    const svgString = serializer.serializeToString(clonedSvg)
    
    // Add XML declaration
    const svgBlob = new Blob(
      ['<?xml version="1.0" encoding="UTF-8"?>', svgString],
      { type: 'image/svg+xml;charset=utf-8' }
    )

    const url = URL.createObjectURL(svgBlob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  } catch (error) {
    console.error('Error exporting chart as SVG:', error)
    alert('Failed to export chart as SVG.')
  }
}

/**
 * Export chart as PDF
 * @param {HTMLElement} chartElement - The chart container element
 * @param {string} filename - Output filename
 * @param {string} title - Optional chart title
 */
export async function exportChartAsPDF(chartElement, filename = 'chart.pdf', title = '') {
  try {
    // Dynamic imports to avoid breaking if packages are not installed
    let html2canvas, jsPDF
    try {
      html2canvas = (await import('html2canvas')).default
    } catch (importError) {
      console.error('html2canvas not found. Please install it: npm install html2canvas')
      alert('Chart export requires html2canvas package. Please install it: npm install html2canvas')
      return
    }

    try {
      const jsPDFModule = await import('jspdf')
      jsPDF = jsPDFModule.jsPDF || jsPDFModule.default
    } catch (importError) {
      console.error('jspdf not found. Please install it: npm install jspdf')
      alert('PDF export requires jspdf package. Please install it: npm install jspdf')
      return
    }
    
    const canvas = await html2canvas(chartElement, {
      backgroundColor: '#ffffff',
      scale: 2,
      logging: false,
      useCORS: true,
    })

    const imgData = canvas.toDataURL('image/png')
    const pdf = new jsPDF({
      orientation: canvas.width > canvas.height ? 'landscape' : 'portrait',
      unit: 'px',
      format: [canvas.width, canvas.height],
    })

    if (title) {
      pdf.setFontSize(16)
      pdf.text(title, 20, 20)
      pdf.addImage(imgData, 'PNG', 0, 30, canvas.width, canvas.height)
    } else {
      pdf.addImage(imgData, 'PNG', 0, 0, canvas.width, canvas.height)
    }

    pdf.save(filename)
  } catch (error) {
    console.error('Error exporting chart as PDF:', error)
    alert('Failed to export chart as PDF. Please check the console for details.')
  }
}

/**
 * Export chart data as CSV
 * @param {Array} data - Chart data array
 * @param {Array} headers - Column headers
 * @param {string} filename - Output filename
 */
export function exportChartDataAsCSV(data, headers, filename = 'chart-data.csv') {
  if (!data || data.length === 0) {
    alert('No data to export')
    return
  }

  const headerLine = headers.map((h) => `"${String(h).replace(/"/g, '""')}"`).join(',')
  const rowLines = data.map((row) =>
    headers.map((header) => {
      const value = row[header] ?? ''
      const escaped = String(value).replace(/"/g, '""')
      return `"${escaped}"`
    }).join(',')
  )
  
  const csv = [headerLine, ...rowLines].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

/**
 * Format tooltip value with proper formatting
 * @param {number|string} value - Value to format
 * @param {string} format - Format type ('number', 'currency', 'percent', 'date')
 * @param {Object} options - Formatting options
 */
export function formatTooltipValue(value, format = 'number', options = {}) {
  if (value === null || value === undefined) return 'N/A'

  switch (format) {
    case 'currency':
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: options.currency || 'USD',
        ...options,
      }).format(value)
    
    case 'percent':
      return new Intl.NumberFormat('en-US', {
        style: 'percent',
        minimumFractionDigits: options.decimals || 1,
        maximumFractionDigits: options.decimals || 1,
        ...options,
      }).format(value / 100)
    
    case 'number':
      return new Intl.NumberFormat('en-US', {
        minimumFractionDigits: options.decimals || 0,
        maximumFractionDigits: options.decimals || 2,
        ...options,
      }).format(value)
    
    case 'date':
      return new Intl.DateTimeFormat('en-US', {
        ...options,
      }).format(new Date(value))
    
    default:
      return String(value)
  }
}

/**
 * Create accessible chart description
 * @param {string} title - Chart title
 * @param {string} description - Chart description
 * @param {Object} dataSummary - Summary of data (min, max, total, etc.)
 */
export function createChartDescription(title, description, dataSummary = {}) {
  const parts = [description]
  
  if (dataSummary.total !== undefined) {
    parts.push(`Total: ${dataSummary.total}`)
  }
  if (dataSummary.min !== undefined && dataSummary.max !== undefined) {
    parts.push(`Range: ${dataSummary.min} to ${dataSummary.max}`)
  }
  if (dataSummary.count !== undefined) {
    parts.push(`Data points: ${dataSummary.count}`)
  }

  return `${title}. ${parts.join('. ')}.`
}

/**
 * Generate ARIA label for chart
 * @param {string} title - Chart title
 * @param {string} chartType - Type of chart (bar, line, pie, etc.)
 * @param {number} dataPoints - Number of data points
 */
export function generateChartAriaLabel(title, chartType, dataPoints) {
  return `${title}, ${chartType} chart with ${dataPoints} data point${dataPoints !== 1 ? 's' : ''}`
}

/**
 * Handle keyboard navigation for charts
 * @param {KeyboardEvent} event - Keyboard event
 * @param {HTMLElement} chartElement - Chart container element
 */
export function handleChartKeyboardNavigation(event, chartElement) {
  const { key } = event
  
  // Find all interactive chart elements
  const interactiveElements = chartElement.querySelectorAll(
    '.recharts-bar-rectangle, .recharts-line-dot, .recharts-pie-sector, .recharts-legend-item'
  )

  if (interactiveElements.length === 0) return

  const currentIndex = Array.from(interactiveElements).findIndex(
    (el) => el === document.activeElement || el.classList.contains('chart-data-point-selected')
  )

  let nextIndex = currentIndex

  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
      nextIndex = (currentIndex + 1) % interactiveElements.length
      break
    case 'ArrowLeft':
    case 'ArrowUp':
      nextIndex = currentIndex <= 0 ? interactiveElements.length - 1 : currentIndex - 1
      break
    case 'Home':
      nextIndex = 0
      break
    case 'End':
      nextIndex = interactiveElements.length - 1
      break
    case 'Enter':
    case ' ':
      if (currentIndex >= 0) {
        interactiveElements[currentIndex].click()
      }
      return
    default:
      return
  }

  if (nextIndex >= 0 && nextIndex < interactiveElements.length) {
    event.preventDefault()
    interactiveElements[nextIndex].focus()
    interactiveElements[nextIndex].classList.add('chart-data-point-selected')
    
    // Remove selection from previous element
    if (currentIndex >= 0) {
      interactiveElements[currentIndex].classList.remove('chart-data-point-selected')
    }
  }
}
