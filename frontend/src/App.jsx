import React, { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react'
import axios from 'axios'
import { RequestCanceller, performanceMonitor } from './utils/performance'
import ErrorBoundary from './components/ErrorBoundary'



import Sidebar from './components/Sidebar'



import Header from './components/Header'



import SkipNavigation from './components/SkipNavigation'



import { skipNavigationLinks } from './utils/a11y'



import FilterIndicator from './components/FilterIndicator'



// ReportSection is now lazy loaded above



import MetricCard from './components/MetricCard'



// Lazy load heavy components for code splitting
const TopTenants = lazy(() => import('./components/TopTenants'))
const TopUsers = lazy(() => import('./components/TopUsers'))
const WeeklyUsersChart = lazy(() => import('./components/WeeklyUsersChart'))
const ReportSection = lazy(() => import('./components/ReportSection'))



import SkeletonLoader from './components/SkeletonLoader'



import EmptyState from './components/EmptyState'



import Modal from './components/Modal'



import DataTable from './components/DataTable'



import './App.css'
import { API_BASE_URL } from './config.js'
import { initScrollAnimations, cleanupScrollAnimations } from './utils/scrollAnimations'














// Helper to parse URL params into filter state



const parseUrlParams = () => {



  const params = new URLSearchParams(window.location.search)



  return {



    section: params.get('section') || 'dashboard',



    dateRange: params.get('start_date') && params.get('end_date')



      ? { start: params.get('start_date'), end: params.get('end_date') }



      : null,



    monthRange: params.get('start_month') && params.get('end_month')



      ? { start: params.get('start_month'), end: params.get('end_month') }



      : null,



    tenant: params.get('tenant') || null,



  }



}







// Helper to update URL with current filters



const updateUrlParams = (filters) => {



  const params = new URLSearchParams()



  if (filters.section && filters.section !== 'dashboard') {



    params.set('section', filters.section)



  }



  if (filters.dateRange) {



    params.set('start_date', filters.dateRange.start)



    params.set('end_date', filters.dateRange.end)



  }



  if (filters.monthRange) {



    params.set('start_month', filters.monthRange.start)



    params.set('end_month', filters.monthRange.end)



  }



  if (filters.tenant) params.set('tenant', filters.tenant)







  const newUrl = params.toString()



    ? `${window.location.pathname}?${params.toString()}`



    : window.location.pathname



  window.history.replaceState({}, '', newUrl)



}







// Cache TTL: 5 minutes (matches backend cache)



const CACHE_TTL_BY_SECTION = {
  'dashboard':      10 * 60 * 1000,  // 10 min — matches backend TTL_AGGREGATE
  'filter-options': 60 * 60 * 1000,  // 60 min — matches backend TTL_FILTER
  'audit':           2 * 60 * 1000,  // 2 min  — matches backend TTL_TABLE
  'practitioner':    2 * 60 * 1000,
  'unsigned':        2 * 60 * 1000,
  'app-usage':      10 * 60 * 1000,
  'weekly':         10 * 60 * 1000,
}
const DEFAULT_CACHE_TTL_MS = 5 * 60 * 1000







// Generate cache key from section + filters



const getCacheKey = (section, filters) => {



  return `${section}|${filters.dateRange?.start || ''}|${filters.dateRange?.end || ''}|${filters.monthRange?.start || ''}|${filters.monthRange?.end || ''}|${filters.tenant || ''}`



}







// Check if cache entry is valid (exists and not expired)



const isCacheValid = (cacheEntry, section = 'dashboard') => {



  if (!cacheEntry) return false



  const ttl = CACHE_TTL_BY_SECTION[section] ?? DEFAULT_CACHE_TTL_MS
  return (Date.now() - cacheEntry.timestamp) < ttl



}







const getDefaultDateRange = () => {
  const end = new Date()
  const start = new Date()
  start.setDate(start.getDate() - 7)
  return {
    start: start.toISOString().split('T')[0],
    end: end.toISOString().split('T')[0]
  }
}

function App() {



  // Initialize state from URL params



  const initialParams = parseUrlParams()







  const [activeSection, setActiveSection] = useState(initialParams.section)



  const [metrics, setMetrics] = useState([])



  const [topTenants, setTopTenants] = useState([])

  const [topUsers, setTopUsers] = useState([])

  const [weeklyUsers, setWeeklyUsers] = useState([])
  const [weeklyUsersMonth, setWeeklyUsersMonth] = useState(null)



  const [sectionData, setSectionData] = useState([])



  const [loading, setLoading] = useState(true)



  const [error, setError] = useState(null)  // Track error state



  const [lastRefreshed, setLastRefreshed] = useState(null)  // Track last refresh time



  const [athenaCostUsd, setAthenaCostUsd] = useState(0)



  const [athenaBytesScanned, setAthenaBytesScanned] = useState(0)



  const [athenaQueries, setAthenaQueries] = useState(0)



  const [dateRange, setDateRange] = useState(initialParams.dateRange || getDefaultDateRange())



  const [monthRange, setMonthRange] = useState(initialParams.monthRange)



  const [selectedTenant, setSelectedTenant] = useState(initialParams.tenant)



  const [modalOpen, setModalOpen] = useState(false)



  const [modalData, setModalData] = useState({ title: '', data: [], columns: [] })







  // Client-side cache to prevent redundant API calls on tab switches



  const dataCache = useRef(new Map())
  const requestCanceller = useRef(new RequestCanceller())
  
  // Initialize performance monitoring
  useEffect(() => {
    performanceMonitor.init()
    return () => {
      performanceMonitor.cleanup()
      requestCanceller.current.cancelAll()
    }
  }, [])



  const tenantRequired = activeSection !== 'dashboard'



  const tenantSelection = selectedTenant && selectedTenant.trim() ? selectedTenant.trim() : null



  const hasTenantSelection = Boolean(tenantSelection)



  const tenantLabel = tenantSelection === 'all' ? 'All Tenants' : tenantSelection







  // Update URL when filters change



  useEffect(() => {



    updateUrlParams({



      section: activeSection,



      dateRange,



      monthRange,



      tenant: selectedTenant,



    })



  }, [activeSection, dateRange, monthRange, selectedTenant])







  const fetchAthenaStats = useCallback(async () => {
    try {
      const res = await axios.get(`${API_BASE_URL}/api/athena-stats`)
      const s = res.data || {}
      setAthenaCostUsd(s.cost_usd ?? 0)
      setAthenaBytesScanned(s.bytes_scanned ?? 0)
      setAthenaQueries(s.queries ?? 0)
    } catch {
      // ignore - debug only
    }
  }, [])

  // Fetch cumulative stats on mount
  useEffect(() => { fetchAthenaStats() }, [])

  // Initialize scroll animations
  useEffect(() => {
    const observer = initScrollAnimations()
    return () => {
      cleanupScrollAnimations()
    }
  }, [])







  useEffect(() => {



    if (activeSection === 'dashboard') {



      fetchDashboardData(dateRange, monthRange, null, null, tenantSelection)



      return



    }







    if (!hasTenantSelection) {



      setSectionData([])



      setLastRefreshed(null)



      setLoading(false)



      setError(null)



      return



    }







    fetchSectionData(activeSection, dateRange, monthRange, null, null, tenantSelection)



  }, [activeSection, dateRange, monthRange, selectedTenant])







  const fetchDashboardData = async (dateRangeFilter = null, monthRangeFilter = null, _unused1 = null, _unused2 = null, tenant = null, forceRefresh = false) => {



    // Check cache first (unless forcing refresh)



    const cacheKey = getCacheKey('dashboard', {



      dateRange: dateRangeFilter,



      monthRange: monthRangeFilter,



      tenant



    })



    const cached = dataCache.current.get(cacheKey)








    if (!forceRefresh && isCacheValid(cached, 'dashboard')) {



      fetchAthenaStats()



      // Use cached data - no API call needed



      setMetrics(cached.metrics)
      setTopTenants(cached.topTenants)
      setTopUsers(cached.topUsers || [])
      setWeeklyUsers(cached.weeklyUsers)
      setWeeklyUsersMonth(cached.weeklyUsersMonth || null)



      setLastRefreshed(new Date(cached.timestamp))



      setLoading(false)



      setError(null)



      return



    }







    fetchAthenaStats()







    try {



      setLoading(true)



      setError(null)







      // Build query parameters for filters



      const params = new URLSearchParams()



      if (dateRangeFilter) {



        params.append('start_date', dateRangeFilter.start)



        params.append('end_date', dateRangeFilter.end)



      } else if (monthRangeFilter) {



        params.append('start_month', monthRangeFilter.start)



        params.append('end_month', monthRangeFilter.end)



      }



      if (tenant) {



        params.append('location', tenant)  // API uses 'location' parameter



      }







      const queryString = params.toString()



      const urlSuffix = queryString ? `?${queryString}` : ''







      // Consolidated overview + top users in parallel
      const [overviewRes, topUsersRes] = await Promise.all([
        axios.get(`${API_BASE_URL}/api/overview${urlSuffix}`),
        axios.get(`${API_BASE_URL}/api/top-users${urlSuffix}`)
      ])

      const metricsData = overviewRes.data?.metrics || []
      const topTenantsData = overviewRes.data?.topTenants || []
      const weeklyUsersData = overviewRes.data?.weeklyNewUsers || []
      const weeklyUsersMonth = overviewRes.data?.weeklyNewUsersMonth || null
      const topUsersData = topUsersRes.data || []



      const now = Date.now()







      // Store in cache



      dataCache.current.set(cacheKey, {
        metrics: metricsData,
        topTenants: topTenantsData,
        topUsers: topUsersData,
        weeklyUsers: weeklyUsersData,
        weeklyUsersMonth: weeklyUsersMonth,
        timestamp: now
      })





      setMetrics(metricsData)
      setTopTenants(topTenantsData)
      setTopUsers(topUsersData)
      setWeeklyUsers(weeklyUsersData)
      setWeeklyUsersMonth(weeklyUsersMonth)



      setLastRefreshed(new Date(now))



    } catch (err) {



      console.error('Error fetching dashboard data:', err)



      // Extract error message from API response



      const errorMessage = err.response?.data?.detail?.message || err.response?.data?.detail || err.message || 'Failed to load data'



      setError(errorMessage)



      // Set default values on error



      setMetrics([])
      setTopTenants([])
      setTopUsers([])
      setWeeklyUsers([])
      setWeeklyUsersMonth(null)



    } finally {



      setLoading(false)

      fetchAthenaStats()



    }



  }







  const handleClearFilter = (filterType) => {



    if (filterType === 'date') {



      setDateRange(getDefaultDateRange())



    } else if (filterType === 'month') {



      setMonthRange(null)



    } else if (filterType === 'tenant' || filterType === 'location') {



      handleTenantChange(null)



    } else if (filterType === 'all') {



      // Clear all filters except tenant (tenant is primary selector)



      setDateRange(getDefaultDateRange())



      setMonthRange(null)



    }



  }







  const normalizeTenantValue = (value) => {



    if (!value) return null



    const trimmed = value.trim()



    return trimmed ? trimmed : null



  }







  const handleTenantChange = (tenant) => {



    const normalizedTenant = normalizeTenantValue(tenant)



    setSelectedTenant(normalizedTenant)



  }







  const handleFilterChange = (filter) => {



    if (filter.type === 'clear') {



      setDateRange(getDefaultDateRange())



      setMonthRange(null)



      // Don't clear tenant - it's the primary selector



    } else if (filter.type === 'all-time') {



      setDateRange(null)



      setMonthRange(null)



      // Don't clear tenant - it's the primary selector



    } else if (filter.type === 'last-1-week') {



      const endDate = new Date()



      const startDate = new Date()



      startDate.setDate(startDate.getDate() - 7)



      setDateRange({



        start: startDate.toISOString().split('T')[0],



        end: endDate.toISOString().split('T')[0]



      })



      setMonthRange(null)



    } else if (filter.type === 'last-1-month') {



      const endDate = new Date()



      const startDate = new Date()



      startDate.setMonth(startDate.getMonth() - 1)



      setDateRange({



        start: startDate.toISOString().split('T')[0],



        end: endDate.toISOString().split('T')[0]



      })



      setMonthRange(null)



    } else if (filter.type === 'last-1-year') {



      const endDate = new Date()



      const startDate = new Date()



      startDate.setFullYear(startDate.getFullYear() - 1)



      setDateRange({



        start: startDate.toISOString().split('T')[0],



        end: endDate.toISOString().split('T')[0]



      })



      setMonthRange(null)



    } else if (filter.type === 'date-range' && filter.range) {



      setDateRange(filter.range)



      setMonthRange(null)



    } else if (filter.type === 'month-range' && filter.range) {



      setMonthRange(filter.range)



      setDateRange(null)



    }



  }







  const handleViewData = (dataType, data = [], columns = []) => {



    setModalData({



      title: `${dataType} - Detailed View`,



      data: data,



      columns: columns



    })



    setModalOpen(true)



  }







  const handleClearFilters = () => {



    setDateRange(getDefaultDateRange())



    setMonthRange(null)



    // Don't clear tenant - it's the primary selector



  }







  const fetchSectionData = async (section, dateRange = null, monthRange = null, practitioner = null, program = null, tenant = null, forceRefresh = false) => {



    // Check cache first (unless forcing refresh)



    const cacheKey = getCacheKey(section, {



      dateRange,



      monthRange,



      practitioner,



      program,



      tenant



    })



    const cached = dataCache.current.get(cacheKey)







    if (!forceRefresh && isCacheValid(cached, section)) {



      fetchAthenaStats()



      // Use cached data - no API call needed



      setSectionData(cached.data)



      setLastRefreshed(new Date(cached.timestamp))



      setLoading(false)



      setError(null)



      return



    }







    fetchAthenaStats()







    try {



      setLoading(true)



      setError(null)







      const endpointMap = {



        'audit': '/api/audit-summary',



        'app-usage': '/api/app-usage',



        'practitioner': '/api/practitioner-engagement',



        'unsigned': '/api/unsigned-notes',



        'weekly': '/api/delivery-schedules'



      }







      const endpoint = endpointMap[section]



      if (endpoint) {



        let url = `${API_BASE_URL}${endpoint}`



        const params = new URLSearchParams()







        // Add date range or month range to query params



        if (dateRange) {



          params.append('start_date', dateRange.start)



          params.append('end_date', dateRange.end)



        } else if (monthRange) {



          params.append('start_month', monthRange.start)



          params.append('end_month', monthRange.end)



        }







        // Add practitioner, program, tenant filters



        if (practitioner) {



          params.append('practitioner', practitioner)



        }



        if (program) {



          params.append('program', program)



        }



        if (tenant) {



          params.append('location', tenant)  // API uses 'location' parameter



        }







        if (params.toString()) {



          url += `?${params.toString()}`



        }







        const response = await axios.get(url)



        // Handle paginated response format



        const responseData = response.data?.data || response.data || []



        const now = Date.now()







        // Store in cache



        dataCache.current.set(cacheKey, {



          data: responseData,



          timestamp: now



        })







        setSectionData(responseData)



        setLastRefreshed(new Date(now))



      } else {



        setSectionData([])



      }



    } catch (err) {



      console.error(`Error fetching ${section} data:`, err)



      const errorMessage = err.response?.data?.detail?.message || err.response?.data?.detail || err.message || 'Failed to load data'



      setError(errorMessage)



      setSectionData([])



    } finally {



      setLoading(false)

      fetchAthenaStats()



    }



  }







  const getSectionTitle = (section) => {



    const titles = {



      'audit': 'Audit Trail Summary',



      'app-usage': 'App Usage',



      'practitioner': 'Practitioner Engagement',



      'unsigned': 'Pending Notes',



      'weekly': 'Weekly Reports'



    }



    return titles[section] || 'Report'



  }







  // Format last refreshed time



  const formatLastRefreshed = () => {



    if (!lastRefreshed) return null



    return lastRefreshed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })



  }







  const renderContent = () => {



    // Show error state if there's an error



    if (error && !loading) {



      return (



        <>



          <FilterIndicator



            dateRange={dateRange}



            monthRange={monthRange}



            location={tenantRequired ? tenantLabel : null}



            recordCount={null}



            onClear={handleClearFilter}



          />



          <EmptyState



            icon="!"



            title="Error Loading Data"



            message={error}



            variant="error"



            actionLabel="Retry"



            onAction={() => {



              if (activeSection === 'dashboard') {



                fetchDashboardData(dateRange, monthRange, null, null, null, true)



              } else {



                fetchSectionData(activeSection, dateRange, monthRange, null, null, tenantSelection, true)



              }



            }}



          />



        </>



      )



    }







    if (tenantRequired && !hasTenantSelection) {



      const emptyStateMessage = activeSection === 'audit'



        ? "Select a tenant to view audit activity"



        : "Choose a tenant to load data for this section. You can also select All Tenants."







      return (



        <>



          <div className="page-header">



            <h1 className="page-title">{getSectionTitle(activeSection)}</h1>



          </div>



          <EmptyState



            icon="i"



            title="Select a Tenant"



            message={emptyStateMessage}



          />



        </>



      )



    }







    if (activeSection !== 'dashboard') {



      return (



        <>



          <div className="page-header">



            <h1 className="page-title">{getSectionTitle(activeSection)}</h1>



            <div className="page-header-actions">






              <button



                onClick={() => fetchSectionData(activeSection, dateRange, monthRange, null, null, tenantSelection, true)}



                className="refresh-btn"



                title="Refresh data"



                disabled={!hasTenantSelection}



              >



                Refresh



              </button>



            </div>



          </div>



          <FilterIndicator



            dateRange={dateRange}



            monthRange={monthRange}



            location={tenantLabel}



            recordCount={sectionData.length}



            onClear={handleClearFilter}



          />



          <Suspense fallback={<SkeletonLoader type="card" count={3} />}>
            <ReportSection



            sectionId={activeSection}



            data={sectionData}



            loading={loading}



            activeFilters={{



              location: tenantSelection,



              dateRange: dateRange,



              monthRange: monthRange



            }}



            />
          </Suspense>

        </>



      )



    }







    if (loading) {



      return (



        <>



          <FilterIndicator



            dateRange={dateRange}



            monthRange={monthRange}



            location={null}



            recordCount={null}



            onClear={handleClearFilter}



          />



          <div className="metrics-grid">



            <SkeletonLoader type="card" count={5} />



          </div>



          <div className="charts-grid-row">



            <SkeletonLoader type="chart" />



            <SkeletonLoader type="chart" />



          </div>



        </>



      )



    }







    return (



      <>



        <FilterIndicator



          dateRange={dateRange}



          monthRange={monthRange}



          location={null}



          recordCount={null}



          onClear={handleClearFilter}



        />







        <div className="metrics-grid">



          {metrics.length > 0 ? (



            metrics.map((metric, index) => (



              <MetricCard key={index} metric={metric} />



            ))



          ) : (



            <EmptyState



              icon=""



              title="No Metrics Available"



              message="There are no metrics to display for the selected filters."



            />



          )}



        </div>







        <div className="charts-grid-row">



          <Suspense fallback={<SkeletonLoader type="card" />}>
            <TopTenants



            data={topTenants}



            loading={loading}



            onViewData={() => handleViewData('Top Tenants', topTenants, [



              { key: 'tenantId', header: 'Tenant ID' },



              { key: 'totalScribes', header: 'Total Sessions' },



              { key: 'totalTime', header: 'Total Time' }



            ])}



          />
          </Suspense>

          <Suspense fallback={<SkeletonLoader type="card" />}>
            <TopUsers
            data={topUsers}
            loading={loading}
            onViewData={() => handleViewData('Top Users', topUsers, [
              { key: 'name', header: 'User' },
              { key: 'sessions', header: 'Sessions' },
              { key: 'totalTime', header: 'Total Time' },
              { key: 'tenant', header: 'Tenant' }
            ])}
          />
          </Suspense>
          
          <Suspense fallback={<SkeletonLoader type="chart" />}>
            <WeeklyUsersChart data={weeklyUsers} loading={loading} month={weeklyUsersMonth} />
          </Suspense>

        </div>



      </>



    )



  }







  return (
    <ErrorBoundary>
      <div className="app">



      <Sidebar



        activeSection={activeSection}



        onSectionChange={setActiveSection}



      />



      <Header

        activeSection={activeSection}
        onSectionChange={setActiveSection}

        dateRange={dateRange}



        monthRange={monthRange}



        selectedTenant={selectedTenant}



        showTenantFilter={activeSection !== 'dashboard'}



        tenantRequired={activeSection !== 'dashboard'}



        onFilterChange={handleFilterChange}



        onTenantChange={handleTenantChange}



        onClearFilters={handleClearFilters}

        athenaCostUsd={athenaCostUsd}

        athenaBytesScanned={athenaBytesScanned}

        athenaQueries={athenaQueries}

        lastRefreshed={lastRefreshed}



      />



      <main className="main-content" id="main-content" role="main" tabIndex={-1}>



        <div className="content-wrapper">



          {renderContent()}



        </div>
      </main>



      <Modal



        isOpen={modalOpen}



        onClose={() => setModalOpen(false)}



        title={modalData.title}



        size="large"



      >



        <DataTable



          data={modalData.data}



          columns={modalData.columns}



          title=""



        />



      </Modal>

      </div>
    </ErrorBoundary>



  )



}







export default App







