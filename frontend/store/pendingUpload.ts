import { create } from 'zustand';

export interface PendingUploadState {
  files: File[];
  simulationRequirement: string;
  isPending: boolean;
  setPendingUpload: (files: File[], requirement: string) => void;
  getPendingUpload: () => { files: File[]; simulationRequirement: string; isPending: boolean };
  clearPendingUpload: () => void;
}

/**
 * Zustand store to temporarily save pending files and requirements.
 * Used for immediately switching pages upon starting from the home screen,
 * leaving API calls to happen in the Process view.
 */
export const usePendingUploadStore = create<PendingUploadState>((set, get) => ({
  files: [],
  simulationRequirement: '',
  isPending: false,
  
  setPendingUpload: (files: File[], requirement: string) => set({
    files,
    simulationRequirement: requirement,
    isPending: true
  }),
  
  getPendingUpload: () => {
    const state = get();
    return {
      files: state.files,
      simulationRequirement: state.simulationRequirement,
      isPending: state.isPending
    };
  },
  
  clearPendingUpload: () => set({
    files: [],
    simulationRequirement: '',
    isPending: false
  })
}));
