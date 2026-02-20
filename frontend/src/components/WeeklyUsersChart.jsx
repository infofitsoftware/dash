import React from 'react'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts'
import ChartWrapper from './ChartWrapper'
import { getChartColor, formatTooltipValue } from '../utils/chartUtils'
import './ChartCard.css'

function WeeklyUsersChart({ data, loading = false, month = null }) {
  // Use the month from the API (reflects the actual data) or fall back to current month
  const displayMonth = month || new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' })

  if (!data || data.length === 0) {
    return (
      <ChartWrapper
        title={`New Users - ${displayMonth}`}
        empty={true}
        emptyMessage="No new users this month yet."
        loading={loading}
        chartType="bar"
        dataPoints={0}
      />
    )
  }

  // Dynamically handle up to 5 weeks (months with 29-31 days produce week 5 via CEIL(day/7.0))
  const maxWeek = Math.max(...data.map(d => d.weekNumber), 4)
  const weeks = Array.from({ length: maxWeek }, (_, i) => i + 1)
  const fullData = weeks.map(weekNum => {
    const existingWeek = data.find(d => d.weekNumber === weekNum)
    return existingWeek || { weekNumber: weekNum, weekLabel: `Week ${weekNum}`, newUsers: 0 }
  })

  const dataSummary = {
    total: fullData.reduce((sum, d) => sum + (d.newUsers || 0), 0),
    max: Math.max(...fullData.map(d => d.newUsers || 0)),
    min: Math.min(...fullData.map(d => d.newUsers || 0)),
    count: fullData.length
  }

  return (
    <ChartWrapper
      title={`New Users - ${displayMonth}`}
      tooltip="New users joining each week of the current month. Resets at the start of each month."
      loading={loading}
      chartType="bar"
      dataPoints={fullData.length}
      dataSummary={dataSummary}
    >
      <ResponsiveContainer width="100%" height={280}>
        <BarChart 
          data={fullData} 
          barCategoryGap="20%"
          aria-label={`New Users chart for ${displayMonth}`}
        >
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="weekLabel"
            tick={{ fill: 'var(--chart-axis-font-color)', fontSize: 12 }}
            axisLine={{ stroke: 'var(--chart-axis-color)' }}
          />
          <YAxis
            tick={{ fill: 'var(--chart-axis-font-color)', fontSize: 12 }}
            axisLine={{ stroke: 'var(--chart-axis-color)' }}
            allowDecimals={false}
          />
          <Tooltip
            formatter={(value) => [
              formatTooltipValue(value, 'number'),
              'New Users'
            ]}
            labelFormatter={(label) => label}
            contentStyle={{
              backgroundColor: 'var(--chart-tooltip-bg)',
              border: '1px solid var(--chart-tooltip-border)',
              borderRadius: 'var(--chart-tooltip-radius)',
              boxShadow: 'var(--chart-tooltip-shadow)'
            }}
          />
          <Bar dataKey="newUsers" name="New Users" radius={[6, 6, 0, 0]}>
            {fullData.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={getChartColor(index)} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartWrapper>
  )
}

export default WeeklyUsersChart
