import service, { requestWithRetry } from './index';

/**
 * Create simulation
 * @param {Object} data - { project_id, graph_id?, enable_twitter?, enable_reddit? }
 */
export const createSimulation = (data: any) => {
  return requestWithRetry(() => service.post('/api/simulation/create', data), 3, 1000);
};

/**
 * Prepare simulation environment (async task)
 * @param {Object} data - { simulation_id, entity_types?, use_llm_for_profiles?, parallel_profile_count?, force_regenerate? }
 */
export const prepareSimulation = (data: any) => {
  return requestWithRetry(() => service.post('/api/simulation/prepare', data), 3, 1000);
};

/**
 * Query preparation task status
 * @param {Object} data - { task_id?, simulation_id? }
 */
export const getPrepareStatus = (data: any) => {
  return service.post('/api/simulation/prepare/status', data);
};

/**
 * Get simulation status
 * @param {string} simulationId
 */
export const getSimulation = (simulationId: any) => {
  return service.get(`/api/simulation/${simulationId}`);
};

/**
 * Get Agent Profiles in simulation
 * @param {string} simulationId
 * @param {string} platform - 'reddit' | 'twitter'
 */
export const getSimulationProfiles = (simulationId: any, platform : any = 'reddit') => {
  return service.get(`/api/simulation/${simulationId}/profiles`, { params: { platform } });
};

/**
 * Real-time retrieval of generated Agent Profiles
 * @param {string} simulationId
 * @param {string} platform - 'reddit' | 'twitter'
 */
export const getSimulationProfilesRealtime = (simulationId: any, platform : any = 'reddit') => {
  return service.get(`/api/simulation/${simulationId}/profiles/realtime`, { params: { platform } });
};

/**
 * Get simulation configuration
 * @param {string} simulationId
 */
export const getSimulationConfig = (simulationId: any) => {
  return service.get(`/api/simulation/${simulationId}/config`);
};

/**
 * Real-time retrieval of simulation configuration during generation
 * @param {string} simulationId
 * @returns {Promise} Returns config info including metadata and config content
 */
export const getSimulationConfigRealtime = (simulationId: any) => {
  return service.get(`/api/simulation/${simulationId}/config/realtime`);
};

/**
 * List all simulations
 * @param {string} projectId - Optional, filter by project ID
 */
export const listSimulations = (projectId: any) => {
  const params = projectId ? { project_id: projectId } : {};
  return service.get('/api/simulation/list', { params });
};

/**
 * Start simulation
 * @param {Object} data - { simulation_id, platform?, max_rounds?, enable_graph_memory_update? }
 */
export const startSimulation = (data: any) => {
  return requestWithRetry(() => service.post('/api/simulation/start', data), 3, 1000);
};

/**
 * Stop simulation
 * @param {Object} data - { simulation_id }
 */
export const stopSimulation = (data: any) => {
  return service.post('/api/simulation/stop', data);
};

/**
 * Get real-time simulation run status
 * @param {string} simulationId
 */
export const getRunStatus = (simulationId: any) => {
  return service.get(`/api/simulation/${simulationId}/run-status`);
};

/**
 * Get detailed simulation run status (includes recent actions)
 * @param {string} simulationId
 */
export const getRunStatusDetail = (simulationId: any) => {
  return service.get(`/api/simulation/${simulationId}/run-status/detail`);
};

/**
 * Get posts created in the simulation
 * @param {string} simulationId
 * @param {string} platform - 'reddit' | 'twitter'
 * @param {number} limit - Number to return
 * @param {number} offset - Offset
 */
export const getSimulationPosts = (simulationId: any, platform : any = 'reddit', limit : any = 50, offset : any = 0) => {
  return service.get(`/api/simulation/${simulationId}/posts`, {
    params: { platform, limit, offset }
  });
};

/**
 * Get simulation timeline (summarized by round)
 * @param {string} simulationId
 * @param {number} startRound - Starting round
 * @param {number} endRound - Ending round
 */
export const getSimulationTimeline = (simulationId: any, startRound : any = 0, endRound : any = null) => {
  const params: { start_round: any; end_round?: any } = { start_round: startRound };
  if (endRound !== null) {
    params.end_round = endRound;
  }
  return service.get(`/api/simulation/${simulationId}/timeline`, { params });
};

/**
 * Get Agent statistics
 * @param {string} simulationId
 */
export const getAgentStats = (simulationId: any) => {
  return service.get(`/api/simulation/${simulationId}/agent-stats`);
};

/**
 * Get simulation action history
 * @param {string} simulationId
 * @param {Object} params - { limit, offset, platform, agent_id, round_num }
 */
export const getSimulationActions = (simulationId: any, params : any = {}) => {
  return service.get(`/api/simulation/${simulationId}/actions`, { params });
};

/**
 * Close simulation environment (graceful exit)
 * @param {Object} data - { simulation_id, timeout? }
 */
export const closeSimulationEnv = (data: any) => {
  return service.post('/api/simulation/close-env', data);
};

/**
 * Get environment status
 * @param {Object} data - { simulation_id }
 */
export const getEnvStatus = (data: any) => {
  return service.post('/api/simulation/env-status', data);
};

/**
 * Batch interview of Agents
 * @param {Object} data - { simulation_id, interviews: [{ agent_id, prompt }] }
 */
export const interviewAgents = (data: any) => {
  return requestWithRetry(() => service.post('/api/simulation/interview/batch', data), 3, 1000);
};

/**
 * Get list of historical simulations (with project details)
 * Used for displaying history on Home page
 * @param {number} limit - Result limit
 */
export const getSimulationHistory = (limit : any = 20) => {
  return service.get('/api/simulation/history', { params: { limit } });
};
