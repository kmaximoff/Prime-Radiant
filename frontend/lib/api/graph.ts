import service, { requestWithRetry } from './index';

/**
 * Generate Ontology (Upload documents and simulation requirements)
 * @param {Object} formData - Contains files, simulation_requirement, project_name, etc.
 * @returns {Promise}
 */
export function generateOntology(formData: any) {
  return requestWithRetry(() => 
    service({
      url: '/api/graph/ontology/generate',
      method: 'post',
      data: formData,
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    })
  );
}

/**
 * Build graph
 * @param {Object} data - Contains project_id, graph_name, etc.
 * @returns {Promise}
 */
export function buildGraph(data: any) {
  return requestWithRetry(() =>
    service({
      url: '/api/graph/build',
      method: 'post',
      data
    })
  );
}

/**
 * Get task status
 * @param {String} taskId - Task ID
 * @returns {Promise}
 */
export function getTaskStatus(taskId: any) {
  return service({
    url: `/api/graph/task/${taskId}`,
    method: 'get'
  });
}

/**
 * Get graph data
 * @param {String} graphId - Graph ID
 * @returns {Promise}
 */
export function getGraphData(graphId: any) {
  return service({
    url: `/api/graph/data/${graphId}`,
    method: 'get'
  });
}

/**
 * Get project information
 * @param {String} projectId - Project ID
 * @returns {Promise}
 */
export function getProject(projectId: any) {
  return service({
    url: `/api/graph/project/${projectId}`,
    method: 'get'
  });
}
