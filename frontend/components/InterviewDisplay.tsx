import React, { useState } from 'react';
import { renderMarkdown } from './ReportSubComponents';

const formatSize = (length?: number) => {
  if (!length) return '';
  if (length >= 1000) {
    return `${(length / 1000).toFixed(1)}k chars`;
  }
  return `${length} chars`;
};

const cleanQuoteText = (text: string) => {
  if (!text) return '';
  return text.replace(/^\s*\d+[\.\、\)）]\s*/, '').trim();
};

const isPlaceholderText = (text?: string) => {
  if (!text) return true;
  const t = text.trim();
  return t === '（该平台未获得回复）' || t === '(该平台未获得回复)' || t === '[无回复]';
};

const splitAnswerByQuestions = (answerText: string, questionCount: number) => {
  if (!answerText || questionCount <= 0) return [answerText];
  if (isPlaceholderText(answerText)) return [''];

  let matches: any[] = [];
  let match;

  const cnPattern = /(?:^|[\r\n]+)问题(\d+)[：:]\s*/g;
  while ((match = cnPattern.exec(answerText)) !== null) {
    matches.push({ num: parseInt(match[1]), index: match.index, fullMatch: match[0] });
  }

  if (matches.length === 0) {
    const numPattern = /(?:^|[\r\n]+)(\d+)\.\s+/g;
    while ((match = numPattern.exec(answerText)) !== null) {
      matches.push({ num: parseInt(match[1]), index: match.index, fullMatch: match[0] });
    }
  }

  if (matches.length <= 1) {
    const cleaned = answerText.replace(/^问题\d+[：:]\s*/, '').replace(/^\d+\.\s+/, '').trim();
    return [cleaned || answerText];
  }

  const parts = [];
  for (let i = 0; i < matches.length; i++) {
    const current = matches[i];
    const next = matches[i + 1];
    const startIdx = current.index + current.fullMatch.length;
    const endIdx = next ? next.index : answerText.length;
    let part = answerText.substring(startIdx, endIdx).trim();
    part = part.replace(/[\r\n]+$/, '').trim();
    parts.push(part);
  }

  if (parts.length > 0 && parts.some(p => p)) {
    return parts;
  }
  return [answerText];
};

const getAnswerForQuestion = (interview: any, qIdx: number, platform: string) => {
  const answer = platform === 'twitter' ? interview.twitterAnswer : (interview.redditAnswer || interview.twitterAnswer);
  if (!answer || isPlaceholderText(answer)) return answer || '';

  const questionCount = interview.questions?.length || 1;
  const answers = splitAnswerByQuestions(answer, questionCount);

  if (answers.length > 1 && qIdx < answers.length) {
    return answers[qIdx] || '';
  }
  return qIdx === 0 ? answer : '';
};

const hasMultiplePlatforms = (interview: any, qIdx: number) => {
  if (!interview.twitterAnswer || !interview.redditAnswer) return false;
  const twitterAnswer = getAnswerForQuestion(interview, qIdx, 'twitter');
  const redditAnswer = getAnswerForQuestion(interview, qIdx, 'reddit');
  return !isPlaceholderText(twitterAnswer) && !isPlaceholderText(redditAnswer) && twitterAnswer !== redditAnswer;
};

const formatAnswer = (text: string, expanded: boolean) => {
  if (!text) return '';
  if (expanded || text.length <= 400) return text;
  return text.substring(0, 400) + '...';
};

export const InterviewDisplay = ({ result, resultLength }: { result: any, resultLength?: number }) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [expandedAnswers, setExpandedAnswers] = useState<Set<string>>(new Set());
  const [platformTabs, setPlatformTabs] = useState<Record<string, string>>({});

  const getPlatformTab = (agentIdx: number, qIdx: number) => platformTabs[`${agentIdx}-${qIdx}`] || 'twitter';
  const setPlatformTab = (agentIdx: number, qIdx: number, platform: string) => {
    setPlatformTabs(prev => ({ ...prev, [`${agentIdx}-${qIdx}`]: platform }));
  };

  const toggleAnswer = (key: string) => {
    setExpandedAnswers(prev => {
      const newSet = new Set(prev);
      if (newSet.has(key)) newSet.delete(key);
      else newSet.add(key);
      return newSet;
    });
  };

  const activeInterview = result.interviews?.[activeIndex];

  return (
    <div className="interview-display">
      <div className="interview-header">
        <div className="header-main">
          <div className="header-title">Agent Interview</div>
          <div className="header-stats">
            <span className="stat-item">
              <span className="stat-value">{result.successCount || result.interviews?.length || 0}</span>
              <span className="stat-label">Interviewed</span>
            </span>
            {result.totalCount > 0 && <span className="stat-divider">/</span>}
            {result.totalCount > 0 && (
              <span className="stat-item">
                <span className="stat-value">{result.totalCount}</span>
                <span className="stat-label">Total</span>
              </span>
            )}
            {resultLength && <span className="stat-divider">·</span>}
            {resultLength && <span className="stat-size">{formatSize(resultLength)}</span>}
          </div>
        </div>
        {result.topic && <div className="header-topic">{result.topic}</div>}
      </div>

      {result.interviews?.length > 0 && (
        <div className="agent-tabs">
          {result.interviews.map((interview: any, i: number) => (
            <button
              key={i}
              className={`agent-tab ${activeIndex === i ? 'active' : ''}`}
              onClick={() => setActiveIndex(i)}
            >
              <span className="tab-avatar">{interview.name ? interview.name.charAt(0) : (i + 1)}</span>
              <span className="tab-name">{interview.title || interview.name || `Agent ${i + 1}`}</span>
            </button>
          ))}
        </div>
      )}

      {result.interviews?.length > 0 && activeInterview && (
        <div className="interview-detail">
          <div className="agent-profile">
            <div className="profile-avatar">{activeInterview.name?.charAt(0) || 'A'}</div>
            <div className="profile-info">
              <div className="profile-name">{activeInterview.name || 'Agent'}</div>
              <div className="profile-role">{activeInterview.role || ''}</div>
              {activeInterview.bio && <div className="profile-bio">{activeInterview.bio}</div>}
            </div>
          </div>

          {activeInterview.selectionReason && (
            <div className="selection-reason">
              <div className="reason-label">Selection Reason</div>
              <div className="reason-content">{activeInterview.selectionReason}</div>
            </div>
          )}

          <div className="qa-thread">
            {(activeInterview.questions?.length > 0 ? activeInterview.questions : [activeInterview.question || 'No question available']).map((question: string, qIdx: number) => {
              const currentPlatform = getPlatformTab(activeIndex, qIdx);
              const answerText = getAnswerForQuestion(activeInterview, qIdx, currentPlatform);
              const hasDualPlatform = hasMultiplePlatforms(activeInterview, qIdx);
              const expandKey = `${activeIndex}-${qIdx}`;
              const isExpanded = expandedAnswers.has(expandKey);
              const isPlaceholder = isPlaceholderText(answerText);

              return (
                <div className="qa-pair" key={qIdx}>
                  <div className="qa-question">
                    <div className="qa-badge q-badge">Q{qIdx + 1}</div>
                    <div className="qa-content">
                      <div className="qa-sender">Interviewer</div>
                      <div className="qa-text">{question}</div>
                    </div>
                  </div>

                  {answerText && (
                    <div className={`qa-answer ${isPlaceholder ? 'answer-placeholder' : ''}`}>
                      <div className="qa-badge a-badge">A{qIdx + 1}</div>
                      <div className="qa-content">
                        <div className="qa-answer-header">
                          <div className="qa-sender">{activeInterview.name || 'Agent'}</div>
                          {hasDualPlatform && (
                            <div className="platform-switch">
                              <button
                                className={`platform-btn ${currentPlatform === 'twitter' ? 'active' : ''}`}
                                onClick={(e) => { e.stopPropagation(); setPlatformTab(activeIndex, qIdx, 'twitter'); }}
                              >
                                <svg className="platform-icon" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2">
                                  <circle cx="12" cy="12" r="10"></circle>
                                  <line x1="2" y1="12" x2="22" y2="12"></line>
                                  <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path>
                                </svg>
                                <span>World 1</span>
                              </button>
                              <button
                                className={`platform-btn ${currentPlatform === 'reddit' ? 'active' : ''}`}
                                onClick={(e) => { e.stopPropagation(); setPlatformTab(activeIndex, qIdx, 'reddit'); }}
                              >
                                <svg className="platform-icon" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2">
                                  <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path>
                                </svg>
                                <span>World 2</span>
                              </button>
                            </div>
                          )}
                        </div>
                        <div
                          className={`qa-text answer-text ${isPlaceholder ? 'placeholder-text' : ''}`}
                          dangerouslySetInnerHTML={{
                            __html: isPlaceholder ? answerText : formatAnswer(answerText, isExpanded).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>')
                          }}
                        />
                        {!isPlaceholder && answerText.length > 400 && (
                          <button className="expand-answer-btn" onClick={() => toggleAnswer(expandKey)}>
                            {isExpanded ? 'Show Less' : 'Show More'}
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {activeInterview.quotes?.length > 0 && (
            <div className="quotes-section">
              <div className="quotes-header">Key Quotes</div>
              <div className="quotes-list">
                {activeInterview.quotes.slice(0, 3).map((quote: string, qi: number) => {
                  const cleanedQuote = cleanQuoteText(quote);
                  const displayQuote = cleanedQuote.length > 200 ? cleanedQuote.substring(0, 200) + '...' : cleanedQuote;
                  return (
                    <blockquote
                      key={qi}
                      className="quote-item"
                      dangerouslySetInnerHTML={{ __html: renderMarkdown(displayQuote) }}
                    />
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {result.summary && (
        <div className="summary-section">
          <div className="summary-header">Interview Summary</div>
          <div
            className="summary-content"
            dangerouslySetInnerHTML={{ __html: renderMarkdown(result.summary.length > 500 ? result.summary.substring(0, 500) + '...' : result.summary) }}
          />
        </div>
      )}
    </div>
  );
};
