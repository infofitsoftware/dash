import React from 'react'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts'
import ChartWrapper from './ChartWrapper'
import { getChartColor, formatTooltipValue } from '../utils/chartUtils'
import './ChartCard.css'

function TimesChart({ data, loading = false }) {
  if (!data || data.length === 0) {
    return (
      <ChartWrapper
        title="Time Breakdown"
        empty={true}
        emptyMessage="No time data available to display."
        loading={loading}
        chartType="bar"
        dataPoints={0}
      />
    )
  }

  const dataSummary = {
    total: data.reduce((sum, d) => sum + (d.recording || 0) + (d.processing || 0) + (d.createdToSign || 0), 0),
    count: data.length
  }

  return (
    <ChartWrapper
      title="Time Breakdown"
      tooltip="Shows monthly counts for session lifecycle events (created, processed, updated)."
      loading={loading}
      chartType="bar"
      dataPoints={data.length}
      dataSummary={dataSummary}
    >
      <ResponsiveContainer width="100%" height={280}>
        <BarChart 
          data={data}
          aria-label="Time Breakdown chart showing monthly session lifecycle events"
        >
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis 
            dataKey="month" 
            tick={{ fill: 'var(--chart-axis-font-color)', fontSize: 12 }}
          />
          <YAxis 
            tick={{ fill: 'var(--chart-axis-font-color)', fontSize: 12 }}
            allowDecimals={false}
          />
          <Tooltip 
            formatter={(value, name) => [
              formatTooltipValue(value, 'number'),
              name
            ]}
            labelFormatter={(label) => `Month: ${label}`}
            contentStyle={{
              backgroundColor: 'var(--chart-tooltip-bg)',
              border: '1px solid var(--chart-tooltip-border)',
              borderRadius: 'var(--chart-tooltip-radius)',
              boxShadow: 'var(--chart-tooltip-shadow)'
            }}
          />
          <Legend 
            wrapperStyle={{ paddingTop: '16px' }}
            iconType="square"
          />
          <Bar 
            dataKey="recording" 
            stackId="a" 
            fill={getChartColor(0)} 
            name="Created"
            radius={[0, 0, 0, 0]}
          />
          <Bar 
            dataKey="processing" 
            stackId="a" 
            fill={getChartColor(1)} 
            name="Processed"
            radius={[0, 0, 0, 0]}
          />
          <Bar 
            dataKey="createdToSign" 
            stackId="a" 
            fill={getChartColor(2)} 
            name="Updated"
            radius={[6, 6, 0, 0]}
          />
        </BarChart>
      </ResponsiveContainer>
    </ChartWrapper>
  )
}

export default TimesChart

