'use client'

import { useState, useEffect, useCallback, useRef, CSSProperties } from 'react'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import GraphPanel from '@/components/GraphPanel'
import Step3Simulation from '@/components/Step3Simulation'
import { getProject, getGraphData } from '@/lib/api/graph'
import { getSimulation, getSimulationConfig, stopSimulation, closeSimulationEnv, getEnvStatus } from '@/lib/api/simulation'
import '../../view.css'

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

export default function SimulationRunPage() {
  const params = useParams()
  const router = useRouter()
  const searchParams = useSearchParams()
  const simulationId = params.simulationId as string
  const maxRoundsParam = searchParams.get('maxRounds')
  const maxRounds = maxRoundsParam ? parseInt(maxRoundsParam) : undefined

  const [viewMode, setViewMode] = useState<ViewMode>('split')
  const [minutesPerRound, setMinutesPerRound] = useState(30)
  const [projectData, setProjectData] = useState<any>(null)
  const [graphData, setGraphData] = useState<any>(null)
  const [graphLoading, setGraphLoading] = useState(false)
  const [systemLogs, setSystemLogs] = useState<LogEntry[]>([])
  const [currentStatus, setCurrentStatus] = useState<Status>('processing')

  const isSimulating = currentStatus === 'processing'
  const statusText = currentStatus === 'error' ? 'Error' : currentStatus === 'completed' ? 'Completed' : 'Running'

  const graphRefreshTimer = useRef<ReturnType<typeof setInterval> | null>(null)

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

  const loadGraph = useCallback(async (graphId: string, silent = false) => {
    if (!silent) setGraphLoading(true)
    try {
      const res = await getGraphData(graphId)
      if (res.success) {
        setGraphData(res.data)
        if (!silent) addLog('Graph data loaded successfully')
      }
    } catch (err: any) {
      addLog(`Graph load error: ${err.message}`)
    } finally {
      if (!silent) setGraphLoading(false)
    }
  }, [addLog])

  const refreshGraph = useCallback(() => {
    if (projectData?.graph_id) {
      loadGraph(projectData.graph_id, isSimulating)
    }
  }, [projectData, loadGraph, isSimulating])

  const stopGraphRefresh = useCallback(() => {
    if (graphRefreshTimer.current) {
      clearInterval(graphRefreshTimer.current)
      graphRefreshTimer.current = null
      addLog('Stopped live graph refresh')
    }
  }, [addLog])

  const startGraphRefresh = useCallback(() => {
    if (graphRefreshTimer.current) return
    addLog('Started live graph refresh (30s)')
    graphRefreshTimer.current = setInterval(refreshGraph, 30000)
  }, [addLog, refreshGraph])

  // Start/stop graph refresh based on simulation status
  useEffect(() => {
    if (isSimulating) {
      startGraphRefresh()
    } else {
      stopGraphRefresh()
    }
  }, [isSimulating]) // eslint-disable-line react-hooks/exhaustive-deps

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (graphRefreshTimer.current) {
        clearInterval(graphRefreshTimer.current)
      }
    }
  }, [])

  const handleGoBack = useCallback(async () => {
    addLog('Preparing to return to Step 2, shutting down simulation...')
    stopGraphRefresh()

    try {
      const envStatusRes = await getEnvStatus({ simulation_id: simulationId })
      if (envStatusRes.success && envStatusRes.data?.env_alive) {
        addLog('Closing simulation environment...')
        try {
          await closeSimulationEnv({ simulation_id: simulationId, timeout: 10 })
          addLog('✓ Simulation environment closed')
        } catch (closeErr: any) {
          addLog(`Close failed, force stopping...`)
          try {
            await stopSimulation({ simulation_id: simulationId })
            addLog('✓ Simulation force-stopped')
          } catch (stopErr: any) {
            addLog(`Force stop failed: ${stopErr.message}`)
          }
        }
      } else if (isSimulating) {
        addLog('Stopping simulation process...')
        try {
          await stopSimulation({ simulation_id: simulationId })
          addLog('✓ Simulation stopped')
        } catch (err: any) {
          addLog(`Stop failed: ${err.message}`)
        }
      }
    } catch (err: any) {
      addLog(`Status check failed: ${err.message}`)
    }

    router.push(`/simulation/${simulationId}`)
  }, [addLog, stopGraphRefresh, simulationId, router, isSimulating])

  const handleNextStep = useCallback(() => {
    addLog('Entering Step 4: Report generation')
  }, [addLog])

  const loadSimulationData = useCallback(async () => {
    try {
      addLog(`Loading simulation data: ${simulationId}`)
      const simRes = await getSimulation(simulationId)
      if (simRes.success && simRes.data) {
        const simData = simRes.data

        // Load time config
        try {
          const configRes = await getSimulationConfig(simulationId)
          if (configRes.success && configRes.data?.time_config?.minutes_per_round) {
            setMinutesPerRound(configRes.data.time_config.minutes_per_round)
            addLog(`Time config: ${configRes.data.time_config.minutes_per_round} min/round`)
          }
        } catch {
          addLog(`Failed to load time config, using default: ${minutesPerRound} min/round`)
        }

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
  }, [simulationId, addLog, loadGraph]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    addLog('SimulationRunView initialized')
    if (maxRounds) {
      addLog(`Custom simulation rounds: ${maxRounds}`)
    }
    loadSimulationData()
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
            <span className="step-num">Step 3/5</span>
            <span className="step-name">Run Simulation</span>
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
            currentPhase={3}
            isSimulating={isSimulating}
            onRefresh={refreshGraph}
            onToggleMaximize={() => toggleMaximize('graph')}
          />
        </div>

        <div className="panel-wrapper right" style={getRightPanelStyle(viewMode)}>
          <Step3Simulation
            simulationId={simulationId}
            maxRounds={maxRounds}
            minutesPerRound={minutesPerRound}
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
