import service, { requestWithRetry } from './index';

/**
 * Start report generation
 * @param {Object} data - { simulation_id, force_regenerate? }
 */
export const generateReport = (data: any) => {
  return requestWithRetry(() => service.post('/api/report/generate', data), 3, 1000);
};

/**
 * Get report generation status
 * @param {string} reportId
 */
export const getReportStatus = (reportId: any) => {
  return service.get(`/api/report/generate/status`, { params: { report_id: reportId } });
};

/**
 * Get Agent logs (incremental)
 * @param {string} reportId
 * @param {number} fromLine - Start from which line
 */
export const getAgentLog = (reportId: any, fromLine : any = 0) => {
  return service.get(`/api/report/${reportId}/agent-log`, { params: { from_line: fromLine } });
};

/**
 * Get console logs (incremental)
 * @param {string} reportId
 * @param {number} fromLine - Start from which line
 */
export const getConsoleLog = (reportId: any, fromLine : any = 0) => {
  return service.get(`/api/report/${reportId}/console-log`, { params: { from_line: fromLine } });
};

/**
 * Get report details
 * @param {string} reportId
 */
export const getReport = (reportId: any) => {
  return service.get(`/api/report/${reportId}`);
};

/**
 * Chat with Report Agent
 * @param {Object} data - { simulation_id, message, chat_history? }
 */
export const chatWithReport = (data: any) => {
  return requestWithRetry(() => service.post('/api/report/chat', data), 3, 1000);
};
