import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { PromptItem } from '@/types/ide';

interface PromptState {
  prompts: PromptItem[];
  activePromptId: string | null;

  selectPrompt: (id: string | null) => void;
  createPrompt: (item: Omit<PromptItem, 'id' | 'createdAt' | 'updatedAt' | 'versions'>) => string;
  updatePrompt: (id: string, patch: Partial<Pick<PromptItem, 'title' | 'description' | 'category' | 'content' | 'systemPrompt' | 'recommendedModel' | 'variables'>>, versionNote?: string) => void;
  deletePrompt: (id: string) => void;
  toggleFavorite: (id: string) => void;
}

const INITIAL_PROMPTS: PromptItem[] = [
  {
    id: 'prompt-react-refactor',
    title: 'React Component Refactor',
    description: 'Refactor a React + TypeScript component for strict typing and clean separation of concerns.',
    category: 'Refactoring',
    content: 'Refactor {{componentName}} to eliminate prop drilling, improve TypeScript strictness, and preserve existing behavior.',
    systemPrompt: 'You are a senior React and TypeScript architect. Output clean, minimal diffs without unnecessary abstractions.',
    recommendedModel: 'gemini-4-hydrogen',
    variables: ['componentName'],
    favorite: true,
    createdAt: 1730000000000,
    updatedAt: 1730000000000,
    versions: [
      {
        version: 1,
        content: 'Refactor {{componentName}} to eliminate prop drilling, improve TypeScript strictness, and preserve existing behavior.',
        systemPrompt: 'You are a senior React and TypeScript architect. Output clean, minimal diffs without unnecessary abstractions.',
        updatedAt: 1730000000000,
        note: 'Initial template',
      },
    ],
  },
  {
    id: 'prompt-debug-root-cause',
    title: 'Root Cause Diagnostics',
    description: 'Trace stack traces and state mutations to pinpoint root causes.',
    category: 'Debugging',
    content: 'Analyze the error in {{filePath}} and identify the exact root cause and minimal fix.',
    systemPrompt: 'Focus on verifiable causes, edge cases, and regression tests.',
    recommendedModel: 'gemini-4-neon',
    variables: ['filePath'],
    favorite: false,
    createdAt: 1730000000000,
    updatedAt: 1730000000000,
    versions: [
      {
        version: 1,
        content: 'Analyze the error in {{filePath}} and identify the exact root cause and minimal fix.',
        systemPrompt: 'Focus on verifiable causes, edge cases, and regression tests.',
        updatedAt: 1730000000000,
        note: 'Initial template',
      },
    ],
  },
];

export const usePromptStore = create<PromptState>()(
  persist(
    (set) => ({
      prompts: INITIAL_PROMPTS,
      activePromptId: INITIAL_PROMPTS[0].id,

      selectPrompt: (id) => set({ activePromptId: id }),

      createPrompt: (item) => {
        const now = Date.now();
        const id = `prompt-${now}`;
        const created: PromptItem = {
          ...item,
          id,
          createdAt: now,
          updatedAt: now,
          versions: [
            {
              version: 1,
              content: item.content,
              systemPrompt: item.systemPrompt,
              updatedAt: now,
              note: 'Created',
            },
          ],
        };
        set((s) => ({
          prompts: [created, ...s.prompts],
          activePromptId: id,
        }));
        return id;
      },

      updatePrompt: (id, patch, versionNote = 'Updated prompt') =>
        set((s) => ({
          prompts: s.prompts.map((p) => {
            if (p.id !== id) return p;
            const now = Date.now();
            const nextContent = patch.content ?? p.content;
            const nextSystem = patch.systemPrompt ?? p.systemPrompt;
            const contentChanged = nextContent !== p.content || nextSystem !== p.systemPrompt;
            const nextVersions = contentChanged
              ? [
                  {
                    version: p.versions.length + 1,
                    content: nextContent,
                    systemPrompt: nextSystem,
                    updatedAt: now,
                    note: versionNote,
                  },
                  ...p.versions,
                ]
              : p.versions;
            return {
              ...p,
              ...patch,
              updatedAt: now,
              versions: nextVersions,
            };
          }),
        })),

      deletePrompt: (id) =>
        set((s) => {
          const next = s.prompts.filter((p) => p.id !== id);
          return {
            prompts: next,
            activePromptId: s.activePromptId === id ? next[0]?.id ?? null : s.activePromptId,
          };
        }),

      toggleFavorite: (id) =>
        set((s) => ({
          prompts: s.prompts.map((p) => (p.id === id ? { ...p, favorite: !p.favorite } : p)),
        })),
    }),
    {
      name: 'code-ide-prompts-v1',
    }
  )
);
