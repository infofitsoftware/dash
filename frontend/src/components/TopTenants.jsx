import React from 'react'
import Card from './Card'
import SkeletonLoader from './SkeletonLoader'
import EmptyState from './EmptyState'
import './ChartCard.css'

// Rank badge colors for top 3
const getRankStyle = (rank) => {
  if (rank === 1) return { background: 'linear-gradient(135deg, #ffd700, #ffb700)', color: '#1a1a2e' }
  if (rank === 2) return { background: 'linear-gradient(135deg, #c0c0c0, #a8a8a8)', color: '#1a1a2e' }
  if (rank === 3) return { background: 'linear-gradient(135deg, #cd7f32, #b87333)', color: '#fff' }
  return { background: 'rgba(100, 116, 139, 0.3)', color: 'var(--color-text-secondary)' }
}

function TopTenants({ data, onViewData, loading = false }) {
  if (loading) {
    return <SkeletonLoader type="chart" />
  }

  return (
    <Card
      title="Top Tenants"
      subtitle="Ranked by total sessions"
      headerAction={
        onViewData && (
          <button className="view-data-btn" onClick={onViewData} title="View detailed data">
            View Data
          </button>
        )
      }
      empty={!data || data.length === 0}
      emptyState={
        <EmptyState
          icon=""
          title="No Tenant Data"
          message="There are no top tenants to display."
        />
      }
    >
      {data && data.length > 0 && (
        <div className="top-users-list">
          {data.map((tenant, index) => {
            const rank = index + 1
            const rankStyle = getRankStyle(rank)
            return (
              <div key={index} className="user-item">
                <div className="rank-badge" style={rankStyle}>
                  #{rank}
                </div>
                <div className="user-info">
                  <div className="user-name">{tenant.tenantId}</div>
                  <div className="user-stats">
                    <span>{tenant.totalScribes.toLocaleString()} sessions</span>
                    <span className="stat-divider">|</span>
                    <span>{tenant.totalTime}</span>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </Card>
  )
}

export default TopTenants
