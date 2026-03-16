"use client";

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useRouter, useParams } from 'next/navigation';
import GraphPanel from '@/components/GraphPanel';
import Step1GraphBuild from '@/components/Step1GraphBuild';
import Step2EnvSetup from '@/components/Step2EnvSetup';
import { generateOntology, getProject, buildGraph, getTaskStatus, getGraphData } from '@/lib/api/graph';
import { usePendingUploadStore } from '@/store/pendingUpload';

import './MainView.css';

// Interfaces for our types
interface SystemLog {
  time: string;
  msg: string;
}

export default function MainView() {
  const router = useRouter();
  const params = useParams();
  const getPendingUpload = usePendingUploadStore((state) => state.getPendingUpload);
  const clearPendingUpload = usePendingUploadStore((state) => state.clearPendingUpload);

  // Layout State
  const [viewMode, setViewMode] = useState<'graph' | 'split' | 'workbench'>('split');
  
  // Step State
  const [currentStep, setCurrentStep] = useState<number>(1);
  const stepNames = ['Build Graph', 'Env Setup', 'Start Simulation', 'Generate Report', 'Deep Interaction'];

  // Data State
  const [currentProjectId, setCurrentProjectId] = useState<string>(params.projectId as string);
  const [loading, setLoading] = useState<boolean>(false);
  const [graphLoading, setGraphLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [projectData, setProjectData] = useState<any>(null);
  const [graphData, setGraphData] = useState<any>(null);
  const [currentPhase, setCurrentPhase] = useState<number>(-1); // -1: Upload, 0: Ontology, 1: Build, 2: Complete
  const [ontologyProgress, setOntologyProgress] = useState<{message: string} | null>(null);
  const [buildProgress, setBuildProgress] = useState<{progress: number, message?: string} | null>(null);
  const [systemLogs, setSystemLogs] = useState<SystemLog[]>([]);

  // Refs for polling timers
  const pollTimerRef = useRef<NodeJS.Timeout | null>(null);
  const graphPollTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Computed Layout Styles
  const leftPanelStyle = useMemo(() => {
    if (viewMode === 'graph') return { width: '100%', opacity: 1, transform: 'translateX(0)' };
    if (viewMode === 'workbench') return { width: '0%', opacity: 0, transform: 'translateX(-20px)' };
    return { width: '50%', opacity: 1, transform: 'translateX(0)' };
  }, [viewMode]);

  const rightPanelStyle = useMemo(() => {
    if (viewMode === 'workbench') return { width: '100%', opacity: 1, transform: 'translateX(0)' };
    if (viewMode === 'graph') return { width: '0%', opacity: 0, transform: 'translateX(20px)' };
    return { width: '50%', opacity: 1, transform: 'translateX(0)' };
  }, [viewMode]);

  const statusClass = useMemo(() => {
    if (error) return 'error';
    if (currentPhase >= 2) return 'completed';
    return 'processing';
  }, [error, currentPhase]);

  const statusText = useMemo(() => {
    if (error) return 'Error';
    if (currentPhase >= 2) return 'Ready';
    if (currentPhase === 1) return 'Building Graph';
    if (currentPhase === 0) return 'Generating Ontology';
    return 'Initializing';
  }, [error, currentPhase]);

  const addLog = useCallback((msg: string) => {
    const d = new Date();
    const time = d.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' }) + '.' + d.getMilliseconds().toString().padStart(3, '0');
    setSystemLogs(prev => {
      const newLogs = [...prev, { time, msg }];
      if (newLogs.length > 100) return newLogs.slice(-100);
      return newLogs;
    });
  }, []);

  const toggleMaximize = (target: 'graph' | 'workbench') => {
    if (viewMode === target) setViewMode('split');
    else setViewMode(target);
  };

  const handleNextStep = (stepParams: any = {}) => {
    if (currentStep < 5) {
      setCurrentStep(prev => prev + 1);
      addLog(`Entered Step ${currentStep + 1}: ${stepNames[currentStep]}`);
      
      if (currentStep + 1 === 3 && stepParams.maxRounds) {
        addLog(`Custom sim rounds: ${stepParams.maxRounds} rounds`);
      }
    }
  };

  const handleGoBack = () => {
    if (currentStep > 1) {
      setCurrentStep(prev => prev - 1);
      addLog(`Returned to Step ${currentStep - 1}: ${stepNames[currentStep - 2]}`);
    }
  };

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const stopGraphPolling = useCallback(() => {
    if (graphPollTimerRef.current) {
      clearInterval(graphPollTimerRef.current);
      graphPollTimerRef.current = null;
      addLog('Graph polling stopped.');
    }
  }, [addLog]);

  const fetchGraphData = useCallback(async (projId: string) => {
    try {
      const projRes = await getProject(projId);
      if (projRes && projRes.success && projRes.data.graph_id) {
        const gRes = await getGraphData(projRes.data.graph_id);
        if (gRes && gRes.success) {
          setGraphData(gRes.data);
          const nodeCount = gRes.data.node_count || gRes.data.nodes?.length || 0;
          const edgeCount = gRes.data.edge_count || gRes.data.edges?.length || 0;
          addLog(`Graph data refreshed. Nodes: ${nodeCount}, Edges: ${edgeCount}`);
        }
      }
    } catch (err) {
      console.warn('Graph fetch error:', err);
    }
  }, [addLog]);

  const startGraphPolling = useCallback((projId: string) => {
    addLog('Started polling for graph data...');
    fetchGraphData(projId);
    graphPollTimerRef.current = setInterval(() => fetchGraphData(projId), 10000);
  }, [addLog, fetchGraphData]);

  const loadGraph = useCallback(async (graphId: string) => {
    setGraphLoading(true);
    addLog(`Loading full graph data: ${graphId}`);
    try {
      const res = await getGraphData(graphId);
      if (res && res.success) {
        setGraphData(res.data);
        addLog('Graph data loaded successfully.');
      } else {
        addLog(`Failed to load graph data: ${res?.error}`);
      }
    } catch (e: any) {
      addLog(`Exception loading graph: ${e.message}`);
    } finally {
      setGraphLoading(false);
    }
  }, [addLog]);

  const pollTaskStatus = useCallback(async (taskId: string, projId: string) => {
    try {
      const res = await getTaskStatus(taskId);
      if (res && res.success) {
        const task = res.data;
        
        setBuildProgress(prev => {
          if (task.message && task.message !== prev?.message) {
            addLog(task.message);
          }
          return { progress: task.progress || 0, message: task.message };
        });
        
        if (task.status === 'completed') {
          addLog('Graph build task completed.');
          stopPolling();
          stopGraphPolling();
          setCurrentPhase(2);
          
          const projRes = await getProject(projId);
          if (projRes && projRes.success && projRes.data.graph_id) {
            setProjectData(projRes.data);
            await loadGraph(projRes.data.graph_id);
          }
        } else if (task.status === 'failed') {
          stopPolling();
          setError(task.error);
          addLog(`Graph build task failed: ${task.error}`);
        }
      }
    } catch (e) {
      console.error(e);
    }
  }, [addLog, loadGraph, stopGraphPolling, stopPolling]);

  const startPollingTask = useCallback((taskId: string, projId: string) => {
    pollTaskStatus(taskId, projId);
    pollTimerRef.current = setInterval(() => pollTaskStatus(taskId, projId), 2000);
  }, [pollTaskStatus]);

  const startBuildGraph = useCallback(async (projId: string) => {
    try {
      setCurrentPhase(1);
      setBuildProgress({ progress: 0, message: 'Starting build...' });
      addLog('Initiating graph build...');
      
      const res = await buildGraph({ project_id: projId });
      if (res && res.success) {
        addLog(`Graph build task started. Task ID: ${res.data.task_id}`);
        startGraphPolling(projId);
        startPollingTask(res.data.task_id, projId);
      } else {
        setError(res?.error || 'Failed');
        addLog(`Error starting build: ${res?.error}`);
      }
    } catch (err: any) {
      setError(err.message);
      addLog(`Exception in startBuildGraph: ${err.message}`);
    }
  }, [addLog, startGraphPolling, startPollingTask]);

  const updatePhaseByStatus = useCallback((status: string) => {
    switch (status) {
      case 'created':
      case 'ontology_generated': setCurrentPhase(0); break;
      case 'graph_building': setCurrentPhase(1); break;
      case 'graph_completed': setCurrentPhase(2); break;
      case 'failed': setError('Project failed'); break;
    }
  }, []);

  const loadProject = useCallback(async (projId: string) => {
    try {
      setLoading(true);
      addLog(`Loading project ${projId}...`);
      const res = await getProject(projId);
      if (res && res.success) {
        setProjectData(res.data);
        updatePhaseByStatus(res.data.status);
        addLog(`Project loaded. Status: ${res.data.status}`);
        
        if (res.data.status === 'ontology_generated' && !res.data.graph_id) {
          await startBuildGraph(projId);
        } else if (res.data.status === 'graph_building' && res.data.graph_build_task_id) {
          setCurrentPhase(1);
          startPollingTask(res.data.graph_build_task_id, projId);
          startGraphPolling(projId);
        } else if (res.data.status === 'graph_completed' && res.data.graph_id) {
          setCurrentPhase(2);
          await loadGraph(res.data.graph_id);
        }
      } else {
        setError(res?.error || 'Load Failed');
        addLog(`Error loading project: ${res?.error}`);
      }
    } catch (err: any) {
      setError(err.message);
      addLog(`Exception in loadProject: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }, [addLog, loadGraph, startBuildGraph, startGraphPolling, startPollingTask, updatePhaseByStatus]);

  const handleNewProject = useCallback(async () => {
    const pending = getPendingUpload();
    if (!pending.isPending || pending.files.length === 0) {
      setError('No pending files found.');
      addLog('Error: No pending files found for new project.');
      return;
    }
    
    try {
      setLoading(true);
      setCurrentPhase(0);
      setOntologyProgress({ message: 'Uploading and analyzing docs...' });
      addLog('Starting ontology generation: Uploading files...');
      
      const formData = new FormData();
      pending.files.forEach((f: File) => formData.append('files', f));
      formData.append('simulation_requirement', pending.simulationRequirement);
      
      const res = await generateOntology(formData);
      if (res && res.success) {
        clearPendingUpload();
        setCurrentProjectId(res.data.project_id);
        setProjectData(res.data);
        
        // Use replace to update URL without adding history
        router.replace(`/process/${res.data.project_id}`);
        setOntologyProgress(null);
        addLog(`Ontology generated successfully for project ${res.data.project_id}`);
        await startBuildGraph(res.data.project_id);
      } else {
        setError(res?.error || 'Ontology generation failed');
        addLog(`Error generating ontology: ${res?.error || 'Unknown'}`);
      }
    } catch (err: any) {
      setError(err.message);
      addLog(`Exception in handleNewProject: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }, [addLog, clearPendingUpload, getPendingUpload, router, startBuildGraph]);

  const initProject = useCallback(async () => {
    addLog('Project view initialized.');
    if (currentProjectId === 'new') {
      await handleNewProject();
    } else {
      await loadProject(currentProjectId);
    }
  }, [addLog, currentProjectId, handleNewProject, loadProject]);

  useEffect(() => {
    initProject();
    
    return () => {
      stopPolling();
      stopGraphPolling();
    };
  }, []); // Run once on mount

  const refreshGraph = () => {
    if (projectData?.graph_id) {
      addLog('Manual graph refresh triggered.');
      loadGraph(projectData.graph_id);
    }
  };

  return (
    <div className="main-view">
      {/* Header */}
      <header className="app-header">
        <div className="header-left">
          <div className="brand" onClick={() => router.push('/')}>MIROFISH</div>
        </div>
        
        <div className="header-center">
          <div className="view-switcher">
            {(['graph', 'split', 'workbench'] as const).map(mode => (
              <button 
                key={mode}
                className={`switch-btn ${viewMode === mode ? 'active' : ''}`}
                onClick={() => setViewMode(mode)}
              >
                {{ graph: 'Graph', split: 'Split', workbench: 'Console' }[mode]}
              </button>
            ))}
          </div>
        </div>

        <div className="header-right">
          <div className="workflow-step">
            <span className="step-num">Step {currentStep}/5</span>
            <span className="step-name">{stepNames[currentStep - 1]}</span>
          </div>
          <div className="step-divider"></div>
          <span className={`status-indicator ${statusClass}`}>
            <span className="dot"></span>
            {statusText}
          </span>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="content-area">
        {/* Left Panel: Graph */}
        <div className="panel-wrapper left" style={leftPanelStyle}>
          <GraphPanel 
            graphData={graphData}
            loading={graphLoading}
            currentPhase={currentPhase}
            isSimulating={false}
            onRefresh={refreshGraph}
            onToggleMaximize={() => toggleMaximize('graph')}
          />
        </div>

        {/* Right Panel: Step Components */}
        <div className="panel-wrapper right" style={rightPanelStyle}>
          {currentStep === 1 && (
            <Step1GraphBuild 
              currentPhase={currentPhase}
              projectData={projectData}
              ontologyProgress={ontologyProgress}
              buildProgress={buildProgress}
              graphData={graphData}
              systemLogs={systemLogs}
              onNextStep={handleNextStep}
            />
          )}
          {currentStep === 2 && (
            <Step2EnvSetup
              simulationId={projectData?.simulation_id}
              projectData={projectData}
              graphData={graphData}
              systemLogs={systemLogs}
              onGoBack={handleGoBack}
              onNextStep={handleNextStep}
              onAddLog={addLog}
              onUpdateStatus={(status: string) => addLog(`Status: ${status}`)}
            />
          )}
        </div>
      </main>
    </div>
  );
}
