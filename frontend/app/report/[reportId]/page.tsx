'use client'

import { useState, useEffect, useCallback, CSSProperties } from 'react'
import { useParams, useRouter } from 'next/navigation'
import GraphPanel from '@/components/GraphPanel'
import Step4Report from '@/components/Step4Report'
import { getProject, getGraphData } from '@/lib/api/graph'
import { getSimulation } from '@/lib/api/simulation'
import { getReport } from '@/lib/api/report'
import '../../simulation/view.css'

type ViewMode = 'graph' | 'split' | 'workbench'
type Status = 'processing' | 'completed' | 'error'

interface LogEntry {
  time: string
  msg: string
}

function getLeftPanelStyle(viewMode: ViewMode): CSSProperties {
  if (viewMode === 'graph') return { width: '100%', opacity: 1, transform: 'translateX(0)' }
  if (viewMode === 'workbench') return { width: '0%', opacity: 0, transform: 'translateX(-20px)' }
  return { width: '50%', opacity: 1, transform: 'translateX(0)' }
}

function getRightPanelStyle(viewMode: ViewMode): CSSProperties {
  if (viewMode === 'workbench') return { width: '100%', opacity: 1, transform: 'translateX(0)' }
  if (viewMode === 'graph') return { width: '0%', opacity: 0, transform: 'translateX(20px)' }
  return { width: '50%', opacity: 1, transform: 'translateX(0)' }
}

export default function ReportPage() {
  const params = useParams()
  const router = useRouter()
  const reportId = params.reportId as string

  // Default to workbench mode — report is the main focus
  const [viewMode, setViewMode] = useState<ViewMode>('workbench')
  const [simulationId, setSimulationId] = useState<string | undefined>(undefined)
  const [projectData, setProjectData] = useState<any>(null)
  const [graphData, setGraphData] = useState<any>(null)
  const [graphLoading, setGraphLoading] = useState(false)
  const [systemLogs, setSystemLogs] = useState<LogEntry[]>([])
  const [currentStatus, setCurrentStatus] = useState<Status>('processing')

  const statusText = currentStatus === 'error' ? 'Error' : currentStatus === 'completed' ? 'Completed' : 'Generating'

  const addLog = useCallback((msg: string) => {
    const now = new Date()
    const time =
      now.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' }) +
      '.' +
      now.getMilliseconds().toString().padStart(3, '0')
    setSystemLogs((prev) => {
      const next = [...prev, { time, msg }]
      return next.length > 200 ? next.slice(next.length - 200) : next
    })
  }, [])

  const updateStatus = useCallback((status: string) => {
    setCurrentStatus(status as Status)
  }, [])

  const toggleMaximize = (target: ViewMode) => {
    setViewMode((prev) => (prev === target ? 'split' : target))
  }

  const loadGraph = useCallback(async (graphId: string) => {
    setGraphLoading(true)
    try {
      const res = await getGraphData(graphId)
      if (res.success) {
        setGraphData(res.data)
        addLog('Graph data loaded successfully')
      }
    } catch (err: any) {
      addLog(`Graph load error: ${err.message}`)
    } finally {
      setGraphLoading(false)
    }
  }, [addLog])

  const refreshGraph = useCallback(() => {
    if (projectData?.graph_id) {
      loadGraph(projectData.graph_id)
    }
  }, [projectData, loadGraph])

  const loadReportData = useCallback(async () => {
    try {
      addLog(`Loading report data: ${reportId}`)
      const reportRes = await getReport(reportId)
      if (reportRes.success && reportRes.data) {
        const simId: string | undefined = reportRes.data.simulation_id || undefined
        setSimulationId(simId)

        if (simId) {
          const simRes = await getSimulation(simId)
          if (simRes.success && simRes.data) {
            const simData = simRes.data
            if (simData.project_id) {
              const projRes = await getProject(simData.project_id)
              if (projRes.success && projRes.data) {
                setProjectData(projRes.data)
                addLog(`Project loaded: ${projRes.data.project_id}`)
                if (projRes.data.graph_id) {
                  await loadGraph(projRes.data.graph_id)
                }
              }
            }
          }
        }
      } else {
        addLog(`Failed to get report: ${reportRes.error || 'Unknown error'}`)
      }
    } catch (err: any) {
      addLog(`Load error: ${err.message}`)
    }
  }, [reportId, addLog, loadGraph])

  useEffect(() => {
    addLog('ReportView initialized')
    loadReportData()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="main-view">
      {/* Header */}
      <header className="app-header">
        <div className="header-left">
          <div className="brand" onClick={() => router.push('/')}>MIROFISH</div>
        </div>

        <div className="header-center">
          <div className="view-switcher">
            {(['graph', 'split', 'workbench'] as ViewMode[]).map((mode) => (
              <button
                key={mode}
                className={`switch-btn${viewMode === mode ? ' active' : ''}`}
                onClick={() => setViewMode(mode)}
              >
                {mode === 'graph' ? 'Graph' : mode === 'split' ? 'Split' : 'Workbench'}
              </button>
            ))}
          </div>
        </div>

        <div className="header-right">
          <div className="workflow-step">
            <span className="step-num">Step 4/5</span>
            <span className="step-name">Report Generation</span>
          </div>
          <div className="step-divider" />
          <span className={`status-indicator ${currentStatus}`}>
            <span className="dot" style={currentStatus === 'processing' ? { background: '#ff9800', animation: 'pulse 1s infinite' } : undefined} />
            {statusText}
          </span>
        </div>
      </header>

      {/* Main Content */}
      <main className="content-area">
        <div className="panel-wrapper left" style={getLeftPanelStyle(viewMode)}>
          <GraphPanel
            graphData={graphData}
            loading={graphLoading}
            currentPhase={4}
            isSimulating={false}
            onRefresh={refreshGraph}
            onToggleMaximize={() => toggleMaximize('graph')}
          />
        </div>

        <div className="panel-wrapper right" style={getRightPanelStyle(viewMode)}>
          <Step4Report
            reportId={reportId}
            simulationId={simulationId}
            systemLogs={systemLogs}
            onAddLog={addLog}
            onUpdateStatus={updateStatus}
          />
        </div>
      </main>
    </div>
  )
}
