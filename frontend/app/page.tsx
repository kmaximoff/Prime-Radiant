"use client";

import React, { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import HistoryDatabase from '@/components/HistoryDatabase';
import { usePendingUploadStore } from '@/store/pendingUpload';

import './home.css';

export default function Home() {
  const router = useRouter();
  const setPendingUpload = usePendingUploadStore(state => state.setPendingUpload);

  const [simulationRequirement, setSimulationRequirement] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const canSubmit = simulationRequirement.trim() !== '' && files.length > 0;

  const triggerFileInput = () => {
    if (!loading) {
      fileInputRef.current?.click();
    }
  };

  const addFiles = (newFiles: File[]) => {
    const validFiles = newFiles.filter(file => {
      const ext = file.name.split('.').pop()?.toLowerCase();
      return ext && ['pdf', 'md', 'txt'].includes(ext);
    });
    setFiles(prev => [...prev, ...validFiles]);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      addFiles(Array.from(e.target.files));
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!loading) {
      setIsDragOver(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    if (loading) return;
    if (e.dataTransfer.files) {
      addFiles(Array.from(e.dataTransfer.files));
    }
  };

  const removeFile = (indexToRemove: number) => {
    setFiles(prev => prev.filter((_, index) => index !== indexToRemove));
  };

  const scrollToBottom = () => {
    window.scrollTo({
      top: document.body.scrollHeight,
      behavior: 'smooth'
    });
  };

  const startSimulation = () => {
    if (!canSubmit || loading) return;
    
    setPendingUpload(files, simulationRequirement);
    router.push('/process/new');
  };

  return (
    <div className="home-container">
      {/* Top Navbar */}
      <nav className="navbar">
        <div className="nav-brand">PRIME RADIANT</div>
        <div className="nav-links">
          <a href="https://github.com/666ghj/MiroFish" target="_blank" rel="noreferrer" className="github-link">
            Visit our GitHub <span className="arrow">↗</span>
          </a>
        </div>
      </nav>

      <div className="main-content">
        {/* Upper Section: Hero */}
        <section className="hero-section">
          <div className="hero-left">
            <div className="tag-row">
              <span className="orange-tag">Concise Generic Swarm Intelligence Engine</span>
              <span className="version-text">/ v0.1-preview</span>
            </div>
            
            <h1 className="main-title">
              Upload Any Report<br />
              <span className="gradient-text">Simulate The Future Instantly</span>
            </h1>
            
            <div className="hero-desc">
              <p>
                Even from a single paragraph, <span className="highlight-bold">MiroFish</span> can extract the seed realities and automatically generate parallel worlds containing up to a <span className="highlight-orange">million Agents</span>. Inject variables from a God's-eye view, and discover the <span className="highlight-code">"local optima"</span> within complex swarm interactions and dynamic environments.
              </p>
              <p className="slogan-text">
                Rehearse the future in Swarms, achieve victory through a hundred battles<span className="blinking-cursor">_</span>
              </p>
            </div>
             
            <div className="decoration-square"></div>
          </div>
          
          <div className="hero-right">
            <div className="logo-container">
              {/* Note: In Next.js, using standard img tag as an easy port, or next/image as preferred. */}
              <img src="/MiroFish_logo_left.jpeg" alt="MiroFish Logo" className="hero-logo" />
            </div>
            
            <button className="scroll-down-btn" onClick={scrollToBottom}>
              ↓
            </button>
          </div>
        </section>

        {/* Lower Section: Split Dashboard */}
        <section className="dashboard-section">
          {/* Left Panel: Status and Steps */}
          <div className="left-panel">
            <div className="panel-header">
              <span className="status-dot">■</span> SYSTEM STATUS
            </div>
            
            <h2 className="section-title">Ready for Deployment</h2>
            <p className="section-desc">
              Prediction engine on standby. Upload unstructured data manually to initialize a simulation sequence.
            </p>
            
            <div className="metrics-row">
              <div className="metric-card">
                <div className="metric-value">Low Cost</div>
                <div className="metric-label">Average 5$ per run</div>
              </div>
              <div className="metric-card">
                <div className="metric-value">High Capacity</div>
                <div className="metric-label">Up to million-level Agents</div>
              </div>
            </div>

            <div className="steps-container">
              <div className="steps-header">
                 <span className="diamond-icon">◇</span> WORKFLOW SEQUENCE
              </div>
              <div className="workflow-list">
                <div className="workflow-item">
                  <span className="step-num">01</span>
                  <div className="step-info">
                    <div className="step-title">Graph Construction</div>
                    <div className="step-desc">Extract seeds & Inject individual/swarm memories & Build GraphRAG.</div>
                  </div>
                </div>
                <div className="workflow-item">
                  <span className="step-num">02</span>
                  <div className="step-info">
                    <div className="step-title">Environment Setup</div>
                    <div className="step-desc">Extract entity relations & Generate personas & Configure environment variables.</div>
                  </div>
                </div>
                <div className="workflow-item">
                  <span className="step-num">03</span>
                  <div className="step-info">
                    <div className="step-title">Start Simulation</div>
                    <div className="step-desc">Dual platform parallel simulation & Parse prediction reqs & Dynamic memory update.</div>
                  </div>
                </div>
                <div className="workflow-item">
                  <span className="step-num">04</span>
                  <div className="step-info">
                    <div className="step-title">Generate Report</div>
                    <div className="step-desc">ReportAgent leverages rich tools to deeply interact with post-simulation.</div>
                  </div>
                </div>
                <div className="workflow-item">
                  <span className="step-num">05</span>
                  <div className="step-info">
                    <div className="step-title">Deep Interaction</div>
                    <div className="step-desc">Chat with anyone in the simulated world or directly query ReportAgent.</div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Panel: Interactive Console */}
          <div className="right-panel">
            <div className="console-box">
              {/* Upload Zone */}
              <div className="console-section">
                <div className="console-header">
                  <span className="console-label">01 / Reality Seeds</span>
                  <span className="console-meta">Supported: PDF, MD, TXT</span>
                </div>
                
                <div 
                  className={`upload-zone ${isDragOver ? 'drag-over' : ''} ${files.length > 0 ? 'has-files' : ''}`}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  onClick={triggerFileInput}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept=".pdf,.md,.txt"
                    onChange={handleFileSelect}
                    style={{ display: 'none' }}
                    disabled={loading}
                  />
                  
                  {files.length === 0 ? (
                    <div className="upload-placeholder">
                      <div className="upload-icon">↑</div>
                      <div className="upload-title">Drag & Drop Files</div>
                      <div className="upload-hint">Or click to browse file system</div>
                    </div>
                  ) : (
                    <div className="file-list">
                      {files.map((file, index) => (
                        <div key={index} className="file-item">
                          <span className="file-icon">📄</span>
                          <span className="file-name">{file.name}</span>
                          <button 
                            onClick={(e) => { e.stopPropagation(); removeFile(index); }} 
                            className="remove-btn"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="console-divider">
                <span>INPUT PARAMS</span>
              </div>

              {/* Requirement Input */}
              <div className="console-section">
                <div className="console-header">
                  <span className="console-label">&gt;_ 02 / Simulation Prompt</span>
                </div>
                <div className="input-wrapper">
                  <textarea
                    value={simulationRequirement}
                    onChange={(e) => setSimulationRequirement(e.target.value)}
                    className="code-input"
                    placeholder="// Enter natural language simulation requirement (e.g. 'What will be the public sentiment if the university retracts the penalty notice?')"
                    rows={6}
                    disabled={loading}
                  ></textarea>
                  <div className="model-badge">Engine: MiroFish-V1.0</div>
                </div>
              </div>

              {/* Start Button */}
              <div className="console-section btn-section">
                <button 
                  className="start-engine-btn"
                  onClick={startSimulation}
                  disabled={!canSubmit || loading}
                >
                  {!loading ? <span>Start Engine</span> : <span>Initializing...</span>}
                  <span className="btn-arrow">→</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Historical Projects Database */}
        <HistoryDatabase />
      </div>
    </div>
  );
}
