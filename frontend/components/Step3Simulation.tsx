"use client"

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import {
  startSimulation,
  stopSimulation,
  getRunStatus,
  getRunStatusDetail
} from '@/lib/api/simulation'
import { generateReport } from '@/lib/api/report'
import './Step3Simulation.css'

interface Step3SimulationProps {
  simulationId?: string
  maxRounds?: number
  minutesPerRound?: number
  projectData?: any
  graphData?: any
  systemLogs?: Array<{ time: string; msg: string }>
  onGoBack?: () => void
  onNextStep?: () => void
  onAddLog: (msg: string) => void
  onUpdateStatus: (status: string) => void
}

export default function Step3Simulation({
  simulationId,
  maxRounds,
  minutesPerRound = 30,
  projectData,
  graphData,
  systemLogs = [],
  onGoBack,
  onNextStep,
  onAddLog,
  onUpdateStatus
}: Step3SimulationProps) {
  const router = useRouter()

  const [isGeneratingReport, setIsGeneratingReport] = useState(false)
  const [phase, setPhase] = useState(0) // 0: not started, 1: running, 2: completed
  const [isStarting, setIsStarting] = useState(false)
  const [isStopping, setIsStopping] = useState(false)
  const [startError, setStartError] = useState<string | null>(null)
  const [runStatus, setRunStatus] = useState<any>({})
  const [allActions, setAllActions] = useState<any[]>([])
  
  const actionIdsRef = useRef<Set<string>>(new Set())
  const prevTwitterRoundRef = useRef(0)
  const prevRedditRoundRef = useRef(0)
  const statusTimerRef = useRef<NodeJS.Timeout | null>(null)
  const detailTimerRef = useRef<NodeJS.Timeout | null>(null)
  const logContentRef = useRef<HTMLDivElement>(null)

  const chronologicalActions = allActions

  const twitterActionsCount = allActions.filter(a => a.platform === 'twitter').length
  const redditActionsCount = allActions.filter(a => a.platform === 'reddit').length

  const formatElapsedTime = useCallback((currentRound: number) => {
    if (!currentRound || currentRound <= 0) return '0h 0m'
    const totalMinutes = currentRound * minutesPerRound
    const hours = Math.floor(totalMinutes / 60)
    const minutes = totalMinutes % 60
    return `${hours}h ${minutes}m`
  }, [minutesPerRound])

  const twitterElapsedTime = formatElapsedTime(runStatus.twitter_current_round || 0)
  const redditElapsedTime = formatElapsedTime(runStatus.reddit_current_round || 0)

  // Scroll to bottom when logs change
  useEffect(() => {
    if (logContentRef.current) {
      logContentRef.current.scrollTop = logContentRef.current.scrollHeight
    }
  }, [systemLogs])

  const stopPolling = useCallback(() => {
    if (statusTimerRef.current) {
      clearInterval(statusTimerRef.current)
      statusTimerRef.current = null
    }
    if (detailTimerRef.current) {
      clearInterval(detailTimerRef.current)
      detailTimerRef.current = null
    }
  }, [])

  const resetAllState = useCallback(() => {
    setPhase(0)
    setRunStatus({})
    setAllActions([])
    actionIdsRef.current = new Set()
    prevTwitterRoundRef.current = 0
    prevRedditRoundRef.current = 0
    setStartError(null)
    setIsStarting(false)
    setIsStopping(false)
    stopPolling()
  }, [stopPolling])

  const checkPlatformsCompleted = useCallback((data: any) => {
    if (!data) return false
    
    const twitterCompleted = data.twitter_completed === true
    const redditCompleted = data.reddit_completed === true
    
    const twitterEnabled = (data.twitter_actions_count > 0) || data.twitter_running || twitterCompleted
    const redditEnabled = (data.reddit_actions_count > 0) || data.reddit_running || redditCompleted
    
    if (!twitterEnabled && !redditEnabled) return false
    if (twitterEnabled && !twitterCompleted) return false
    if (redditEnabled && !redditCompleted) return false
    
    return true
  }, [])

  const fetchRunStatus = useCallback(async () => {
    if (!simulationId) return
    try {
      const res = await getRunStatus(simulationId)
      if (res.success && res.data) {
        const data = res.data
        setRunStatus(data)
        
        if (data.twitter_current_round > prevTwitterRoundRef.current) {
          onAddLog(`[Plaza] R${data.twitter_current_round}/${data.total_rounds} | T:${data.twitter_simulated_hours || 0}h | A:${data.twitter_actions_count}`)
          prevTwitterRoundRef.current = data.twitter_current_round
        }
        
        if (data.reddit_current_round > prevRedditRoundRef.current) {
          onAddLog(`[Community] R${data.reddit_current_round}/${data.total_rounds} | T:${data.reddit_simulated_hours || 0}h | A:${data.reddit_actions_count}`)
          prevRedditRoundRef.current = data.reddit_current_round
        }
        
        const isCompleted = data.runner_status === 'completed' || data.runner_status === 'stopped'
        const platformsCompleted = checkPlatformsCompleted(data)
        
        if (isCompleted || platformsCompleted) {
          if (platformsCompleted && !isCompleted) {
            onAddLog('✓ Detected all platform simulations completed')
          }
          onAddLog('✓ Simulation completed')
          setPhase(2)
          stopPolling()
          onUpdateStatus('completed')
        }
      }
    } catch (err) {
      console.warn('Failed to get run status:', err)
    }
  }, [simulationId, onAddLog, checkPlatformsCompleted, stopPolling, onUpdateStatus])

  const fetchRunStatusDetail = useCallback(async () => {
    if (!simulationId) return
    try {
      const res = await getRunStatusDetail(simulationId)
      if (res.success && res.data) {
        const serverActions = res.data.all_actions || []
        
        setAllActions(prev => {
          const newActions = [...prev]
          serverActions.forEach((action: any) => {
            const actionId = action.id || `${action.timestamp}-${action.platform}-${action.agent_id}-${action.action_type}`
            if (!actionIdsRef.current.has(actionId)) {
              actionIdsRef.current.add(actionId)
              newActions.push({
                ...action,
                _uniqueId: actionId
              })
            }
          })
          return newActions
        })
      }
    } catch (err) {
      console.warn('Failed to get detailed status:', err)
    }
  }, [simulationId])

  const startStatusPolling = useCallback(() => {
    statusTimerRef.current = setInterval(fetchRunStatus, 2000)
  }, [fetchRunStatus])

  const startDetailPolling = useCallback(() => {
    detailTimerRef.current = setInterval(fetchRunStatusDetail, 3000)
  }, [fetchRunStatusDetail])

  const doStartSimulation = useCallback(async () => {
    if (!simulationId) {
      onAddLog('Error: Missing simulationId')
      return
    }
    
    resetAllState()
    setIsStarting(true)
    setStartError(null)
    onAddLog('Starting dual-platform parallel simulation...')
    onUpdateStatus('processing')
    
    try {
      const params: any = {
        simulation_id: simulationId,
        platform: 'parallel',
        force: true,
        enable_graph_memory_update: true
      }
      
      if (maxRounds) {
        params.max_rounds = maxRounds
        onAddLog(`Set max rounds: ${maxRounds}`)
      }
      
      onAddLog('Dynamic graph update mode enabled')
      
      const res = await startSimulation(params)
      if (res.success && res.data) {
        if (res.data.force_restarted) {
          onAddLog('✓ Cleared old simulation logs, restarting simulation')
        }
        onAddLog('✓ Simulation engine started successfully')
        onAddLog(`  ├─ PID: ${res.data.process_pid || '-'}`)
        
        setPhase(1)
        setRunStatus(res.data)
        
        startStatusPolling()
        startDetailPolling()
      } else {
        const errStr = res.error || 'Unknown error'
        setStartError(errStr)
        onAddLog(`✗ Start failed: ${errStr}`)
        onUpdateStatus('error')
      }
    } catch (err: any) {
      setStartError(err.message)
      onAddLog(`✗ Start exception: ${err.message}`)
      onUpdateStatus('error')
    } finally {
      setIsStarting(false)
    }
  }, [simulationId, resetAllState, maxRounds, startStatusPolling, startDetailPolling, onAddLog, onUpdateStatus])

  const handleStopSimulation = async () => {
    if (!simulationId) return
    
    setIsStopping(true)
    onAddLog('Stopping simulation...')
    
    try {
      const res = await stopSimulation({ simulation_id: simulationId })
      if (res.success) {
        onAddLog('✓ Simulation stopped')
        setPhase(2)
        stopPolling()
        onUpdateStatus('completed')
      } else {
        onAddLog(`Stop failed: ${res.error || 'Unknown error'}`)
      }
    } catch (err: any) {
      onAddLog(`Stop exception: ${err.message}`)
    } finally {
      setIsStopping(false)
    }
  }

  const handleNextStepClick = async () => {
    if (!simulationId) {
      onAddLog('Error: Missing simulationId')
      return
    }
    if (isGeneratingReport) {
      onAddLog('Report generation request sent, please wait...')
      return
    }
    
    setIsGeneratingReport(true)
    onAddLog('Starting report generation...')
    
    try {
      const res = await generateReport({
        simulation_id: simulationId,
        force_regenerate: true
      })
      if (res.success && res.data) {
        const reportId = res.data.report_id
        onAddLog(`✓ Report generation task started: ${reportId}`)
        router.push(`/process/${projectData?.id || 'new'}/report/${reportId}`) // Assuming routing structure
      } else {
        onAddLog(`✗ Starting report generation failed: ${res.error || 'Unknown error'}`)
        setIsGeneratingReport(false)
      }
    } catch (err: any) {
      onAddLog(`✗ Starting report generation exception: ${err.message}`)
      setIsGeneratingReport(false)
    }
  }

  useEffect(() => {
    onAddLog('Step3 Simulation initialization')
    if (simulationId) {
      doStartSimulation()
    }
    return () => {
      stopPolling()
    }
  }, [simulationId]) // Note: intentionally run on mount + simulationId change

  const getActionTypeLabel = (type: string) => {
    const labels: Record<string, string> = {
      'CREATE_POST': 'POST',
      'REPOST': 'REPOST',
      'LIKE_POST': 'LIKE',
      'CREATE_COMMENT': 'COMMENT',
      'LIKE_COMMENT': 'LIKE',
      'DO_NOTHING': 'IDLE',
      'FOLLOW': 'FOLLOW',
      'SEARCH_POSTS': 'SEARCH',
      'QUOTE_POST': 'QUOTE',
      'UPVOTE_POST': 'UPVOTE',
      'DOWNVOTE_POST': 'DOWNVOTE'
    }
    return labels[type] || type || 'UNKNOWN'
  }

  const getActionTypeClass = (type: string) => {
    const classes: Record<string, string> = {
      'CREATE_POST': 'badge-post',
      'REPOST': 'badge-action',
      'LIKE_POST': 'badge-action',
      'CREATE_COMMENT': 'badge-comment',
      'LIKE_COMMENT': 'badge-action',
      'QUOTE_POST': 'badge-post',
      'FOLLOW': 'badge-meta',
      'SEARCH_POSTS': 'badge-meta',
      'UPVOTE_POST': 'badge-action',
      'DOWNVOTE_POST': 'badge-action',
      'DO_NOTHING': 'badge-idle'
    }
    return classes[type] || 'badge-default'
  }

  const truncateContent = (content: string, maxLength = 100) => {
    if (!content) return ''
    if (content.length > maxLength) return content.substring(0, maxLength) + '...'
    return content
  }

  const formatActionTime = (timestamp: string) => {
    if (!timestamp) return ''
    try {
      return new Date(timestamp).toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })
    } catch {
      return ''
    }
  }

  return (
    <div className="simulation-panel h-full flex flex-col bg-white overflow-hidden" style={{ fontFamily: "'Space Grotesk', system-ui, sans-serif" }}>
      {/* Top Control Bar */}
      <div className="control-bar flex justify-between items-center bg-white px-6 py-3 border-b border-[#EAEAEA] z-10 h-16">
        <div className="status-group flex gap-3">
          {/* Twitter Platform Status */}
          <div className={`platform-status twitter ${runStatus.twitter_running ? 'active' : ''} ${runStatus.twitter_completed ? 'completed' : ''}`}>
            <div className="platform-header flex items-center gap-2 mb-0.5">
              <svg className="platform-icon" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="2" y1="12" x2="22" y2="12"></line>
                <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path>
              </svg>
              <span className="platform-name text-[11px] font-bold text-black uppercase tracking-wider">Info Plaza</span>
              {runStatus.twitter_completed && (
                <span className="status-badge ml-auto text-[#1A936F] flex items-center">
                  <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="3">
                    <polyline points="20 6 9 17 4 12"></polyline>
                  </svg>
                </span>
              )}
            </div>
            <div className="platform-stats flex gap-2.5">
              <span className="stat flex items-baseline gap-1">
                <span className="stat-label text-[8px] text-[#999] font-semibold uppercase tracking-wider">ROUND</span>
                <span className="stat-value font-mono text-[11px] font-semibold text-[#333]">
                  {runStatus.twitter_current_round || 0}
                  <span className="stat-total text-[9px] text-[#999] font-normal">/{runStatus.total_rounds || maxRounds || '-'}</span>
                </span>
              </span>
              <span className="stat flex items-baseline gap-1">
                <span className="stat-label text-[8px] text-[#999] font-semibold uppercase tracking-wider">Elapsed Time</span>
                <span className="stat-value font-mono text-[11px] font-semibold text-[#333]">{twitterElapsedTime}</span>
              </span>
              <span className="stat flex items-baseline gap-1">
                <span className="stat-label text-[8px] text-[#999] font-semibold uppercase tracking-wider">ACTS</span>
                <span className="stat-value font-mono text-[11px] font-semibold text-[#333]">{runStatus.twitter_actions_count || 0}</span>
              </span>
            </div>
            {/* Actions Tooltip */}
            <div className="actions-tooltip">
              <div className="tooltip-title">Available Actions</div>
              <div className="tooltip-actions">
                <span className="tooltip-action">POST</span>
                <span className="tooltip-action">LIKE</span>
                <span className="tooltip-action">REPOST</span>
                <span className="tooltip-action">QUOTE</span>
                <span className="tooltip-action">FOLLOW</span>
                <span className="tooltip-action">IDLE</span>
              </div>
            </div>
          </div>
          
          {/* Reddit Platform Status */}
          <div className={`platform-status reddit ${runStatus.reddit_running ? 'active' : ''} ${runStatus.reddit_completed ? 'completed' : ''}`}>
            <div className="platform-header flex items-center gap-2 mb-0.5">
              <svg className="platform-icon" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path>
              </svg>
              <span className="platform-name text-[11px] font-bold text-black uppercase tracking-wider">Topic Community</span>
              {runStatus.reddit_completed && (
                <span className="status-badge ml-auto text-[#1A936F] flex items-center">
                  <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="3">
                    <polyline points="20 6 9 17 4 12"></polyline>
                  </svg>
                </span>
              )}
            </div>
            <div className="platform-stats flex gap-2.5">
              <span className="stat flex items-baseline gap-1">
                <span className="stat-label text-[8px] text-[#999] font-semibold uppercase tracking-wider">ROUND</span>
                <span className="stat-value font-mono text-[11px] font-semibold text-[#333]">
                  {runStatus.reddit_current_round || 0}
                  <span className="stat-total text-[9px] text-[#999] font-normal">/{runStatus.total_rounds || maxRounds || '-'}</span>
                </span>
              </span>
              <span className="stat flex items-baseline gap-1">
                <span className="stat-label text-[8px] text-[#999] font-semibold uppercase tracking-wider">Elapsed Time</span>
                <span className="stat-value font-mono text-[11px] font-semibold text-[#333]">{redditElapsedTime}</span>
              </span>
              <span className="stat flex items-baseline gap-1">
                <span className="stat-label text-[8px] text-[#999] font-semibold uppercase tracking-wider">ACTS</span>
                <span className="stat-value font-mono text-[11px] font-semibold text-[#333]">{runStatus.reddit_actions_count || 0}</span>
              </span>
            </div>
            <div className="actions-tooltip">
              <div className="tooltip-title">Available Actions</div>
              <div className="tooltip-actions">
                <span className="tooltip-action">POST</span>
                <span className="tooltip-action">COMMENT</span>
                <span className="tooltip-action">LIKE</span>
                <span className="tooltip-action">DISLIKE</span>
                <span className="tooltip-action">SEARCH</span>
                <span className="tooltip-action">TREND</span>
                <span className="tooltip-action">FOLLOW</span>
                <span className="tooltip-action">MUTE</span>
                <span className="tooltip-action">REFRESH</span>
                <span className="tooltip-action">IDLE</span>
              </div>
            </div>
          </div>
        </div>

        <div className="action-controls">
          <button 
            className="action-btn primary inline-flex items-center gap-2 px-5 py-2.5 text-[13px] font-semibold border-none rounded cursor-pointer transition-all bg-black text-white hover:bg-[#333] disabled:opacity-30 disabled:cursor-not-allowed uppercase tracking-wider"
            disabled={phase !== 2 || isGeneratingReport}
            onClick={handleNextStepClick}
          >
            {isGeneratingReport && <span className="loading-spinner-small"></span>}
            {isGeneratingReport ? 'Starting...' : 'Generate Result Report'}
            {!isGeneratingReport && <span className="arrow-icon">→</span>}
          </button>
        </div>
      </div>

      {/* Main Content: Dual Timeline */}
      <div className="main-content-area flex-1 overflow-y-auto relative bg-white">
        {/* Timeline Header */}
        {allActions.length > 0 && (
          <div className="timeline-header sticky top-0 bg-white/90 backdrop-blur-md px-6 py-3 border-b border-[#EAEAEA] z-[5] flex justify-center">
            <div className="timeline-stats flex items-center gap-4 text-[11px] text-[#666] bg-[#F5F5F5] px-3 py-1 rounded-full">
              <span className="total-count font-semibold text-[#333]">TOTAL EVENTS: <span className="font-mono">{allActions.length}</span></span>
              <span className="platform-breakdown flex items-center gap-2">
                <span className="breakdown-item twitter flex items-center gap-1 text-black">
                  <svg className="mini-icon" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>
                  <span className="font-mono">{twitterActionsCount}</span>
                </span>
                <span className="breakdown-divider text-[#DDD]">/</span>
                <span className="breakdown-item reddit flex items-center gap-1 text-black">
                  <svg className="mini-icon" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path></svg>
                  <span className="font-mono">{redditActionsCount}</span>
                </span>
              </span>
            </div>
          </div>
        )}
        
        {/* Timeline Feed */}
        <div className="timeline-feed py-6 px-0 relative min-h-full max-w-[900px] mx-auto">
          <div className="timeline-axis"></div>
          
          <div className="flex flex-col">
            {chronologicalActions.map((action) => (
              <div 
                key={action._uniqueId || action.id || `${action.timestamp}-${action.agent_id}`} 
                className={`timeline-item ${action.platform} slide-in`}
              >
                <div className="timeline-marker">
                  <div className="marker-dot"></div>
                </div>
                
                <div className="timeline-card">
                  <div className="card-header">
                    <div className="agent-info">
                      <div className="avatar-placeholder">{(action.agent_name || 'A')[0]}</div>
                      <span className="agent-name">{action.agent_name}</span>
                    </div>
                    
                    <div className="header-meta">
                      <div className="platform-indicator">
                        {action.platform === 'twitter' 
                          ? <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>
                          : <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path></svg>
                        }
                      </div>
                      <div className={`action-badge ${getActionTypeClass(action.action_type)}`}>
                        {getActionTypeLabel(action.action_type)}
                      </div>
                    </div>
                  </div>
                  
                  <div className="card-body">
                    {/* CREATE_POST */}
                    {action.action_type === 'CREATE_POST' && action.action_args?.content && (
                      <div className="content-text main-text">{action.action_args.content}</div>
                    )}

                    {/* QUOTE_POST */}
                    {action.action_type === 'QUOTE_POST' && (
                      <>
                        {action.action_args?.quote_content && (
                          <div className="content-text">{action.action_args.quote_content}</div>
                        )}
                        {action.action_args?.original_content && (
                          <div className="quoted-block">
                            <div className="quote-header">
                              <svg className="icon-small" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path></svg>
                              <span className="quote-label">@{action.action_args.original_author_name || 'User'}</span>
                            </div>
                            <div className="quote-text">{truncateContent(action.action_args.original_content, 150)}</div>
                          </div>
                        )}
                      </>
                    )}

                    {/* REPOST */}
                    {action.action_type === 'REPOST' && (
                      <>
                        <div className="repost-info">
                          <svg className="icon-small" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="17 1 21 5 17 9"></polyline><path d="M3 11V9a4 4 0 0 1 4-4h14"></path><polyline points="7 23 3 19 7 15"></polyline><path d="M21 13v2a4 4 0 0 1-4 4H3"></path></svg>
                          <span className="repost-label">Reposted from @{action.action_args?.original_author_name || 'User'}</span>
                        </div>
                        {action.action_args?.original_content && (
                          <div className="repost-content">{truncateContent(action.action_args.original_content, 200)}</div>
                        )}
                      </>
                    )}

                    {/* LIKE_POST */}
                    {action.action_type === 'LIKE_POST' && (
                      <>
                        <div className="like-info">
                          <svg className="icon-small filled" viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
                          <span className="like-label">Liked @{action.action_args?.post_author_name || 'User'}'s post</span>
                        </div>
                        {action.action_args?.post_content && (
                          <div className="liked-content">"{truncateContent(action.action_args.post_content, 120)}"</div>
                        )}
                      </>
                    )}

                    {/* CREATE_COMMENT */}
                    {action.action_type === 'CREATE_COMMENT' && (
                      <>
                        {action.action_args?.content && (
                          <div className="content-text">{action.action_args.content}</div>
                        )}
                        {action.action_args?.post_id && (
                          <div className="comment-context">
                            <svg className="icon-small" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path></svg>
                            <span>Reply to post #{action.action_args.post_id}</span>
                          </div>
                        )}
                      </>
                    )}

                    {/* SEARCH_POSTS */}
                    {action.action_type === 'SEARCH_POSTS' && (
                      <div className="search-info">
                        <svg className="icon-small" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
                        <span className="search-label">Search Query:</span>
                        <span className="search-query">"{action.action_args?.query || ''}"</span>
                      </div>
                    )}

                    {/* FOLLOW */}
                    {action.action_type === 'FOLLOW' && (
                      <div className="follow-info">
                        <svg className="icon-small" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="8.5" cy="7" r="4"></circle><line x1="20" y1="8" x2="20" y2="14"></line><line x1="23" y1="11" x2="17" y2="11"></line></svg>
                        <span className="follow-label">Followed @{action.action_args?.target_user || action.action_args?.user_id || 'User'}</span>
                      </div>
                    )}

                    {/* UPVOTE / DOWNVOTE */}
                    {(action.action_type === 'UPVOTE_POST' || action.action_type === 'DOWNVOTE_POST') && (
                      <>
                        <div className="vote-info">
                          {action.action_type === 'UPVOTE_POST' 
                            ? <svg className="icon-small" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="18 15 12 9 6 15"></polyline></svg>
                            : <svg className="icon-small" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="6 9 12 15 18 9"></polyline></svg>
                          }
                          <span className="vote-label">{action.action_type === 'UPVOTE_POST' ? 'Upvoted' : 'Downvoted'} Post</span>
                        </div>
                        {action.action_args?.post_content && (
                          <div className="voted-content">"{truncateContent(action.action_args.post_content, 120)}"</div>
                        )}
                      </>
                    )}

                    {/* DO_NOTHING */}
                    {action.action_type === 'DO_NOTHING' && (
                      <div className="idle-info">
                        <svg className="icon-small" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>
                        <span className="idle-label">Action Skipped</span>
                      </div>
                    )}

                    {/* Fallback Display */}
                    {!(
                      ['CREATE_POST', 'QUOTE_POST', 'REPOST', 'LIKE_POST', 'CREATE_COMMENT', 'SEARCH_POSTS', 'FOLLOW', 'UPVOTE_POST', 'DOWNVOTE_POST', 'DO_NOTHING'].includes(action.action_type)
                    ) && action.action_args?.content && (
                      <div className="content-text">{action.action_args.content}</div>
                    )}
                  </div>

                  <div className="card-footer">
                    <span className="time-tag">R{action.round_num} • {formatActionTime(action.timestamp)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {allActions.length === 0 && (
            <div className="waiting-state">
              <div className="pulse-ring"></div>
              <span>Waiting for agent actions...</span>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Info / Logs */}
      <div className="system-logs">
        <div className="log-header">
          <span className="log-title uppercase">SIMULATION MONITOR</span>
          <span className="log-id font-mono text-[10px]">{simulationId || 'NO_SIMULATION'}</span>
        </div>
        <div className="log-content font-mono text-[11px]" ref={logContentRef}>
          {systemLogs.map((log, idx) => (
            <div className="log-line" key={idx}>
              <span className="log-time text-[#555] min-w-[75px]">{log.time}</span>
              <span className="log-msg text-[#BBB] break-all">{log.msg}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
