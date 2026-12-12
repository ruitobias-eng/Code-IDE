export type RemoteLanguageId =
  | 'python'
  | 'javascript'
  | 'typescript'
  | 'c'
  | 'cpp'
  | 'java'
  | 'csharp'
  | 'rust'
  | 'go'
  | 'ruby'
  | 'swift'
  | 'kotlin'
  | 'dart'
  | 'perl'
  | 'scala'
  | 'julia'
  | 'php'
  | 'bash'
  | 'sql'
  | 'verilog';

export interface RemoteLanguageOption {
  id: RemoteLanguageId;
  label: string;
  pistonLanguage: string;
  pistonVersion: string;
  extension: string;
  monacoLanguage: string;
}

export interface ExecuteRequest {
  language: RemoteLanguageId;
  code: string;
  stdin?: string;
}

export interface ExecuteResponse {
  stdout: string;
  stderr: string;
  exitCode: number;
  language: string;
  version: string;
  executionTimeMs?: number;
  error?: string;
}

export interface SharedSnippet {
  id: string;
  title: string;
  language: string;
  code: string;
  createdAt: string;
  expiresAt?: string;
  userId?: string;
}

export interface ShareRequest {
  title?: string;
  language: string;
  code: string;
}

export interface ShareResponse {
  id: string;
  url: string;
  expiresAt?: string;
}

export interface UsageCounters {
  executions: number;
  aiRequests: number;
  sharedLinks: number;
}

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  avatarUrl?: string;
  verified: boolean;
  provider: 'credentials' | 'google';
  usage: UsageCounters;
  createdAt: string;
}

export interface AuthResponse {
  token: string;
  user: UserProfile;
}
