"use client";

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { createSimulation } from '@/lib/api/simulation';
import './Step1GraphBuild.css';

interface OntologyItem {
  name: string;
  description?: string;
  itemType: 'entity' | 'relation';
  attributes?: { name: string; type: string; description: string }[];
  examples?: string[];
  source_targets?: { source: string; target: string }[];
}

interface Step1GraphBuildProps {
  currentPhase: number;
  projectData: any;
  ontologyProgress: { message?: string } | null;
  buildProgress: { progress: number; message?: string } | null;
  graphData: any;
  systemLogs: { time: string; msg: string }[];
}

export default function Step1GraphBuild({
  currentPhase,
  projectData,
  ontologyProgress,
  buildProgress,
  graphData,
  systemLogs
}: Step1GraphBuildProps) {
  const router = useRouter();
  
  const [selectedOntologyItem, setSelectedOntologyItem] = useState<OntologyItem | null>(null);
  const [creatingSimulation, setCreatingSimulation] = useState(false);
  
  const logContentRef = useRef<HTMLDivElement>(null);

  // Auto-scroll logs
  useEffect(() => {
    if (logContentRef.current) {
      logContentRef.current.scrollTop = logContentRef.current.scrollHeight;
    }
  }, [systemLogs]);

  const selectOntologyItem = (item: any, type: 'entity' | 'relation') => {
    setSelectedOntologyItem({ ...item, itemType: type });
  };

  const handleEnterEnvSetup = async () => {
    if (!projectData?.project_id || !projectData?.graph_id) {
      console.error('Missing project or graph information');
      return;
    }
    
    setCreatingSimulation(true);
    
    try {
      const res = await createSimulation({
        project_id: projectData.project_id,
        graph_id: projectData.graph_id,
        enable_twitter: true,
        enable_reddit: true
      });
      
      if (res && res.success && res.data?.simulation_id) {
        router.push(`/simulation/${res.data.simulation_id}`);
      } else {
        console.error('Simulation creation failed:', res?.error);
        alert(`Simulation creation failed: ${res?.error || 'Unknown error'}`);
      }
    } catch (err: any) {
      console.error('Simulation creation exception:', err);
      alert(`Simulation creation exception: ${err.message}`);
    } finally {
      setCreatingSimulation(false);
    }
  };

  const graphStats = useMemo(() => {
    const nodes = graphData?.node_count || graphData?.nodes?.length || 0;
    const edges = graphData?.edge_count || graphData?.edges?.length || 0;
    const types = projectData?.ontology?.entity_types?.length || 0;
    return { nodes, edges, types };
  }, [graphData, projectData]);

  return (
    <div className="workbench-panel">
      <div className="scroll-container">
        
        {/* Step 01: Ontology */}
        <div className={`step-card ${currentPhase === 0 ? 'active' : ''} ${currentPhase > 0 ? 'completed' : ''}`}>
          <div className="card-header">
            <div className="step-info">
              <span className="step-num">01</span>
              <span className="step-title">Generate Ontology</span>
            </div>
            <div className="step-status">
              {currentPhase > 0 ? (
                <span className="badge success">Completed</span>
              ) : currentPhase === 0 ? (
                <span className="badge processing">Generating</span>
              ) : (
                <span className="badge pending">Pending</span>
              )}
            </div>
          </div>
          
          <div className="card-content">
            <p className="api-note">POST /api/graph/ontology/generate</p>
            <p className="description">
              LLM analyzes document contents and simulation requirements to extract realistic seeds and automatically generate applicable ontology structures.
            </p>

            {/* Loading / Progress */}
            {currentPhase === 0 && ontologyProgress && (
              <div className="progress-section">
                <div className="spinner-sm"></div>
                <span>{ontologyProgress.message || 'Analyzing documents...'}</span>
              </div>
            )}

            {/* Detail Overlay */}
            {selectedOntologyItem && (
              <div className="ontology-detail-overlay">
                <div className="detail-header">
                   <div className="detail-title-group">
                      <span className="detail-type-badge">
                        {selectedOntologyItem.itemType === 'entity' ? 'ENTITY' : 'RELATION'}
                      </span>
                      <span className="detail-name">{selectedOntologyItem.name}</span>
                   </div>
                   <button className="close-btn" onClick={() => setSelectedOntologyItem(null)}>×</button>
                </div>
                <div className="detail-body">
                   <div className="detail-desc">{selectedOntologyItem.description}</div>
                   
                   {/* Attributes */}
                   {selectedOntologyItem.attributes && selectedOntologyItem.attributes.length > 0 && (
                     <div className="detail-section">
                        <span className="section-label">ATTRIBUTES</span>
                        <div className="attr-list">
                           {selectedOntologyItem.attributes.map(attr => (
                             <div key={attr.name} className="attr-item">
                                <span className="attr-name">{attr.name}</span>
                                <span className="attr-type">({attr.type})</span>
                                <span className="attr-desc">{attr.description}</span>
                             </div>
                           ))}
                        </div>
                     </div>
                   )}

                   {/* Examples (Entity) */}
                   {selectedOntologyItem.examples && selectedOntologyItem.examples.length > 0 && (
                     <div className="detail-section">
                        <span className="section-label">EXAMPLES</span>
                        <div className="example-list">
                           {selectedOntologyItem.examples.map(ex => (
                             <span key={ex} className="example-tag">{ex}</span>
                           ))}
                        </div>
                     </div>
                   )}

                   {/* Source/Target (Relation) */}
                   {selectedOntologyItem.source_targets && selectedOntologyItem.source_targets.length > 0 && (
                     <div className="detail-section">
                        <span className="section-label">CONNECTIONS</span>
                        <div className="conn-list">
                           {selectedOntologyItem.source_targets.map((conn, idx) => (
                             <div key={idx} className="conn-item">
                                <span className="conn-node">{conn.source}</span>
                                <span className="conn-arrow">→</span>
                                <span className="conn-node">{conn.target}</span>
                             </div>
                           ))}
                        </div>
                     </div>
                   )}
                </div>
              </div>
            )}

            {/* Generated Entity Tags */}
            {projectData?.ontology?.entity_types && (
              <div className={`tags-container ${selectedOntologyItem ? 'dimmed' : ''}`}>
                <span className="tag-label">GENERATED ENTITY TYPES</span>
                <div className="tags-list">
                  {projectData.ontology.entity_types.map((entity: any) => (
                    <span 
                      key={entity.name} 
                      className="entity-tag clickable"
                      onClick={() => selectOntologyItem(entity, 'entity')}
                    >
                      {entity.name}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Generated Relation Tags */}
            {projectData?.ontology?.edge_types && (
              <div className={`tags-container ${selectedOntologyItem ? 'dimmed' : ''}`}>
                <span className="tag-label">GENERATED RELATION TYPES</span>
                <div className="tags-list">
                  {projectData.ontology.edge_types.map((rel: any) => (
                    <span 
                      key={rel.name} 
                      className="entity-tag clickable"
                      onClick={() => selectOntologyItem(rel, 'relation')}
                    >
                      {rel.name}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Step 02: Graph Build */}
        <div className={`step-card ${currentPhase === 1 ? 'active' : ''} ${currentPhase > 1 ? 'completed' : ''}`}>
          <div className="card-header">
            <div className="step-info">
              <span className="step-num">02</span>
              <span className="step-title">Build GraphRAG</span>
            </div>
            <div className="step-status">
              {currentPhase > 1 ? (
                <span className="badge success">Completed</span>
              ) : currentPhase === 1 ? (
                <span className="badge processing">{buildProgress?.progress || 0}%</span>
              ) : (
                <span className="badge pending">Pending</span>
              )}
            </div>
          </div>

          <div className="card-content">
            <p className="api-note">POST /api/graph/build</p>
            <p className="description">
              Based on the generated ontology, the document is automatically chunked and passed to Zep to build a knowledge graph, extracting entities and relations to form chronological memory and community summaries.
            </p>
            
            {/* Stats Cards */}
            <div className="stats-grid">
              <div className="stat-card">
                <span className="stat-value">{graphStats.nodes}</span>
                <span className="stat-label">Entity Nodes</span>
              </div>
              <div className="stat-card">
                <span className="stat-value">{graphStats.edges}</span>
                <span className="stat-label">Relation Edges</span>
              </div>
              <div className="stat-card">
                <span className="stat-value">{graphStats.types}</span>
                <span className="stat-label">Schema Types</span>
              </div>
            </div>
          </div>
        </div>

        {/* Step 03: Complete */}
        <div className={`step-card ${currentPhase === 2 ? 'active' : ''} ${currentPhase >= 2 ? 'completed' : ''}`}>
          <div className="card-header">
            <div className="step-info">
              <span className="step-num">03</span>
              <span className="step-title">Build Completed</span>
            </div>
            <div className="step-status">
              {currentPhase >= 2 && <span className="badge accent">Ready</span>}
            </div>
          </div>
          
          <div className="card-content">
            <p className="api-note">POST /api/simulation/create</p>
            <p className="description">Graph build is complete. Please proceed to the next step for environment setup.</p>
            <button 
              className="action-btn" 
              disabled={currentPhase < 2 || creatingSimulation}
              onClick={handleEnterEnvSetup}
            >
              {creatingSimulation ? (
                <><span className="spinner-sm"></span> Creating...</>
              ) : (
                'Enter Environment Setup ➝'
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Info / Logs */}
      <div className="system-logs">
        <div className="log-header">
          <span className="log-title">SYSTEM DASHBOARD</span>
          <span className="log-id">{projectData?.project_id || 'NO_PROJECT'}</span>
        </div>
        <div className="log-content" ref={logContentRef}>
          {systemLogs.map((log, idx) => (
            <div className="log-line" key={idx}>
              <span className="log-time">{log.time}</span>
              <span className="log-msg">{log.msg}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
