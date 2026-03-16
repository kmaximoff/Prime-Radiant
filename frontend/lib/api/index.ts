import axios from 'axios';

// Create an axois instance with a base URL that can be configured via environment variables.
const rawService = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_BASE_URL || '',
  timeout: 300000, // 5 minutes timeout (ontology generation could take a while)
  headers: {
    'Content-Type': 'application/json'
  }
});

// Request interceptor
rawService.interceptors.request.use(
  config => config,
  error => {
    console.error('Request error:', error);
    return Promise.reject(error);
  }
);

// Response interceptor (error tolerance & retries)
rawService.interceptors.response.use(
  response => {
    const res = response.data;
    
    // If the returned status code indicates failure, throw an error
    if (!res.success && res.success !== undefined) {
      console.error('API Error:', res.error || res.message || 'Unknown error');
      return Promise.reject(new Error(res.error || res.message || 'Error'));
    }
    
    return res;
  },
  error => {
    console.error('Response error:', error);
    
    // Handle timeout
    if (error.code === 'ECONNABORTED' && error.message.includes('timeout')) {
      console.error('Request timeout');
    }
    
    // Handle network errors
    if (error.message === 'Network Error') {
      console.error('Network error - please check your connection');
    }
    
    return Promise.reject(error);
  }
);

/**
 * Request function with a retry mechanism
 */
export const requestWithRetry = async (requestFn: any, maxRetries = 3, delay = 1000) => {
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await requestFn();
    } catch (error) {
      if (i === maxRetries - 1) throw error;
      
      console.warn(`Request failed, retrying (${i + 1}/${maxRetries})...`);
      await new Promise(resolve => setTimeout(resolve, delay * Math.pow(2, i)));
    }
  }
};

// Type definition for a service that returns any instead of AxiosResponse
type ApiService = {
  (config: any): Promise<any>;
  get: (url: string, config?: any) => Promise<any>;
  post: (url: string, data?: any, config?: any) => Promise<any>;
  put: (url: string, data?: any, config?: any) => Promise<any>;
  delete: (url: string, config?: any) => Promise<any>;
  request: (config: any) => Promise<any>;
};

const service = rawService as unknown as ApiService;
export default service;
