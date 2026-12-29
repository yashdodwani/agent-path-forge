import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { Module, Message, UserProfile, GapAnalysis } from '@/types/api';

export type ModuleStatus = 'not_started' | 'in_progress' | 'completed';

interface ModuleProgress {
  [moduleId: number]: ModuleStatus;
}

interface ClickedResources {
  [moduleId: number]: string[];
}

interface ResourceClickResult {
  status: ModuleStatus;
  statusChanged: boolean;
  clickedCount: number;
  totalResources: number;
}

interface AppState {
  // Roadmap data
  modules: Module[];
  moduleProgress: ModuleProgress;
  clickedResources: ClickedResources;
  currentRoadmapId: string | null;

  // Conversation data
  conversationId: number | null;
  messages: Message[];

  // User profile
  userProfile: UserProfile | null;

  // Gap analysis (populated only when roadmap was generated from resume + JD)
  gapAnalysis: GapAnalysis | null;

  // UI state
  selectedModuleId: number | null;
  viewMode: '3d' | '2d';

  // Actions
  setModules: (modules: Module[]) => void;
  setModuleProgress: (moduleId: number, status: ModuleStatus) => void;
  recordResourceClick: (
    moduleId: number,
    resourceUrl: string,
    totalResources: number
  ) => ResourceClickResult;
  syncProgressFromServer: (
    progress: Record<string, ModuleStatus>,
    clicked: Record<string, string[]>
  ) => void;
  setCurrentRoadmapId: (id: string | null) => void;
  setConversationId: (id: number | null) => void;
  addMessage: (message: Message) => void;
  setMessages: (messages: Message[]) => void;
  setUserProfile: (profile: UserProfile | null) => void;
  setGapAnalysis: (gapAnalysis: GapAnalysis | null) => void;
  setSelectedModuleId: (id: number | null) => void;
  setViewMode: (mode: '3d' | '2d') => void;
  resetRoadmap: () => void;
}

const STATUS_RANK: Record<ModuleStatus, number> = {
  not_started: 0,
  in_progress: 1,
  completed: 2,
};

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      // Initial state
      modules: [],
      moduleProgress: {},
      clickedResources: {},
      currentRoadmapId: null,
      conversationId: null,
      messages: [],
      userProfile: null,
      gapAnalysis: null,
      selectedModuleId: null,
      viewMode: '2d',

      // Actions
      setModules: (modules) => {
        const rawArray: any[] = Array.isArray(modules)
          ? modules
          : Array.isArray((modules as any)?.modules)
          ? (modules as any).modules
          : Array.isArray((modules as any)?.roadmap)
          ? (modules as any).roadmap
          : [];

        // Normalize incoming module objects to the app's Module shape,
        // preserving canonical fields (module_name, estimated_time, why_needed)
        const modArray: Module[] = rawArray.map((m: any, idx: number) => ({
          id: m.id ?? idx + 1,
          module_name: m.module_name ?? m.title ?? `Module ${idx + 1}`,
          description: m.description ?? m.summary ?? '',
          estimated_time: m.estimated_time ?? m.estimated_duration ?? '',
          why_needed: m.why_needed ?? m.why ?? '',
          skills_covered: m.skills_covered ?? m.skills ?? [],
          resources: m.resources ?? m.resources_list ?? [],
        }));

        const progress: ModuleProgress = {};
        modArray.forEach((module) => {
          progress[module.id] = 'not_started';
        });
        set({ modules: modArray, moduleProgress: progress, clickedResources: {} });
      },

      setModuleProgress: (moduleId, status) =>
        set((state) => {
          const nextClicked = { ...(state.clickedResources || {}) };
          if (status === 'not_started') {
            delete nextClicked[moduleId];
          }
          return {
            moduleProgress: {
              ...state.moduleProgress,
              [moduleId]: status,
            },
            clickedResources: nextClicked,
          };
        }),

      recordResourceClick: (moduleId, resourceUrl, totalResources) => {
        const state = get();
        const existingUrls = state.clickedResources?.[moduleId] || [];
        const updatedUrls = existingUrls.includes(resourceUrl)
          ? existingUrls
          : [...existingUrls, resourceUrl];

        const clickedCount = updatedUrls.length;
        const effectiveTotal = Math.max(totalResources, clickedCount);
        const currentStatus: ModuleStatus = state.moduleProgress[moduleId] || 'not_started';

        let derivedStatus: ModuleStatus = 'not_started';
        if (effectiveTotal > 0 && clickedCount >= effectiveTotal) {
          derivedStatus = 'completed';
        } else if (clickedCount > 0) {
          derivedStatus = 'in_progress';
        }

        // Only advance upward on link click (never downgrade an already completed module)
        const finalStatus: ModuleStatus =
          STATUS_RANK[derivedStatus] >= STATUS_RANK[currentStatus]
            ? derivedStatus
            : currentStatus;
        const statusChanged = finalStatus !== currentStatus;

        set({
          clickedResources: {
            ...(state.clickedResources || {}),
            [moduleId]: updatedUrls,
          },
          moduleProgress: {
            ...state.moduleProgress,
            [moduleId]: finalStatus,
          },
        });

        return {
          status: finalStatus,
          statusChanged,
          clickedCount,
          totalResources: effectiveTotal,
        };
      },

      syncProgressFromServer: (serverProgress, serverClicked) =>
        set((state) => {
          const nextProgress: ModuleProgress = { ...state.moduleProgress };
          Object.entries(serverProgress || {}).forEach(([key, val]) => {
            const id = Number(key);
            if (!Number.isNaN(id) && val) {
              nextProgress[id] = val;
            }
          });

          const nextClicked: ClickedResources = { ...(state.clickedResources || {}) };
          Object.entries(serverClicked || {}).forEach(([key, urls]) => {
            const id = Number(key);
            if (!Number.isNaN(id) && Array.isArray(urls)) {
              const merged = Array.from(new Set([...(nextClicked[id] || []), ...urls]));
              nextClicked[id] = merged;
            }
          });

          return {
            moduleProgress: nextProgress,
            clickedResources: nextClicked,
          };
        }),

      setCurrentRoadmapId: (id) => set({ currentRoadmapId: id }),

      setConversationId: (id) => set({ conversationId: id }),

      addMessage: (message) =>
        set((state) => ({
          messages: [...state.messages, { ...message, timestamp: new Date().toISOString() }],
        })),

      setMessages: (messages) => set({ messages }),

      setUserProfile: (profile) => set({ userProfile: profile }),

      setGapAnalysis: (gapAnalysis) => set({ gapAnalysis }),

      setSelectedModuleId: (id) => set({ selectedModuleId: id }),

      setViewMode: (mode) => set({ viewMode: mode }),

      resetRoadmap: () =>
        set({
          modules: [],
          moduleProgress: {},
          clickedResources: {},
          currentRoadmapId: null,
          conversationId: null,
          messages: [],
          selectedModuleId: null,
          gapAnalysis: null,
        }),
    }),
    {
      name: 'edupath-storage',
      partialize: (state) => ({
        modules: state.modules,
        moduleProgress: state.moduleProgress,
        clickedResources: state.clickedResources,
        currentRoadmapId: state.currentRoadmapId,
        conversationId: state.conversationId,
        userProfile: state.userProfile,
        gapAnalysis: state.gapAnalysis,
        viewMode: state.viewMode,
      }),
    }
  )
);
