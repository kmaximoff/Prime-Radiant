"use client";

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { getSimulationHistory } from '@/lib/api/simulation';

import './HistoryDatabase.css';

interface ProjectFile {
  filename: string;
}

interface Project {
  project_id?: string;
  simulation_id: string;
  report_id?: string;
  simulation_requirement: string;
  created_at: string;
  current_round?: number;
  total_rounds?: number;
  files?: ProjectFile[];
}

export default function HistoryDatabase() {
  const router = useRouter();

  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [isExpanded, setIsExpanded] = useState(false);
  const [hoveringCard, setHoveringCard] = useState<number | null>(null);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  
  const historyContainerRef = useRef<HTMLDivElement>(null);
  const expandDebounceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isAnimatingRef = useRef(false);

  // Layout Constants
  const CARDS_PER_ROW = 4;
  const CARD_WIDTH = 280;
  const CARD_HEIGHT = 280;
  const CARD_GAP = 24;

  const loadHistory = async () => {
    try {
      setLoading(true);
      const response = await getSimulationHistory(20);
      if (response && response.success) {
        setProjects(response.data || []);
      }
    } catch (error) {
      console.error('Failed to load history:', error);
      setProjects([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const shouldExpand = entry.isIntersecting;
          
          if (expandDebounceTimerRef.current) {
            clearTimeout(expandDebounceTimerRef.current);
          }

          if (isAnimatingRef.current) return;
          if (shouldExpand === isExpanded) return;

          const delay = shouldExpand ? 50 : 200;

          expandDebounceTimerRef.current = setTimeout(() => {
            if (isAnimatingRef.current) return;
            
            isAnimatingRef.current = true;
            setIsExpanded(shouldExpand);
            
            setTimeout(() => {
              isAnimatingRef.current = false;
            }, 750);
          }, delay);
        });
      },
      {
        threshold: [0.4, 0.6, 0.8],
        rootMargin: '0px 0px -150px 0px'
      }
    );

    if (historyContainerRef.current) {
      observer.observe(historyContainerRef.current);
    }

    return () => {
      observer.disconnect();
      if (expandDebounceTimerRef.current) {
        clearTimeout(expandDebounceTimerRef.current);
      }
    };
  }, [isExpanded]);

  const containerStyle = (): React.CSSProperties => {
    if (!isExpanded) {
      return { minHeight: '420px' };
    }
    const total = projects.length;
    if (total === 0) return { minHeight: '280px' };
    
    const rows = Math.ceil(total / CARDS_PER_ROW);
    const expandedHeight = rows * CARD_HEIGHT + (rows - 1) * CARD_GAP + 10;
    return { minHeight: `${expandedHeight}px` };
  };

  const getCardStyle = (index: number): React.CSSProperties => {
    const total = projects.length;
    const transition = 'transform 700ms cubic-bezier(0.23, 1, 0.32, 1), opacity 700ms cubic-bezier(0.23, 1, 0.32, 1), box-shadow 0.3s ease, border-color 0.3s ease';

    if (isExpanded) {
      const row = Math.floor(index / CARDS_PER_ROW);
      
      const currentRowStart = row * CARDS_PER_ROW;
      const currentRowCards = Math.min(CARDS_PER_ROW, total - currentRowStart);
      
      const rowWidth = currentRowCards * CARD_WIDTH + (currentRowCards - 1) * CARD_GAP;
      const startX = -(rowWidth / 2) + (CARD_WIDTH / 2);
      const colInRow = index % CARDS_PER_ROW;
      const x = startX + colInRow * (CARD_WIDTH + CARD_GAP);
      const y = 20 + row * (CARD_HEIGHT + CARD_GAP);

      return {
        transform: `translate(${x}px, ${y}px) rotate(0deg) scale(1)`,
        zIndex: 100 + index,
        opacity: 1,
        transition
      };
    } else {
      const centerIndex = (total - 1) / 2;
      const offset = index - centerIndex;
      
      const x = offset * 35;
      const y = 25 + Math.abs(offset) * 8;
      const r = offset * 3;
      const s = 0.95 - Math.abs(offset) * 0.05;
      
      return {
        transform: `translate(${x}px, ${y}px) rotate(${r}deg) scale(${s})`,
        zIndex: 10 + index,
        opacity: 1,
        transition
      };
    }
  };

  const getProgressClass = (simulation: Project) => {
    const current = simulation.current_round || 0;
    const total = simulation.total_rounds || 0;
    if (total === 0 || current === 0) return 'not-started';
    if (current >= total) return 'completed';
    return 'in-progress';
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return '';
    try {
      const date = new Date(dateStr);
      return date.toISOString().slice(0, 10);
    } catch {
      return dateStr?.slice(0, 10) || '';
    }
  };

  const formatTime = (dateStr: string) => {
    if (!dateStr) return '';
    try {
      const date = new Date(dateStr);
      const hours = date.getHours().toString().padStart(2, '0');
      const minutes = date.getMinutes().toString().padStart(2, '0');
      return `${hours}:${minutes}`;
    } catch {
      return '';
    }
  };

  const truncateText = (text: string, maxLength: number) => {
    if (!text) return '';
    return text.length > maxLength ? text.slice(0, maxLength) + '...' : text;
  };

  const getSimulationTitle = (requirement: string) => {
    if (!requirement) return 'Unnamed Simulation';
    return requirement.length > 20 ? requirement.slice(0, 20) + '...' : requirement.slice(0, 20);
  };

  const formatSimulationId = (simulationId: string) => {
    if (!simulationId) return 'SIM_UNKNOWN';
    const prefix = simulationId.replace('sim_', '').slice(0, 6);
    return `SIM_${prefix.toUpperCase()}`;
  };

  const formatRounds = (simulation: Project) => {
    const current = simulation.current_round || 0;
    const total = simulation.total_rounds || 0;
    if (total === 0) return 'Not Started';
    return `${current}/${total} Rounds`;
  };

  const getFileType = (filename: string) => {
    if (!filename) return 'other';
    const ext = filename.split('.').pop()?.toLowerCase();
    const typeMap: Record<string, string> = {
      'pdf': 'pdf',
      'doc': 'doc', 'docx': 'doc',
      'xls': 'xls', 'xlsx': 'xls', 'csv': 'xls',
      'ppt': 'ppt', 'pptx': 'ppt',
      'txt': 'txt', 'md': 'txt', 'json': 'code',
      'jpg': 'img', 'jpeg': 'img', 'png': 'img', 'gif': 'img',
      'zip': 'zip', 'rar': 'zip', '7z': 'zip'
    };
    return ext && typeMap[ext] ? typeMap[ext] : 'other';
  };

  const getFileTypeLabel = (filename: string) => {
    if (!filename) return 'FILE';
    return filename.split('.').pop()?.toUpperCase() || 'FILE';
  };

  const truncateFilename = (filename: string, maxLength: number) => {
    if (!filename) return 'Unknown File';
    if (filename.length <= maxLength) return filename;
    
    const extMatch = filename.match(/\.[^.]+$/);
    const ext = extMatch ? extMatch[0] : '';
    const nameWithoutExt = filename.slice(0, filename.length - ext.length);
    const truncatedName = nameWithoutExt.slice(0, maxLength - ext.length - 3) + '...';
    return truncatedName + ext;
  };

  // Navigations
  const goToProject = () => {
    if (selectedProject?.project_id) {
      router.push(`/process/${selectedProject.project_id}`);
      setSelectedProject(null);
    }
  };

  const goToSimulation = () => {
    if (selectedProject?.simulation_id) {
      router.push(`/simulation/${selectedProject.simulation_id}`);
      setSelectedProject(null);
    }
  };

  const goToReport = () => {
    if (selectedProject?.report_id) {
      router.push(`/report/${selectedProject.report_id}`);
      setSelectedProject(null);
    }
  };

  return (
    <div 
      className={`history-database ${projects.length === 0 && !loading ? 'no-projects' : ''}`}
      ref={historyContainerRef}
    >
      {(projects.length > 0 || loading) && (
        <div className="tech-grid-bg">
          <div className="grid-pattern"></div>
          <div className="gradient-overlay"></div>
        </div>
      )}

      <div className="section-header">
        <div className="section-line"></div>
        <span className="section-title">SIMULATION HISTORY</span>
        <div className="section-line"></div>
      </div>

      {projects.length > 0 && (
        <div className={`cards-container ${isExpanded ? 'expanded' : ''}`} style={containerStyle()}>
          {projects.map((project, index) => (
            <div 
              key={project.simulation_id}
              className={`project-card ${isExpanded ? 'expanded' : ''} ${hoveringCard === index ? 'hovering' : ''}`}
              style={getCardStyle(index)}
              onMouseEnter={() => setHoveringCard(index)}
              onMouseLeave={() => setHoveringCard(null)}
              onClick={() => setSelectedProject(project)}
            >
              <div className="card-header">
                <span className="card-id">{formatSimulationId(project.simulation_id)}</span>
                <div className="card-status-icons">
                  <span className={`status-icon ${project.project_id ? 'available' : 'unavailable'}`} title="Graph Build">◇</span>
                  <span className={`status-icon available`} title="Environment Setup">◈</span>
                  <span className={`status-icon ${project.report_id ? 'available' : 'unavailable'}`} title="Analysis Report">◆</span>
                </div>
              </div>

              <div className="card-files-wrapper">
                <div className="corner-mark top-left-only"></div>
                
                {project.files && project.files.length > 0 ? (
                  <div className="files-list">
                    {project.files.slice(0, 3).map((file, fileIndex) => (
                      <div key={fileIndex} className="file-item">
                        <span className={`file-tag ${getFileType(file.filename)}`}>{getFileTypeLabel(file.filename)}</span>
                        <span className="file-name">{truncateFilename(file.filename, 20)}</span>
                      </div>
                    ))}
                    {project.files.length > 3 && (
                      <div className="files-more">
                        +{project.files.length - 3} files
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="files-empty">
                    <span className="empty-file-icon">◇</span>
                    <span className="empty-file-text">No files</span>
                  </div>
                )}
              </div>

              <h3 className="card-title">{getSimulationTitle(project.simulation_requirement)}</h3>
              <p className="card-desc">{truncateText(project.simulation_requirement, 55)}</p>

              <div className="card-footer">
                <div className="card-datetime">
                  <span className="card-date">{formatDate(project.created_at)}</span>
                  <span className="card-time">{formatTime(project.created_at)}</span>
                </div>
                <span className={`card-progress ${getProgressClass(project)}`}>
                  <span className="status-dot">●</span> {formatRounds(project)}
                </span>
              </div>
              
              <div className="card-bottom-line"></div>
            </div>
          ))}
        </div>
      )}

      {loading && (
        <div className="loading-state">
          <span className="loading-spinner"></span>
          <span className="loading-text">Loading...</span>
        </div>
      )}

      {selectedProject && (
        <div className="modal-overlay" onClick={(e) => {
          if (e.target === e.currentTarget) setSelectedProject(null);
        }}>
          <div className="modal-content">
            <div className="modal-header">
              <div className="modal-title-section">
                <span className="modal-id">{formatSimulationId(selectedProject.simulation_id)}</span>
                <span className={`modal-progress ${getProgressClass(selectedProject)}`}>
                  <span className="status-dot">●</span> {formatRounds(selectedProject)}
                </span>
                <span className="modal-create-time">{formatDate(selectedProject.created_at)} {formatTime(selectedProject.created_at)}</span>
              </div>
              <button className="modal-close" onClick={() => setSelectedProject(null)}>×</button>
            </div>

            <div className="modal-body">
              <div className="modal-section">
                <div className="modal-label">Simulation Requirements</div>
                <div className="modal-requirement">{selectedProject.simulation_requirement || 'None'}</div>
              </div>

              <div className="modal-section">
                <div className="modal-label">Associated Files</div>
                {selectedProject.files && selectedProject.files.length > 0 ? (
                  <div className="modal-files">
                    {selectedProject.files.map((file, index) => (
                      <div key={index} className="modal-file-item">
                        <span className={`file-tag ${getFileType(file.filename)}`}>{getFileTypeLabel(file.filename)}</span>
                        <span className="modal-file-name">{file.filename}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="modal-empty">No associated files</div>
                )}
              </div>
            </div>

            <div className="modal-divider">
              <span className="divider-line"></span>
              <span className="divider-text">Playback</span>
              <span className="divider-line"></span>
            </div>

            <div className="modal-actions">
              <button 
                className="modal-btn btn-project" 
                onClick={goToProject}
                disabled={!selectedProject.project_id}
              >
                <span className="btn-step">Step1</span>
                <span className="btn-icon">◇</span>
                <span className="btn-text">Build Graph</span>
              </button>
              <button 
                className="modal-btn btn-simulation" 
                onClick={goToSimulation}
              >
                <span className="btn-step">Step2</span>
                <span className="btn-icon">◈</span>
                <span className="btn-text">Env Setup</span>
              </button>
              <button 
                className="modal-btn btn-report" 
                onClick={goToReport}
                disabled={!selectedProject.report_id}
              >
                <span className="btn-step">Step4</span>
                <span className="btn-icon">◆</span>
                <span className="btn-text">Report</span>
              </button>
            </div>
            
            <div className="modal-playback-hint">
              <span className="hint-text">Step3 "Start Simulation" and Step5 "Deep Interaction" require active engines and do not support history playback</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
