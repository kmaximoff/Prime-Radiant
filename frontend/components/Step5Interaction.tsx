import React, { useState, useEffect, useRef, useCallback } from 'react';
import { chatWithReport, getReport, getAgentLog } from '../lib/api/report';
import { interviewAgents, getSimulationProfilesRealtime } from '../lib/api/simulation';
import { renderMarkdown } from './ReportSubComponents';
import './Step5Interaction.css';

interface Step5InteractionProps {
  reportId?: string;
  simulationId?: string;
  onAddLog?: (msg: string) => void;
  onUpdateStatus?: (status: string) => void;
}

export default function Step5Interaction({ reportId, simulationId, onAddLog = () => {} }: Step5InteractionProps) {
  const [activeTab, setActiveTab] = useState<'chat' | 'survey'>('chat');
  const [chatTarget, setChatTarget] = useState<'report_agent' | 'agent'>('report_agent');
  const [showAgentDropdown, setShowAgentDropdown] = useState(false);
  const [selectedAgent, setSelectedAgent] = useState<any>(null);
  const [selectedAgentIndex, setSelectedAgentIndex] = useState<number | null>(null);
  const [showFullProfile, setShowFullProfile] = useState(true);
  const [showToolsDetail, setShowToolsDetail] = useState(true);

  // Chat State
  const [chatInput, setChatInput] = useState('');
  const [chatHistory, setChatHistory] = useState<any[]>([]);
  const [chatHistoryCache, setChatHistoryCache] = useState<Record<string, any[]>>({});
  const [isSending, setIsSending] = useState(false);

  // Survey State
  const [selectedAgents, setSelectedAgents] = useState<Set<number>>(new Set());
  const [surveyQuestion, setSurveyQuestion] = useState('');
  const [surveyResults, setSurveyResults] = useState<any[]>([]);
  const [isSurveying, setIsSurveying] = useState(false);

  // Report Data
  const [reportOutline, setReportOutline] = useState<any>(null);
  const [generatedSections, setGeneratedSections] = useState<Record<number, string>>({});
  const [collapsedSections, setCollapsedSections] = useState<Set<number>>(new Set());
  const [profiles, setProfiles] = useState<any[]>([]);

  const chatMessagesRef = useRef<HTMLDivElement>(null);

  // Ref to detect clicks outside dropdown
  const dropdownRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowAgentDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const formatTime = (timestamp: string) => {
    if (!timestamp) return '';
    try {
      return new Date(timestamp).toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  };

  const saveChatHistory = () => {
    if (chatHistory.length === 0) return;
    if (chatTarget === 'report_agent') {
      setChatHistoryCache(prev => ({ ...prev, 'report_agent': [...chatHistory] }));
    } else if (selectedAgentIndex !== null) {
      setChatHistoryCache(prev => ({ ...prev, [`agent_${selectedAgentIndex}`]: [...chatHistory] }));
    }
  };

  const selectReportAgentChat = () => {
    saveChatHistory();
    setActiveTab('chat');
    setChatTarget('report_agent');
    setSelectedAgent(null);
    setSelectedAgentIndex(null);
    setShowAgentDropdown(false);
    setChatHistory(chatHistoryCache['report_agent'] || []);
  };

  const selectSurveyTab = () => {
    setActiveTab('survey');
    setSelectedAgent(null);
    setSelectedAgentIndex(null);
    setShowAgentDropdown(false);
  };

  const toggleAgentDropdown = () => {
    setShowAgentDropdown(prev => !prev);
    if (!showAgentDropdown) {
      setActiveTab('chat');
      setChatTarget('agent');
    }
  };

  const selectAgent = (agent: any, idx: number) => {
    saveChatHistory();
    setSelectedAgent(agent);
    setSelectedAgentIndex(idx);
    setChatTarget('agent');
    setShowAgentDropdown(false);
    setChatHistory(chatHistoryCache[`agent_${idx}`] || []);
    onAddLog(`Selected Agent: ${agent.username}`);
  };

  const scrollToBottom = () => {
    setTimeout(() => {
      if (chatMessagesRef.current) {
        chatMessagesRef.current.scrollTop = chatMessagesRef.current.scrollHeight;
      }
    }, 10);
  };

  const sendToReportAgent = async (message: string) => {
    onAddLog(`Sending to Report Agent: ${message.substring(0, 50)}...`);
    
    // Build history
    const historyForApi = chatHistory
      .filter((msg: any) => msg.role !== 'user' || msg.content !== message)
      .slice(-10)
      .map((msg: any) => ({ role: msg.role, content: msg.content }));

    const res = await chatWithReport({
      simulation_id: simulationId,
      message: message,
      chat_history: historyForApi
    });

    if (res.success && res.data) {
      setChatHistory(prev => [
        ...prev, 
        { role: 'assistant', content: res.data.response || res.data.answer || 'No response', timestamp: new Date().toISOString() }
      ]);
      onAddLog('Report Agent responded');
    } else {
      throw new Error(res.error || 'Request failed');
    }
  };

  const sendToAgent = async (message: string) => {
    if (!selectedAgent || selectedAgentIndex === null) {
      throw new Error('Please select an agent first');
    }

    onAddLog(`Sending to ${selectedAgent.username}: ${message.substring(0, 50)}...`);

    let prompt = message;
    if (chatHistory.length > 1) {
      const historyContext = chatHistory
        .filter((msg: any) => msg.content !== message)
        .slice(-6)
        .map((msg: any) => `${msg.role === 'user' ? 'Me' : 'You'}: ${msg.content}`)
        .join('\n');
      prompt = `Here is our conversation so far:\n${historyContext}\n\nNow my new question is: ${message}`;
    }

    const res = await interviewAgents({
      simulation_id: simulationId,
      interviews: [{ agent_id: selectedAgentIndex, prompt: prompt }]
    });

    if (res.success && res.data) {
      const resultData = res.data.result || res.data;
      const resultsDict = resultData.results || resultData;
      let responseContent = null;
      const agentId = selectedAgentIndex;

      if (typeof resultsDict === 'object' && !Array.isArray(resultsDict)) {
        const redditKey = `reddit_${agentId}`;
        const twitterKey = `twitter_${agentId}`;
        const agentResult = resultsDict[redditKey] || resultsDict[twitterKey] || Object.values(resultsDict)[0] as any;
        if (agentResult) {
          responseContent = agentResult.response || agentResult.answer;
        }
      } else if (Array.isArray(resultsDict) && resultsDict.length > 0) {
        responseContent = resultsDict[0].response || resultsDict[0].answer;
      }

      if (responseContent) {
        setChatHistory(prev => [
          ...prev, 
          { role: 'assistant', content: responseContent, timestamp: new Date().toISOString() }
        ]);
        onAddLog(`${selectedAgent.username} responded`);
      } else {
        throw new Error('No response data');
      }
    } else {
      throw new Error(res.error || 'Request failed');
    }
  };

  const handleSendMessage = async () => {
    if (!chatInput.trim() || isSending) return;
    const message = chatInput.trim();
    setChatInput('');

    setChatHistory(prev => [...prev, { role: 'user', content: message, timestamp: new Date().toISOString() }]);
    scrollToBottom();
    setIsSending(true);

    try {
      if (chatTarget === 'report_agent') {
        await sendToReportAgent(message);
      } else {
        await sendToAgent(message);
      }
    } catch (err: any) {
      onAddLog(`Send failed: ${err.message}`);
      setChatHistory(prev => [...prev, { role: 'assistant', content: `Sorry, an error occurred: ${err.message}`, timestamp: new Date().toISOString() }]);
    } finally {
      setIsSending(false);
      scrollToBottom();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const toggleAgentSelection = (idx: number) => {
    setSelectedAgents(prev => {
      const newSet = new Set(prev);
      if (newSet.has(idx)) newSet.delete(idx);
      else newSet.add(idx);
      return newSet;
    });
  };

  const selectAllAgents = () => {
    const newSet = new Set<number>();
    profiles.forEach((_, idx) => newSet.add(idx));
    setSelectedAgents(newSet);
  };

  const clearAgentSelection = () => {
    setSelectedAgents(new Set());
  };

  const submitSurvey = async () => {
    if (selectedAgents.size === 0 || !surveyQuestion.trim()) return;

    setIsSurveying(true);
    onAddLog(`Sending survey to ${selectedAgents.size} agents...`);

    try {
      const interviews = Array.from(selectedAgents).map(idx => ({
        agent_id: idx,
        prompt: surveyQuestion.trim()
      }));

      const res = await interviewAgents({
        simulation_id: simulationId,
        interviews: interviews
      });

      if (res.success && res.data) {
        const resultData = res.data.result || res.data;
        const resultsDict = resultData.results || resultData;
        const surveyResultsList = [];

        for (const interview of interviews) {
          const agentIdx = interview.agent_id;
          const agent = profiles[agentIdx];
          let responseContent = 'No Response';

          if (typeof resultsDict === 'object' && !Array.isArray(resultsDict)) {
            const redditKey = `reddit_${agentIdx}`;
            const twitterKey = `twitter_${agentIdx}`;
            const agentResult = resultsDict[redditKey] || resultsDict[twitterKey] as any;
            if (agentResult) responseContent = agentResult.response || agentResult.answer || 'No Response';
          } else if (Array.isArray(resultsDict)) {
            const matchedResult = resultsDict.find((r: any) => r.agent_id === agentIdx);
            if (matchedResult) responseContent = matchedResult.response || matchedResult.answer || 'No Response';
          }

          surveyResultsList.push({
            agent_id: agentIdx,
            agent_name: agent?.username || `Agent ${agentIdx}`,
            profession: agent?.profession,
            question: surveyQuestion.trim(),
            answer: responseContent
          });
        }

        setSurveyResults(surveyResultsList);
        onAddLog(`Received ${surveyResultsList.length} responses`);
      } else {
        throw new Error(res.error || 'Request failed');
      }
    } catch (err: any) {
      onAddLog(`Survey failed: ${err.message}`);
    } finally {
      setIsSurveying(false);
    }
  };

  const loadAgentLogs = async () => {
    if (!reportId) return;
    try {
      const res = await getAgentLog(reportId, 0);
      if (res.success && res.data) {
        const logs = res.data.logs || [];
        const newGeneratedSections: Record<number, string> = {};
        
        logs.forEach((log: any) => {
          if (log.action === 'planning_complete' && log.details?.outline) {
            setReportOutline(log.details.outline);
          }
          if (log.action === 'section_complete' && log.section_index < 100 && log.details?.content) {
            newGeneratedSections[log.section_index] = log.details.content;
          }
        });
        setGeneratedSections(newGeneratedSections);
        onAddLog('Report data loaded');
      }
    } catch (err: any) {
      onAddLog(`Failed to load report logs: ${err.message}`);
    }
  };

  const loadReportData = async () => {
    if (!reportId) return;
    try {
      onAddLog(`Loading report data: ${reportId}`);
      const reportRes = await getReport(reportId);
      if (reportRes.success && reportRes.data) {
        await loadAgentLogs();
      }
    } catch (err: any) {
      onAddLog(`Failed to load report: ${err.message}`);
    }
  };

  const loadProfiles = async () => {
    if (!simulationId) return;
    try {
      const res = await getSimulationProfilesRealtime(simulationId, 'reddit');
      if (res.success && res.data) {
        setProfiles(res.data.profiles || []);
        onAddLog(`Loaded ${res.data.profiles?.length || 0} agents`);
      }
    } catch (err: any) {
      onAddLog(`Failed to load agents: ${err.message}`);
    }
  };

  useEffect(() => {
    onAddLog('Step 5 Interaction initialized');
    if (reportId) loadReportData();
    if (simulationId) loadProfiles();
  }, [reportId, simulationId]);

  // Handle caching chat logs cleanly
  useEffect(() => {
    return () => {
      saveChatHistory();
    };
  }, [chatHistory, chatTarget, selectedAgentIndex]);

  return (
    <div className="interaction-panel">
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
                  const isCompleted = !!generatedSections[idx + 1];
                  const isCollapsed = collapsedSections.has(idx);

                  return (
                    <div key={idx} className={`report-section-item ${isCompleted ? 'is-completed' : ''}`}>
                      <div className={`section-header-row ${isCompleted ? 'clickable' : ''}`} onClick={() => {
                        if (!isCompleted) return;
                        setCollapsedSections(prev => {
                          const newSet = new Set(prev);
                          if (newSet.has(idx)) newSet.delete(idx);
                          else newSet.add(idx);
                          return newSet;
                        });
                      }}>
                        <span className="section-number">{String(idx + 1).padStart(2, '0')}</span>
                        <h3 className="section-title">{section.title}</h3>
                        {isCompleted && (
                          <svg className={`collapse-icon ${isCollapsed ? 'is-collapsed' : ''}`} viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
                            <polyline points="6 9 12 15 18 9"></polyline>
                          </svg>
                        )}
                      </div>
                      
                      {!isCollapsed && isCompleted && (
                        <div className="section-body">
                          <div className="generated-content" dangerouslySetInnerHTML={{ __html: renderMarkdown(generatedSections[idx + 1]) }}></div>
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

        <div className="right-panel">
          <div className="action-bar">
            <div className="action-bar-header">
              <svg className="action-bar-icon" viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
              </svg>
              <div className="action-bar-text">
                <span className="action-bar-title">Interactive Tools</span>
                <span className="action-bar-subtitle mono">{profiles.length} agents available</span>
              </div>
            </div>
            
            <div className="action-bar-tabs">
              <button className={`tab-pill ${activeTab === 'chat' && chatTarget === 'report_agent' ? 'active' : ''}`} onClick={selectReportAgentChat}>
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"></path>
                </svg>
                <span>Chat with Report</span>
              </button>
              
              {profiles.length > 0 && (
                <div className="agent-dropdown" ref={dropdownRef}>
                  <button className={`tab-pill agent-pill ${activeTab === 'chat' && chatTarget === 'agent' ? 'active' : ''}`} onClick={toggleAgentDropdown}>
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                      <circle cx="12" cy="7" r="4"></circle>
                    </svg>
                    <span>{selectedAgent ? selectedAgent.username : 'Interview an Agent'}</span>
                    <svg className={`dropdown-arrow ${showAgentDropdown ? 'open' : ''}`} viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2">
                      <polyline points="6 9 12 15 18 9"></polyline>
                    </svg>
                  </button>
                  {showAgentDropdown && (
                    <div className="dropdown-menu">
                      <div className="dropdown-header">Select an Agent to Interview</div>
                      {profiles.map((agent, idx) => (
                        <div key={idx} className="dropdown-item" onClick={() => selectAgent(agent, idx)}>
                          <div className="agent-avatar">{(agent.username || 'A')[0]}</div>
                          <div className="agent-info">
                            <span className="agent-name">{agent.username}</span>
                            <span className="agent-role">{agent.profession || 'Unknown'}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
              
              <div className="tab-divider"></div>
              
              <button className={`tab-pill survey-pill ${activeTab === 'survey' ? 'active' : ''}`} onClick={selectSurveyTab}>
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M9 11l3 3L22 4"></path>
                  <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>
                </svg>
                <span>Send Survey to World</span>
              </button>
            </div>
          </div>

          {activeTab === 'chat' && (
            <div className="chat-container">
              {chatTarget === 'report_agent' && (
                <div className="report-agent-tools-card">
                  <div className="tools-card-header">
                    <div className="tools-card-avatar">R</div>
                    <div className="tools-card-info">
                      <div className="tools-card-name">Report Agent - Chat</div>
                      <div className="tools-card-subtitle">An interactive dialogue interface with the Report Agent, with access to 4 expert tools and full MiroFish memory.</div>
                    </div>
                    <button className="tools-card-toggle" onClick={() => setShowToolsDetail(!showToolsDetail)}>
                      <svg className={showToolsDetail ? 'is-expanded' : ''} viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
                        <polyline points="6 9 12 15 18 9"></polyline>
                      </svg>
                    </button>
                  </div>
                  {showToolsDetail && (
                    <div className="tools-card-body">
                      <div className="tools-grid">
                        <div className="tool-item tool-purple">
                          <div className="tool-icon-wrapper"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.5V17a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-2.5A7 7 0 0 0 12 2z"></path></svg></div>
                          <div className="tool-content"><div className="tool-name">InsightForge</div><div className="tool-desc">Deep causal analysis across local and global memories connecting simulated worlds.</div></div>
                        </div>
                        <div className="tool-item tool-blue">
                          <div className="tool-icon-wrapper"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"></circle><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg></div>
                          <div className="tool-content"><div className="tool-name">PanoramaSearch</div><div className="tool-desc">Graph-based bread-first topological search for event ripples and info diffusion paths.</div></div>
                        </div>
                        <div className="tool-item tool-orange">
                          <div className="tool-icon-wrapper"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg></div>
                          <div className="tool-content"><div className="tool-name">QuickSearch</div><div className="tool-desc">Instant retrieval powered by GraphRAG for focused extraction of node properties and facts.</div></div>
                        </div>
                        <div className="tool-item tool-green">
                          <div className="tool-icon-wrapper"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"></path></svg></div>
                          <div className="tool-content"><div className="tool-name">InterviewAgent</div><div className="tool-desc">Conduct parallel, spontaneous multi-turn interviews with arbitrary agents in the simulation.</div></div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {chatTarget === 'agent' && selectedAgent && (
                <div className="agent-profile-card">
                  <div className="profile-card-header">
                    <div className="profile-card-avatar">{(selectedAgent.username || 'A')[0]}</div>
                    <div className="profile-card-info">
                      <div className="profile-card-name">{selectedAgent.username}</div>
                      <div className="profile-card-meta">
                        {selectedAgent.name && <span className="profile-card-handle">@{selectedAgent.name}</span>}
                        <span className="profile-card-profession">{selectedAgent.profession || 'Unknown'}</span>
                      </div>
                    </div>
                    <button className="profile-card-toggle" onClick={() => setShowFullProfile(!showFullProfile)}>
                      <svg className={showFullProfile ? 'is-expanded' : ''} viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="6 9 12 15 18 9"></polyline></svg>
                    </button>
                  </div>
                  {showFullProfile && selectedAgent.bio && (
                    <div className="profile-card-body">
                      <div className="profile-card-bio">
                        <div className="profile-card-label">Bio</div>
                        <p>{selectedAgent.bio}</p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="chat-messages" ref={chatMessagesRef}>
                {chatHistory.length === 0 && (
                  <div className="chat-empty">
                    <div className="empty-icon">
                      <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
                    </div>
                    <p className="empty-text">
                      {chatTarget === 'report_agent' ? 'Chat with the Report Agent to deep dive into the insights.' : 'Interview the agent to learn about their perspectives.'}
                    </p>
                  </div>
                )}
                
                {chatHistory.map((msg, idx) => (
                  <div key={idx} className={`chat-message ${msg.role}`}>
                    <div className="message-avatar">
                      {msg.role === 'user' ? <span>U</span> : <span>{chatTarget === 'report_agent' ? 'R' : (selectedAgent?.username?.[0] || 'A')}</span>}
                    </div>
                    <div className="message-content">
                      <div className="message-header">
                        <span className="sender-name">
                          {msg.role === 'user' ? 'You' : (chatTarget === 'report_agent' ? 'Report Agent' : (selectedAgent?.username || 'Agent'))}
                        </span>
                        <span className="message-time">{formatTime(msg.timestamp)}</span>
                      </div>
                      <div className="message-text" dangerouslySetInnerHTML={{ __html: renderMarkdown(msg.content) }}></div>
                    </div>
                  </div>
                ))}

                {isSending && (
                  <div className="chat-message assistant">
                    <div className="message-avatar">
                      <span>{chatTarget === 'report_agent' ? 'R' : (selectedAgent?.username?.[0] || 'A')}</span>
                    </div>
                    <div className="message-content">
                      <div className="typing-indicator"><span></span><span></span><span></span></div>
                    </div>
                  </div>
                )}
              </div>

              <div className="chat-input-area">
                <textarea
                  value={chatInput}
                  onChange={e => setChatInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  className="chat-input"
                  placeholder="Type your message..."
                  disabled={isSending || (!selectedAgent && chatTarget === 'agent')}
                  rows={1}
                ></textarea>
                <button
                  className="send-btn"
                  onClick={handleSendMessage}
                  disabled={!chatInput.trim() || isSending || (!selectedAgent && chatTarget === 'agent')}
                >
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>
                </button>
              </div>
            </div>
          )}

          {activeTab === 'survey' && (
            <div className="survey-container">
              <div className="survey-setup">
                <div className="setup-section">
                  <div className="section-header">
                    <span className="section-title">Select Survey Targets</span>
                    <span className="selection-count">Selected {selectedAgents.size} / {profiles.length}</span>
                  </div>
                  <div className="agents-grid">
                    {profiles.map((agent, idx) => (
                      <label key={idx} className={`agent-checkbox ${selectedAgents.has(idx) ? 'checked' : ''}`}>
                        <input type="checkbox" checked={selectedAgents.has(idx)} onChange={() => toggleAgentSelection(idx)} />
                        <div className="checkbox-avatar">{(agent.username || 'A')[0]}</div>
                        <div className="checkbox-info">
                          <span className="checkbox-name">{agent.username}</span>
                          <span className="checkbox-role">{agent.profession || 'Unknown'}</span>
                        </div>
                        <div className="checkbox-indicator">
                          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="3"><polyline points="20 6 9 17 4 12"></polyline></svg>
                        </div>
                      </label>
                    ))}
                  </div>
                  <div className="selection-actions">
                    <button className="action-link" onClick={selectAllAgents}>Select All</button>
                    <span className="action-divider">|</span>
                    <button className="action-link" onClick={clearAgentSelection}>Clear</button>
                  </div>
                </div>

                <div className="setup-section">
                  <div className="section-header"><span className="section-title">Survey Question</span></div>
                  <textarea
                    value={surveyQuestion}
                    onChange={e => setSurveyQuestion(e.target.value)}
                    className="survey-input"
                    placeholder="Enter the question you want to broadcast to all selected agents..."
                    rows={3}
                  ></textarea>
                </div>

                <button
                  className="survey-submit-btn"
                  disabled={selectedAgents.size === 0 || !surveyQuestion.trim() || isSurveying}
                  onClick={submitSurvey}
                >
                  {isSurveying ? <span className="loading-spinner"></span> : <span>Send Survey</span>}
                </button>
              </div>

              {surveyResults.length > 0 && (
                <div className="survey-results">
                  <div className="results-header">
                    <span className="results-title">Survey Results</span>
                    <span className="results-count">{surveyResults.length} Responses</span>
                  </div>
                  <div className="results-list">
                    {surveyResults.map((result, idx) => (
                      <div key={idx} className="result-card">
                        <div className="result-header">
                          <div className="result-avatar">{(result.agent_name || 'A')[0]}</div>
                          <div className="result-info">
                            <span className="result-name">{result.agent_name}</span>
                            <span className="result-role">{result.profession || 'Unknown'}</span>
                          </div>
                        </div>
                        <div className="result-question">
                          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"></circle><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>
                          <span>{result.question}</span>
                        </div>
                        <div className="result-answer" dangerouslySetInnerHTML={{ __html: renderMarkdown(result.answer) }}></div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
