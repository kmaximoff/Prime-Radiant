import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { getAgentLog, getConsoleLog } from '../lib/api/report';
import { InsightDisplay, PanoramaDisplay, QuickSearchDisplay, renderMarkdown } from './ReportSubComponents';
import { InterviewDisplay } from './InterviewDisplay';
import { parseInsightForge, parsePanorama, parseQuickSearch, parseInterview } from './Step4ReportParsers';
import './Step4Report.css';

interface Step4ReportProps {
  reportId?: string;
  simulationId?: string;
  systemLogs?: any[];
  onAddLog?: (msg: string) => void;
  onUpdateStatus?: (status: string) => void;
}

export default function Step4Report({ reportId, simulationId, systemLogs, onAddLog = () => {}, onUpdateStatus = () => {} }: Step4ReportProps) {
  const router = useRouter();

  const [agentLogs, setAgentLogs] = useState<any[]>([]);
  const [consoleLogs, setConsoleLogs] = useState<string[]>([]);
  const [agentLogLine, setAgentLogLine] = useState(0);
  const [consoleLogLine, setConsoleLogLine] = useState(0);
  const [reportOutline, setReportOutline] = useState<any>(null);
  const [currentSectionIndex, setCurrentSectionIndex] = useState<number | null>(null);
  const [generatedSections, setGeneratedSections] = useState<Record<number, string>>({});
  const [expandedContent, setExpandedContent] = useState<Set<number>>(new Set());
  const [expandedLogs, setExpandedLogs] = useState<Set<string>>(new Set());
  const [collapsedSections, setCollapsedSections] = useState<Set<number>>(new Set());
  const [isComplete, setIsComplete] = useState(false);
  const [startTime, setStartTime] = useState<number | null>(null);
  const [showRawResult, setShowRawResult] = useState<Record<string, boolean>>({});

  const rightPanelRef = useRef<HTMLDivElement>(null);
  const logContentRef = useRef<HTMLDivElement>(null);
  const agentLogTimerRef = useRef<NodeJS.Timeout | null>(null);
  const consoleLogTimerRef = useRef<NodeJS.Timeout | null>(null);

  const goToInteraction = () => {
    if (reportId) {
      router.push(`/interaction/${reportId}`); // adjust path based on Next routing
    }
  };

  const toggleRawResult = (timestamp: string, event: React.MouseEvent) => {
    const button = event.currentTarget as HTMLElement;
    const buttonTopBeforeToggle = button?.getBoundingClientRect().top;

    setShowRawResult(prev => ({ ...prev, [timestamp]: !prev[timestamp] }));

    setTimeout(() => {
      if (button && buttonTopBeforeToggle !== undefined && rightPanelRef.current) {
        const buttonTopAfterToggle = button.getBoundingClientRect().top;
        const scrollDelta = buttonTopAfterToggle - buttonTopBeforeToggle;
        rightPanelRef.current.scrollTop += scrollDelta;
      }
    }, 0);
  };

  const toggleSectionCollapse = (idx: number) => {
    if (!generatedSections[idx + 1]) return;
    setCollapsedSections(prev => {
      const newSet = new Set(prev);
      if (newSet.has(idx)) newSet.delete(idx);
      else newSet.add(idx);
      return newSet;
    });
  };

  const toggleLogExpand = (log: any) => {
    setExpandedLogs(prev => {
      const newSet = new Set(prev);
      if (newSet.has(log.timestamp)) newSet.delete(log.timestamp);
      else newSet.add(log.timestamp);
      return newSet;
    });
  };

  const isLogCollapsed = (log: any) => {
    if (['tool_call', 'tool_result', 'llm_response'].includes(log.action)) {
      return !expandedLogs.has(log.timestamp);
    }
    return false;
  };

  const getToolDisplayName = (toolName: string) => {
    const map: any = {
      insight_forge: 'Deep Insight',
      panorama_search: 'Panorama Search',
      interview_agents: 'Agent Interview',
      quick_search: 'Quick Search',
      get_graph_statistics: 'Graph Stats',
      get_entities_by_type: 'Entity Query'
    };
    return map[toolName] || toolName;
  };

  const getToolColor = (toolName: string) => {
    const map: any = { insight_forge: 'purple', panorama_search: 'blue', interview_agents: 'green', quick_search: 'orange', get_graph_statistics: 'cyan', get_entities_by_type: 'pink' };
    return map[toolName] || 'gray';
  };

  const getToolIcon = (toolName: string) => {
    const map: any = { insight_forge: 'lightbulb', panorama_search: 'globe', interview_agents: 'users', quick_search: 'zap', get_graph_statistics: 'chart', get_entities_by_type: 'database' };
    return map[toolName] || 'tool';
  };

  const statusClass = useMemo(() => {
    if (isComplete) return 'completed';
    if (agentLogs.length > 0) return 'processing';
    return 'pending';
  }, [isComplete, agentLogs]);

  const statusText = useMemo(() => {
    if (isComplete) return 'Completed';
    if (agentLogs.length > 0) return 'Generating...';
    return 'Waiting';
  }, [isComplete, agentLogs]);

  const totalSections = reportOutline?.sections?.length || 0;
  const completedSections = Object.keys(generatedSections).length;

  const totalToolCalls = agentLogs.filter(l => l.action === 'tool_call').length;

  const formatElapsedTime = useMemo(() => {
    if (!startTime) return '0s';
    const lastLog = agentLogs[agentLogs.length - 1];
    const elapsed = lastLog?.elapsed_seconds || 0;
    if (elapsed < 60) return `${Math.round(elapsed)}s`;
    const mins = Math.floor(elapsed / 60);
    const secs = Math.round(elapsed % 60);
    return `${mins}m ${secs}s`;
  }, [startTime, agentLogs]);

  const isPlanningDone = !!reportOutline?.sections?.length || agentLogs.some(l => l.action === 'planning_complete');
  const isPlanningStarted = agentLogs.some(l => l.action === 'planning_start' || l.action === 'report_start');
  const isFinalizing = !isComplete && isPlanningDone && totalSections > 0 && completedSections >= totalSections;

  const activeSectionIndex = useMemo(() => {
    if (isComplete) return null;
    if (currentSectionIndex) return currentSectionIndex;
    if (totalSections > 0 && completedSections < totalSections) return completedSections + 1;
    return null;
  }, [isComplete, currentSectionIndex, totalSections, completedSections]);

  const workflowSteps = useMemo(() => {
    const steps = [];
    const planningStatus = isPlanningDone ? 'done' : (isPlanningStarted ? 'active' : 'todo');
    steps.push({
      key: 'planning', noLabel: 'PL', title: 'Planning / Outline', status: planningStatus, meta: planningStatus === 'active' ? 'IN PROGRESS' : ''
    });

    const sections = reportOutline?.sections || [];
    sections.forEach((section: any, i: number) => {
      const idx = i + 1;
      const status = (isComplete || !!generatedSections[idx]) ? 'done' : (activeSectionIndex === idx ? 'active' : 'todo');
      steps.push({
        key: `section-${idx}`, noLabel: String(idx).padStart(2, '0'), title: section.title, status, meta: status === 'active' ? 'IN PROGRESS' : ''
      });
    });

    const completeStatus = isComplete ? 'done' : (isFinalizing ? 'active' : 'todo');
    steps.push({
      key: 'complete', noLabel: 'OK', title: 'Complete', status: completeStatus, meta: completeStatus === 'active' ? 'FINALIZING' : ''
    });

    return steps;
  }, [isPlanningDone, isPlanningStarted, reportOutline, isComplete, generatedSections, activeSectionIndex, isFinalizing]);

  const activeStep = useMemo(() => {
    const active = workflowSteps.find(s => s.status === 'active');
    if (active) return active;
    const doneSteps = workflowSteps.filter(s => s.status === 'done');
    if (doneSteps.length > 0) return doneSteps[doneSteps.length - 1];
    return workflowSteps[0] || { noLabel: '--', title: 'Waiting to start...', status: 'todo', meta: '' };
  }, [workflowSteps]);

  const fetchAgentLog = async () => {
    if (!reportId) return;
    try {
      const res = await getAgentLog(reportId, agentLogLine);
      if (res.success && res.data) {
        const newLogs = res.data.logs || [];
        if (newLogs.length > 0) {
          setAgentLogs(prev => [...prev, ...newLogs]);

          newLogs.forEach((log: any) => {
            if (log.action === 'planning_complete' && log.details?.outline) {
              setReportOutline(log.details.outline);
            }
            if (log.action === 'section_start') {
              setCurrentSectionIndex(log.section_index);
            }
            if (log.action === 'section_complete' && log.details?.content) {
              setGeneratedSections(prev => ({ ...prev, [log.section_index]: log.details.content }));
              setExpandedContent(prev => new Set(prev).add(log.section_index - 1));
              setCurrentSectionIndex(null);
            }
            if (log.action === 'report_complete') {
              setIsComplete(true);
              setCurrentSectionIndex(null);
              onUpdateStatus('completed');
              stopPolling();
            }
            if (log.action === 'report_start') {
              setStartTime(new Date(log.timestamp).getTime());
            }
          });

          setAgentLogLine(res.data.from_line + newLogs.length);

          setTimeout(() => {
            if (rightPanelRef.current) {
              if (isComplete) rightPanelRef.current.scrollTop = 0;
              else rightPanelRef.current.scrollTop = rightPanelRef.current.scrollHeight;
            }
          }, 0);
        }
      }
    } catch (err) {
      console.warn('Failed to fetch agent log:', err);
    }
  };

  const fetchConsoleLog = async () => {
    if (!reportId) return;
    try {
      const res = await getConsoleLog(reportId, consoleLogLine);
      if (res.success && res.data) {
        const newLogs = res.data.logs || [];
        if (newLogs.length > 0) {
          setConsoleLogs(prev => [...prev, ...newLogs]);
          setConsoleLogLine(res.data.from_line + newLogs.length);
          setTimeout(() => {
            if (logContentRef.current) logContentRef.current.scrollTop = logContentRef.current.scrollHeight;
          }, 0);
        }
      }
    } catch (err) {
      console.warn('Failed to fetch console log:', err);
    }
  };

  const startPolling = useCallback(() => {
    if (agentLogTimerRef.current || consoleLogTimerRef.current) return;
    fetchAgentLog();
    fetchConsoleLog();
    agentLogTimerRef.current = setInterval(fetchAgentLog, 2000);
    consoleLogTimerRef.current = setInterval(fetchConsoleLog, 1500);
  }, [reportId, agentLogLine, consoleLogLine]);

  const stopPolling = () => {
    if (agentLogTimerRef.current) clearInterval(agentLogTimerRef.current);
    if (consoleLogTimerRef.current) clearInterval(consoleLogTimerRef.current);
    agentLogTimerRef.current = null;
    consoleLogTimerRef.current = null;
  };

  useEffect(() => {
    if (reportId) {
      onAddLog(`Report Agent initialized: ${reportId}`);
      startPolling();
    }
    return () => stopPolling();
  }, [reportId]);

  const getTimelineItemClass = (log: any, idx: number, total: number) => {
    const isLatest = idx === total - 1 && !isComplete;
    const isMilestone = log.action === 'section_complete' || log.action === 'report_complete';
    let classes = 'timeline-item';
    if (isLatest) classes += ' node--active';
    else if (isMilestone) classes += ' node--done';
    else classes += ' node--muted';
    if (log.action === 'tool_call' || log.action === 'tool_result') classes += ' node--tool';
    return classes;
  };

  const getConnectorClass = (log: any, idx: number, total: number) => {
    const isLatest = idx === total - 1 && !isComplete;
    if (isLatest) return 'dot-active';
    if (log.action === 'section_complete' || log.action === 'report_complete') return 'dot-done';
    return 'dot-muted';
  };

  return (
    <div className="report-panel">
      <div className="main-split-layout">
        <div className="left-panel report-style">
          {reportOutline ? (
            <div className="report-content-wrapper">
              <div className="report-header-block">
                <div className="report-meta">
                  <span className="report-tag">Prediction Report</span>
                  <span className="report-id">ID: {reportId || 'REF-2024-X92'}</span>
                </div>
                <h1 className="main-title">{reportOutline.title}</h1>
                <p className="sub-title">{reportOutline.summary}</p>
                <div className="header-divider"></div>
              </div>

              <div className="sections-list">
                {reportOutline.sections.map((section: any, idx: number) => {
                  const isActive = currentSectionIndex === idx + 1;
                  const isCompleted = !!generatedSections[idx + 1];
                  const isPending = !isCompleted && !isActive;
                  const isCollapsed = collapsedSections.has(idx);

                  return (
                    <div key={idx} className={`report-section-item ${isActive ? 'is-active' : ''} ${isCompleted ? 'is-completed' : ''} ${isPending ? 'is-pending' : ''}`}>
                      <div className={`section-header-row ${isCompleted ? 'clickable' : ''}`} onClick={() => toggleSectionCollapse(idx)}>
                        <span className="section-number">{String(idx + 1).padStart(2, '0')}</span>
                        <h3 className="section-title">{section.title}</h3>
                        {isCompleted && (
                          <svg className={`collapse-icon ${isCollapsed ? 'is-collapsed' : ''}`} viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
                            <polyline points="6 9 12 15 18 9"></polyline>
                          </svg>
                        )}
                      </div>
                      
                      {!isCollapsed && (
                        <div className="section-body">
                          {isCompleted ? (
                            <div className="generated-content" dangerouslySetInnerHTML={{ __html: renderMarkdown(generatedSections[idx + 1]) }}></div>
                          ) : isActive ? (
                            <div className="loading-state">
                              <div className="loading-icon">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                                  <circle cx="12" cy="12" r="10" strokeWidth="4" stroke="#E5E7EB"></circle>
                                  <path d="M12 2a10 10 0 0 1 10 10" strokeWidth="4" stroke="#4B5563" strokeLinecap="round"></path>
                                </svg>
                              </div>
                              <span className="loading-text">Generating {section.title}...</span>
                            </div>
                          ) : null}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="waiting-placeholder">
              <div className="waiting-animation">
                <div className="waiting-ring"></div>
                <div className="waiting-ring"></div>
                <div className="waiting-ring"></div>
              </div>
              <span className="waiting-text">Waiting for Report Agent...</span>
            </div>
          )}
        </div>

        <div className="right-panel" ref={rightPanelRef}>
          {!isComplete && (
            <div className={`panel-header panel-header--${activeStep.status}`}>
              {activeStep.status === 'active' && <span className="header-dot"></span>}
              <span className="header-index mono">{activeStep.noLabel}</span>
              <span className="header-title">{activeStep.title}</span>
              {activeStep.meta && <span className="header-meta mono">{activeStep.meta}</span>}
            </div>
          )}

          {(agentLogs.length > 0 || reportOutline) && (
            <div className="workflow-overview">
              <div className="workflow-metrics">
                <div className="metric">
                  <span className="metric-label">Sections</span>
                  <span className="metric-value mono">{completedSections}/{totalSections}</span>
                </div>
                <div className="metric">
                  <span className="metric-label">Elapsed</span>
                  <span className="metric-value mono">{formatElapsedTime}</span>
                </div>
                <div className="metric">
                  <span className="metric-label">Tools</span>
                  <span className="metric-value mono">{totalToolCalls}</span>
                </div>
                <div className="metric metric-right">
                  <span className={`metric-pill pill--${statusClass}`}>{statusText}</span>
                </div>
              </div>

              {workflowSteps.length > 0 && (
                <div className="workflow-steps">
                  {workflowSteps.map((step, sidx) => (
                    <div key={step.key} className={`wf-step wf-step--${step.status}`}>
                      <div className="wf-step-connector">
                        <div className="wf-step-dot"></div>
                        {sidx < workflowSteps.length - 1 && <div className="wf-step-line"></div>}
                      </div>
                      <div className="wf-step-content">
                        <div className="wf-step-title-row">
                          <span className="wf-step-index mono">{step.noLabel}</span>
                          <span className="wf-step-title">{step.title}</span>
                          {step.meta && <span className="wf-step-meta mono">{step.meta}</span>}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {isComplete && (
                <button className="next-step-btn" onClick={goToInteraction}>
                  <span>Enter Deep Interaction</span>
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
                    <line x1="5" y1="12" x2="19" y2="12"></line>
                    <polyline points="12 5 19 12 12 19"></polyline>
                  </svg>
                </button>
              )}

              <div className="workflow-divider"></div>
            </div>
          )}

          <div className="workflow-timeline">
            {agentLogs.map((log, idx) => (
              <div key={`${log.timestamp}-${idx}`} className={getTimelineItemClass(log, idx, agentLogs.length)}>
                <div className="timeline-connector">
                  <div className={`connector-dot ${getConnectorClass(log, idx, agentLogs.length)}`}></div>
                  {idx < agentLogs.length - 1 && <div className="connector-line"></div>}
                </div>

                <div className="timeline-content">
                  <div className="timeline-header">
                    <span className="action-label">{log.action}</span>
                    <span className="action-time">{new Date(log.timestamp).toLocaleTimeString()}</span>
                  </div>

                  <div className={`timeline-body ${isLogCollapsed(log) ? 'collapsed' : ''}`} onClick={() => toggleLogExpand(log)}>
                    {log.action === 'report_start' && (
                      <>
                        <div className="info-row"><span className="info-key">Simulation</span><span className="info-val mono">{log.details?.simulation_id}</span></div>
                        {log.details?.simulation_requirement && <div className="info-row"><span className="info-key">Requirement</span><span className="info-val">{log.details.simulation_requirement}</span></div>}
                      </>
                    )}

                    {log.action === 'planning_start' && <div className="status-message planning">{log.details?.message}</div>}
                    {log.action === 'planning_complete' && (
                      <>
                        <div className="status-message success">{log.details?.message}</div>
                        {log.details?.outline && <div className="outline-badge">{log.details.outline.sections?.length || 0} sections planned</div>}
                      </>
                    )}

                    {log.action === 'section_start' && (
                      <div className="section-tag">
                        <span className="tag-num">#{log.section_index}</span>
                        <span className="tag-title">{log.section_title}</span>
                      </div>
                    )}

                    {log.action === 'section_content' && (
                      <div className="section-tag content-ready">
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
                        <span className="tag-title">{log.section_title}</span>
                      </div>
                    )}

                    {log.action === 'section_complete' && (
                      <div className="section-tag completed">
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="20 6 9 17 4 12"></polyline></svg>
                        <span className="tag-title">{log.section_title}</span>
                      </div>
                    )}

                    {log.action === 'tool_call' && (
                      <>
                        <div className={`tool-badge tool-${getToolColor(log.details?.tool_name)}`}>
                          {getToolDisplayName(log.details?.tool_name)}
                        </div>
                        {log.details?.parameters && expandedLogs.has(log.timestamp) && (
                          <div className="tool-params"><pre>{JSON.stringify(log.details.parameters, null, 2)}</pre></div>
                        )}
                      </>
                    )}

                    {log.action === 'tool_result' && (
                      <div className={`result-wrapper result-${log.details?.tool_name}`}>
                        {!['interview_agents', 'insight_forge', 'panorama_search', 'quick_search'].includes(log.details?.tool_name) && (
                          <div className="result-meta">
                            <span className="result-tool">{getToolDisplayName(log.details?.tool_name)}</span>
                            <span className="result-size">{log.details?.result_length} chars</span>
                          </div>
                        )}

                        {!showRawResult[log.timestamp] ? (
                          <div className="result-structured">
                            {log.details?.tool_name === 'interview_agents' && <InterviewDisplay result={parseInterview(log.details.result)} resultLength={log.details?.result_length} />}
                            {log.details?.tool_name === 'insight_forge' && <InsightDisplay result={parseInsightForge(log.details.result)} resultLength={log.details?.result_length} />}
                            {log.details?.tool_name === 'panorama_search' && <PanoramaDisplay result={parsePanorama(log.details.result)} resultLength={log.details?.result_length} />}
                            {log.details?.tool_name === 'quick_search' && <QuickSearchDisplay result={parseQuickSearch(log.details.result)} resultLength={log.details?.result_length} />}
                            {(!['interview_agents', 'insight_forge', 'panorama_search', 'quick_search'].includes(log.details?.tool_name)) && <pre className="raw-preview">{String(log.details?.result).substring(0, 300)}...</pre>}
                          </div>
                        ) : (
                          <div className="result-raw"><pre>{log.details?.result}</pre></div>
                        )}
                      </div>
                    )}

                    {log.action === 'llm_response' && (
                      <>
                        <div className="llm-meta">
                          <span className="meta-tag">Iteration {log.details?.iteration}</span>
                          <span className={`meta-tag ${log.details?.has_tool_calls ? 'active' : ''}`}>Tools: {log.details?.has_tool_calls ? 'Yes' : 'No'}</span>
                          <span className={`meta-tag ${log.details?.has_final_answer ? 'active final-answer' : ''}`}>Final: {log.details?.has_final_answer ? 'Yes' : 'No'}</span>
                        </div>
                        {log.details?.has_final_answer && (
                          <div className="final-answer-hint">
                            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="20 6 9 17 4 12"></polyline></svg>
                            <span>Section "{log.section_title}" content generated</span>
                          </div>
                        )}
                        {expandedLogs.has(log.timestamp) && log.details?.response && (
                          <div className="llm-content"><pre>{log.details.response}</pre></div>
                        )}
                      </>
                    )}

                    {log.action === 'report_complete' && (
                      <div className="complete-banner">
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
                        <span>Report Generation Complete</span>
                      </div>
                    )}
                  </div>

                  {(log.elapsed_seconds || (log.action === 'tool_call' && log.details?.parameters) || log.action === 'tool_result' || (log.action === 'llm_response' && log.details?.response)) && (
                    <div className="timeline-footer">
                      {log.elapsed_seconds ? <span className="elapsed-badge">+{log.elapsed_seconds.toFixed(1)}s</span> : <span className="elapsed-placeholder"></span>}
                      <div className="footer-actions">
                        {log.action === 'tool_call' && log.details?.parameters && (
                          <button className="action-btn" onClick={(e) => { e.stopPropagation(); toggleLogExpand(log); }}>
                            {expandedLogs.has(log.timestamp) ? 'Hide Params' : 'Show Params'}
                          </button>
                        )}
                        {log.action === 'tool_result' && (
                          <button className="action-btn" onClick={(e) => { e.stopPropagation(); toggleRawResult(log.timestamp, e); }}>
                            {showRawResult[log.timestamp] ? 'Structured View' : 'Raw Output'}
                          </button>
                        )}
                        {log.action === 'llm_response' && log.details?.response && (
                          <button className="action-btn" onClick={(e) => { e.stopPropagation(); toggleLogExpand(log); }}>
                            {expandedLogs.has(log.timestamp) ? 'Hide Response' : 'Show Response'}
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {agentLogs.length === 0 && !isComplete && (
              <div className="workflow-empty">
                <div className="empty-pulse"></div>
                <span>Waiting for agent activity...</span>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="console-logs">
        <div className="log-header">
          <span className="log-title">CONSOLE OUTPUT</span>
          <span className="log-id">{reportId || 'NO_REPORT'}</span>
        </div>
        <div className="log-content" ref={logContentRef}>
          {consoleLogs.map((log, idx) => (
            <div className="log-line" key={idx}>
              <span className={`log-msg ${log.includes('ERROR') ? 'error' : log.includes('WARNING') ? 'warning' : ''}`}>{log}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
