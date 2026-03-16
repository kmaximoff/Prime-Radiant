'use client'

import { useState, useEffect, useCallback, CSSProperties } from 'react'
import { useParams, useRouter } from 'next/navigation'
import GraphPanel from '@/components/GraphPanel'
import Step2EnvSetup from '@/components/Step2EnvSetup'
import { getProject, getGraphData } from '@/lib/api/graph'
import { getSimulation, stopSimulation, getEnvStatus, closeSimulationEnv } from '@/lib/api/simulation'
import '../view.css'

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

export default function SimulationPage() {
  const params = useParams()
  const router = useRouter()
  const simulationId = params.simulationId as string

  const [viewMode, setViewMode] = useState<ViewMode>('split')
  const [projectData, setProjectData] = useState<any>(null)
  const [graphData, setGraphData] = useState<any>(null)
  const [graphLoading, setGraphLoading] = useState(false)
  const [systemLogs, setSystemLogs] = useState<LogEntry[]>([])
  const [currentStatus, setCurrentStatus] = useState<Status>('processing')

  const statusText = currentStatus === 'error' ? 'Error' : currentStatus === 'completed' ? 'Ready' : 'Preparing'

  const addLog = useCallback((msg: string) => {
    const now = new Date()
    const time =
      now.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' }) +
      '.' +
      now.getMilliseconds().toString().padStart(3, '0')
    setSystemLogs((prev) => {
      const next = [...prev, { time, msg }]
      return next.length > 100 ? next.slice(next.length - 100) : next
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

  const handleGoBack = useCallback(() => {
    if (projectData?.project_id) {
      router.push(`/process/${projectData.project_id}`)
    } else {
      router.push('/')
    }
  }, [projectData, router])

  const handleNextStep = useCallback((params: { maxRounds?: number } = {}) => {
    addLog('Entering Step 3: Starting simulation')
    if (params.maxRounds) {
      addLog(`Custom simulation rounds: ${params.maxRounds}`)
    } else {
      addLog('Using auto-configured simulation rounds')
    }
    const query = params.maxRounds ? `?maxRounds=${params.maxRounds}` : ''
    router.push(`/simulation/${simulationId}/start${query}`)
  }, [addLog, router, simulationId])

  const forceStopSimulation = useCallback(async () => {
    try {
      const stopRes = await stopSimulation({ simulation_id: simulationId })
      if (stopRes.success) {
        addLog('✓ Simulation force-stopped')
      } else {
        addLog(`Force stop failed: ${stopRes.error || 'Unknown error'}`)
      }
    } catch (err: any) {
      addLog(`Force stop error: ${err.message}`)
    }
  }, [addLog, simulationId])

  const checkAndStopRunningSimulation = useCallback(async () => {
    if (!simulationId) return
    try {
      const envStatusRes = await getEnvStatus({ simulation_id: simulationId })
      if (envStatusRes.success && envStatusRes.data?.env_alive) {
        addLog('Detected running simulation environment, shutting down...')
        try {
          const closeRes = await closeSimulationEnv({ simulation_id: simulationId, timeout: 10 })
          if (closeRes.success) {
            addLog('✓ Simulation environment closed')
          } else {
            addLog(`Close failed: ${closeRes.error || 'Unknown error'}`)
            await forceStopSimulation()
          }
        } catch (closeErr: any) {
          addLog(`Close error: ${closeErr.message}`)
          await forceStopSimulation()
        }
      } else {
        const simRes = await getSimulation(simulationId)
        if (simRes.success && simRes.data?.status === 'running') {
          addLog('Detected running simulation, stopping...')
          await forceStopSimulation()
        }
      }
    } catch (err: any) {
      console.warn('Checking simulation status failed:', err)
    }
  }, [simulationId, addLog, forceStopSimulation])

  const loadSimulationData = useCallback(async () => {
    try {
      addLog(`Loading simulation data: ${simulationId}`)
      const simRes = await getSimulation(simulationId)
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
      } else {
        addLog(`Failed to load simulation data: ${simRes.error || 'Unknown error'}`)
      }
    } catch (err: any) {
      addLog(`Load error: ${err.message}`)
    }
  }, [simulationId, addLog, loadGraph])

  useEffect(() => {
    addLog('SimulationView initialized')
    checkAndStopRunningSimulation().then(() => {
      loadSimulationData()
    })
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
            <span className="step-num">Step 2/5</span>
            <span className="step-name">Environment Setup</span>
          </div>
          <div className="step-divider" />
          <span className={`status-indicator ${currentStatus}`}>
            <span className="dot" />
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
            currentPhase={2}
            isSimulating={false}
            onRefresh={refreshGraph}
            onToggleMaximize={() => toggleMaximize('graph')}
          />
        </div>

        <div className="panel-wrapper right" style={getRightPanelStyle(viewMode)}>
          <Step2EnvSetup
            simulationId={simulationId}
            projectData={projectData}
            graphData={graphData}
            systemLogs={systemLogs}
            onGoBack={handleGoBack}
            onNextStep={handleNextStep}
            onAddLog={addLog}
            onUpdateStatus={updateStatus}
          />
        </div>
      </main>
    </div>
  )
}
