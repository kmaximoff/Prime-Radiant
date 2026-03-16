import React, { useState, useMemo } from 'react';

// Format result size for display
const formatSize = (length?: number) => {
  if (!length) return '';
  if (length >= 1000) {
    return `${(length / 1000).toFixed(1)}k chars`;
  }
  return `${length} chars`;
};

// Render Markdown utility adapted from Vue version
export const renderMarkdown = (content?: string) => {
  if (!content) return '';
  
  let processedContent = content.replace(/^##\s+.+\n+/, '');
  let html = processedContent.replace(/```(\w*)\n([\s\S]*?)```/g, '<pre class="code-block"><code>$2</code></pre>');
  html = html.replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>');
  html = html.replace(/^#### (.+)$/gm, '<h5 class="md-h5">$1</h5>');
  html = html.replace(/^### (.+)$/gm, '<h4 class="md-h4">$1</h4>');
  html = html.replace(/^## (.+)$/gm, '<h3 class="md-h3">$1</h3>');
  html = html.replace(/^# (.+)$/gm, '<h2 class="md-h2">$1</h2>');
  html = html.replace(/^> (.+)$/gm, '<blockquote class="md-quote">$1</blockquote>');
  
  html = html.replace(/^(\s*)- (.+)$/gm, (match, indent, text) => {
    const level = Math.floor(indent.length / 2);
    return `<li class="md-li" data-level="${level}">${text}</li>`;
  });
  html = html.replace(/^(\s*)(\d+)\. (.+)$/gm, (match, indent, num, text) => {
    const level = Math.floor(indent.length / 2);
    return `<li class="md-oli" data-level="${level}">${text}</li>`;
  });
  
  html = html.replace(/(<li class="md-li"[^>]*>.*?<\/li>\s*)+/g, '<ul class="md-ul">$&</ul>');
  html = html.replace(/(<li class="md-oli"[^>]*>.*?<\/li>\s*)+/g, '<ol class="md-ol">$&</ol>');
  
  html = html.replace(/<\/li>\s+<li/g, '</li><li');
  html = html.replace(/<ul class="md-ul">\s+/g, '<ul class="md-ul">');
  html = html.replace(/<ol class="md-ol">\s+/g, '<ol class="md-ol">');
  html = html.replace(/\s+<\/ul>/g, '</ul>');
  html = html.replace(/\s+<\/ol>/g, '</ol>');
  
  html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\*(.+?)\*/g, '<em>$1</em>');
  html = html.replace(/_(.+?)_/g, '<em>$1</em>');
  html = html.replace(/^---$/gm, '<hr class="md-hr">');
  html = html.replace(/\n\n/g, '</p><p class="md-p">');
  html = html.replace(/\n/g, '<br>');
  html = '<p class="md-p">' + html + '</p>';
  html = html.replace(/<p class="md-p"><\/p>/g, '');
  html = html.replace(/<p class="md-p">(<h[2-5])/g, '$1');
  html = html.replace(/(<\/h[2-5]>)<\/p>/g, '$1');
  html = html.replace(/<p class="md-p">(<ul|<ol|<blockquote|<pre|<hr)/g, '$1');
  html = html.replace(/(<\/ul>|<\/ol>|<\/blockquote>|<\/pre>)<\/p>/g, '$1');
  
  return html;
};

// --- Insight Display Component ---
export const InsightDisplay = ({ result, resultLength }: { result: any, resultLength?: number }) => {
  const [activeTab, setActiveTab] = useState<'facts' | 'entities' | 'relations' | 'subqueries'>('facts');
  const [expandedFacts, setExpandedFacts] = useState(false);
  const [expandedEntities, setExpandedEntities] = useState(false);
  const [expandedRelations, setExpandedRelations] = useState(false);
  const INITIAL_SHOW_COUNT = 5;

  return (
    <div className="insight-display">
      <div className="insight-header">
        <div className="header-main">
          <div className="header-title">Deep Insight</div>
          <div className="header-stats">
            <span className="stat-item">
              <span className="stat-value">{result.stats?.facts || result.facts?.length || 0}</span>
              <span className="stat-label">Facts</span>
            </span>
            <span className="stat-divider">/</span>
            <span className="stat-item">
              <span className="stat-value">{result.stats?.entities || result.entities?.length || 0}</span>
              <span className="stat-label">Entities</span>
            </span>
            <span className="stat-divider">/</span>
            <span className="stat-item">
              <span className="stat-value">{result.stats?.relationships || result.relations?.length || 0}</span>
              <span className="stat-label">Relations</span>
            </span>
            {resultLength && <span className="stat-divider">·</span>}
            {resultLength && <span className="stat-size">{formatSize(resultLength)}</span>}
          </div>
        </div>
        {result.query && <div className="header-topic">{result.query}</div>}
        {result.simulationRequirement && (
          <div className="header-scenario">
            <span className="scenario-label">Simulation Scenario: </span>
            <span className="scenario-text">{result.simulationRequirement}</span>
          </div>
        )}
      </div>

      <div className="insight-tabs">
        <button className={`insight-tab ${activeTab === 'facts' ? 'active' : ''}`} onClick={() => setActiveTab('facts')}>
          <span className="tab-label">Key Memory ({result.facts?.length || 0})</span>
        </button>
        <button className={`insight-tab ${activeTab === 'entities' ? 'active' : ''}`} onClick={() => setActiveTab('entities')}>
          <span className="tab-label">Core Entities ({result.entities?.length || 0})</span>
        </button>
        <button className={`insight-tab ${activeTab === 'relations' ? 'active' : ''}`} onClick={() => setActiveTab('relations')}>
          <span className="tab-label">Relations ({result.relations?.length || 0})</span>
        </button>
        {result.subQueries?.length > 0 && (
          <button className={`insight-tab ${activeTab === 'subqueries' ? 'active' : ''}`} onClick={() => setActiveTab('subqueries')}>
            <span className="tab-label">Sub-queries ({result.subQueries.length})</span>
          </button>
        )}
      </div>

      <div className="insight-content">
        {activeTab === 'facts' && result.facts?.length > 0 && (
          <div className="facts-panel">
            <div className="panel-header">
              <span className="panel-title">Latest Key Facts from Time-series Memory</span>
              <span className="panel-count">Total {result.facts.length}</span>
            </div>
            <div className="facts-list">
              {(expandedFacts ? result.facts : result.facts.slice(0, INITIAL_SHOW_COUNT)).map((fact: string, i: number) => (
                <div className="fact-item" key={i}>
                  <span className="fact-number">{i + 1}</span>
                  <div className="fact-content">{fact}</div>
                </div>
              ))}
            </div>
            {result.facts.length > INITIAL_SHOW_COUNT && (
              <button className="expand-btn" onClick={() => setExpandedFacts(!expandedFacts)}>
                {expandedFacts ? `Collapse ▲` : `Expand All ${result.facts.length} ▼`}
              </button>
            )}
          </div>
        )}

        {activeTab === 'entities' && result.entities?.length > 0 && (
          <div className="entities-panel">
            <div className="panel-header">
              <span className="panel-title">Core Entities</span>
              <span className="panel-count">Total {result.entities.length}</span>
            </div>
            <div className="entities-grid">
              {(expandedEntities ? result.entities : result.entities.slice(0, 12)).map((entity: any, i: number) => (
                <div className="entity-tag" key={i} title={entity.summary || ''}>
                  <span className="entity-name">{entity.name}</span>
                  <span className="entity-type">{entity.type}</span>
                  {entity.relatedFactsCount > 0 && <span className="entity-fact-count">{entity.relatedFactsCount} facts</span>}
                </div>
              ))}
            </div>
            {result.entities.length > 12 && (
              <button className="expand-btn" onClick={() => setExpandedEntities(!expandedEntities)}>
                {expandedEntities ? `Collapse ▲` : `Expand All ${result.entities.length} ▼`}
              </button>
            )}
          </div>
        )}

        {activeTab === 'relations' && result.relations?.length > 0 && (
          <div className="relations-panel">
            <div className="panel-header">
              <span className="panel-title">Relationship Chains</span>
              <span className="panel-count">Total {result.relations.length}</span>
            </div>
            <div className="relations-list">
              {(expandedRelations ? result.relations : result.relations.slice(0, INITIAL_SHOW_COUNT)).map((rel: any, i: number) => (
                <div className="relation-item" key={i}>
                  <span className="rel-source">{rel.source}</span>
                  <span className="rel-arrow">
                    <span className="rel-line"></span>
                    <span className="rel-label">{rel.relation}</span>
                    <span className="rel-line"></span>
                  </span>
                  <span className="rel-target">{rel.target}</span>
                </div>
              ))}
            </div>
            {result.relations.length > INITIAL_SHOW_COUNT && (
              <button className="expand-btn" onClick={() => setExpandedRelations(!expandedRelations)}>
                {expandedRelations ? `Collapse ▲` : `Expand All ${result.relations.length} ▼`}
              </button>
            )}
          </div>
        )}

        {activeTab === 'subqueries' && result.subQueries?.length > 0 && (
          <div className="subqueries-panel">
            <div className="panel-header">
              <span className="panel-title">Drift Query Generated Sub-queries</span>
              <span className="panel-count">Total {result.subQueries.length}</span>
            </div>
            <div className="subqueries-list">
              {result.subQueries.map((sq: string, i: number) => (
                <div className="subquery-item" key={i}>
                  <span className="subquery-number">Q{i + 1}</span>
                  <div className="subquery-text">{sq}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'facts' && result.facts?.length === 0 && <div className="empty-state">No key memory available</div>}
        {activeTab === 'entities' && result.entities?.length === 0 && <div className="empty-state">No core entities available</div>}
        {activeTab === 'relations' && result.relations?.length === 0 && <div className="empty-state">No relations available</div>}
      </div>
    </div>
  );
};

// --- Panorama Display Component ---
export const PanoramaDisplay = ({ result, resultLength }: { result: any, resultLength?: number }) => {
  const [activeTab, setActiveTab] = useState<'active' | 'historical' | 'entities'>('active');
  const [expandedActive, setExpandedActive] = useState(false);
  const [expandedHistorical, setExpandedHistorical] = useState(false);
  const [expandedEntities, setExpandedEntities] = useState(false);
  const INITIAL_SHOW_COUNT = 5;

  return (
    <div className="panorama-display">
      <div className="panorama-header">
        <div className="header-main">
          <div className="header-title">Panorama Search</div>
          <div className="header-stats">
            <span className="stat-item">
              <span className="stat-value">{result.stats?.nodes || 0}</span>
              <span className="stat-label">Nodes</span>
            </span>
            <span className="stat-divider">/</span>
            <span className="stat-item">
              <span className="stat-value">{result.stats?.edges || 0}</span>
              <span className="stat-label">Edges</span>
            </span>
            {resultLength && <span className="stat-divider">·</span>}
            {resultLength && <span className="stat-size">{formatSize(resultLength)}</span>}
          </div>
        </div>
        {result.query && <div className="header-topic">{result.query}</div>}
      </div>

      <div className="panorama-tabs">
        <button className={`panorama-tab ${activeTab === 'active' ? 'active' : ''}`} onClick={() => setActiveTab('active')}>
          <span className="tab-label">Active Memory ({result.activeFacts?.length || 0})</span>
        </button>
        <button className={`panorama-tab ${activeTab === 'historical' ? 'active' : ''}`} onClick={() => setActiveTab('historical')}>
          <span className="tab-label">Historical Memory ({result.historicalFacts?.length || 0})</span>
        </button>
        <button className={`panorama-tab ${activeTab === 'entities' ? 'active' : ''}`} onClick={() => setActiveTab('entities')}>
          <span className="tab-label">Entities ({result.entities?.length || 0})</span>
        </button>
      </div>

      <div className="panorama-content">
        {activeTab === 'active' && (
          <div className="facts-panel active-facts">
            <div className="panel-header">
              <span className="panel-title">Active Memory</span>
              <span className="panel-count">Total {result.activeFacts?.length || 0}</span>
            </div>
            {result.activeFacts?.length > 0 ? (
              <div className="facts-list">
                {(expandedActive ? result.activeFacts : result.activeFacts.slice(0, INITIAL_SHOW_COUNT)).map((fact: string, i: number) => (
                  <div className="fact-item active" key={i}>
                    <span className="fact-number">{i + 1}</span>
                    <div className="fact-content">{fact}</div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty-state">No active memory available</div>
            )}
            {(result.activeFacts?.length || 0) > INITIAL_SHOW_COUNT && (
              <button className="expand-btn" onClick={() => setExpandedActive(!expandedActive)}>
                {expandedActive ? `Collapse ▲` : `Expand All ${result.activeFacts.length} ▼`}
              </button>
            )}
          </div>
        )}

        {activeTab === 'historical' && (
          <div className="facts-panel historical-facts">
            <div className="panel-header">
              <span className="panel-title">Historical Memory</span>
              <span className="panel-count">Total {result.historicalFacts?.length || 0}</span>
            </div>
            {result.historicalFacts?.length > 0 ? (
              <div className="facts-list">
                {(expandedHistorical ? result.historicalFacts : result.historicalFacts.slice(0, INITIAL_SHOW_COUNT)).map((fact: string, i: number) => {
                  const timeMatch = fact.match(/^\[(.+?)\]\s*(.*)$/);
                  return (
                    <div className="fact-item historical" key={i}>
                      <span className="fact-number">{i + 1}</span>
                      <div className="fact-content">
                        {timeMatch ? (
                          <>
                            <span className="fact-time">{timeMatch[1]}</span>
                            <span className="fact-text">{timeMatch[2]}</span>
                          </>
                        ) : (
                          <span className="fact-text">{fact}</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="empty-state">No historical memory available</div>
            )}
            {(result.historicalFacts?.length || 0) > INITIAL_SHOW_COUNT && (
              <button className="expand-btn" onClick={() => setExpandedHistorical(!expandedHistorical)}>
                {expandedHistorical ? `Collapse ▲` : `Expand All ${result.historicalFacts.length} ▼`}
              </button>
            )}
          </div>
        )}

        {activeTab === 'entities' && (
          <div className="entities-panel">
            <div className="panel-header">
              <span className="panel-title">Entities</span>
              <span className="panel-count">Total {result.entities?.length || 0}</span>
            </div>
            {result.entities?.length > 0 ? (
              <div className="entities-grid">
                {(expandedEntities ? result.entities : result.entities.slice(0, 8)).map((entity: any, i: number) => (
                  <div className="entity-tag" key={i}>
                    <span className="entity-name">{entity.name}</span>
                    {entity.type && <span className="entity-type">{entity.type}</span>}
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty-state">No entities available</div>
            )}
            {(result.entities?.length || 0) > 8 && (
              <button className="expand-btn" onClick={() => setExpandedEntities(!expandedEntities)}>
                {expandedEntities ? `Collapse ▲` : `Expand All ${result.entities.length} ▼`}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

// --- Quick Search Display Component ---
export const QuickSearchDisplay = ({ result, resultLength }: { result: any, resultLength?: number }) => {
  const [activeTab, setActiveTab] = useState<'facts' | 'edges' | 'nodes'>('facts');
  const [expandedFacts, setExpandedFacts] = useState(false);
  const INITIAL_SHOW_COUNT = 5;

  const hasEdges = result.edges && result.edges.length > 0;
  const hasNodes = result.nodes && result.nodes.length > 0;
  const showTabs = hasEdges || hasNodes;

  return (
    <div className="quick-search-display">
      <div className="quicksearch-header">
        <div className="header-main">
          <div className="header-title">Quick Search</div>
          <div className="header-stats">
            <span className="stat-item">
              <span className="stat-value">{result.count || result.facts?.length || 0}</span>
              <span className="stat-label">Results</span>
            </span>
            {resultLength && <span className="stat-divider">·</span>}
            {resultLength && <span className="stat-size">{formatSize(resultLength)}</span>}
          </div>
        </div>
        {result.query && (
          <div className="header-query">
            <span className="query-label">Search: </span>
            <span className="query-text">{result.query}</span>
          </div>
        )}
      </div>

      {showTabs && (
        <div className="quicksearch-tabs">
          <button className={`quicksearch-tab ${activeTab === 'facts' ? 'active' : ''}`} onClick={() => setActiveTab('facts')}>
            <span className="tab-label">Facts ({result.facts?.length || 0})</span>
          </button>
          {hasEdges && (
            <button className={`quicksearch-tab ${activeTab === 'edges' ? 'active' : ''}`} onClick={() => setActiveTab('edges')}>
              <span className="tab-label">Relations ({result.edges?.length || 0})</span>
            </button>
          )}
          {hasNodes && (
            <button className={`quicksearch-tab ${activeTab === 'nodes' ? 'active' : ''}`} onClick={() => setActiveTab('nodes')}>
              <span className="tab-label">Nodes ({result.nodes?.length || 0})</span>
            </button>
          )}
        </div>
      )}

      <div className={`quicksearch-content ${!showTabs ? 'no-tabs' : ''}`}>
        {((!showTabs) || activeTab === 'facts') && (
          <div className="facts-panel">
            {!showTabs && (
              <div className="panel-header">
                <span className="panel-title">Search Results</span>
                <span className="panel-count">Total {result.facts?.length || 0}</span>
              </div>
            )}
            {result.facts?.length > 0 ? (
              <div className="facts-list">
                {(expandedFacts ? result.facts : result.facts.slice(0, INITIAL_SHOW_COUNT)).map((fact: string, i: number) => (
                  <div className="fact-item" key={i}>
                    <span className="fact-number">{i + 1}</span>
                    <div className="fact-content">{fact}</div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty-state">No relevant results found</div>
            )}
            {(result.facts?.length || 0) > INITIAL_SHOW_COUNT && (
              <button className="expand-btn" onClick={() => setExpandedFacts(!expandedFacts)}>
                {expandedFacts ? `Collapse ▲` : `Expand All ${result.facts.length} ▼`}
              </button>
            )}
          </div>
        )}

        {activeTab === 'edges' && hasEdges && (
          <div className="edges-panel">
            <div className="panel-header">
              <span className="panel-title">Related Relations</span>
              <span className="panel-count">Total {result.edges.length}</span>
            </div>
            <div className="edges-list">
              {result.edges.map((edge: any, i: number) => (
                <div className="edge-item" key={i}>
                  <span className="edge-source">{edge.source}</span>
                  <span className="edge-arrow">
                    <span className="edge-line"></span>
                    <span className="edge-label">{edge.relation}</span>
                    <span className="edge-line"></span>
                  </span>
                  <span className="edge-target">{edge.target}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'nodes' && hasNodes && (
          <div className="nodes-panel">
            <div className="panel-header">
              <span className="panel-title">Related Nodes</span>
              <span className="panel-count">Total {result.nodes.length}</span>
            </div>
            <div className="nodes-grid">
              {result.nodes.map((node: any, i: number) => (
                <div className="node-tag" key={i}>
                  <span className="node-name">{node.name}</span>
                  {node.type && <span className="node-type">{node.type}</span>}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
