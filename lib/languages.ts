import type { RemoteLanguageId, RemoteLanguageOption } from '@/types/integration';

export const REMOTE_LANGUAGES: RemoteLanguageOption[] = [
  { id: 'python', label: 'Python 3', pistonLanguage: 'python', pistonVersion: '3.10.0', extension: 'py', monacoLanguage: 'python' },
  { id: 'javascript', label: 'JavaScript (Node)', pistonLanguage: 'javascript', pistonVersion: '18.15.0', extension: 'js', monacoLanguage: 'javascript' },
  { id: 'typescript', label: 'TypeScript', pistonLanguage: 'typescript', pistonVersion: '5.0.3', extension: 'ts', monacoLanguage: 'typescript' },
  { id: 'c', label: 'C (GCC)', pistonLanguage: 'c', pistonVersion: '10.2.0', extension: 'c', monacoLanguage: 'c' },
  { id: 'cpp', label: 'C++ (G++)', pistonLanguage: 'c++', pistonVersion: '10.2.0', extension: 'cpp', monacoLanguage: 'cpp' },
  { id: 'java', label: 'Java', pistonLanguage: 'java', pistonVersion: '15.0.2', extension: 'java', monacoLanguage: 'java' },
  { id: 'csharp', label: 'C# (.NET)', pistonLanguage: 'csharp', pistonVersion: '6.12.0', extension: 'cs', monacoLanguage: 'csharp' },
  { id: 'rust', label: 'Rust', pistonLanguage: 'rust', pistonVersion: '1.68.2', extension: 'rs', monacoLanguage: 'rust' },
  { id: 'go', label: 'Go', pistonLanguage: 'go', pistonVersion: '1.16.2', extension: 'go', monacoLanguage: 'go' },
  { id: 'ruby', label: 'Ruby', pistonLanguage: 'ruby', pistonVersion: '3.0.1', extension: 'rb', monacoLanguage: 'ruby' },
  { id: 'swift', label: 'Swift', pistonLanguage: 'swift', pistonVersion: '5.3.3', extension: 'swift', monacoLanguage: 'swift' },
  { id: 'kotlin', label: 'Kotlin', pistonLanguage: 'kotlin', pistonVersion: '1.8.20', extension: 'kt', monacoLanguage: 'kotlin' },
  { id: 'dart', label: 'Dart', pistonLanguage: 'dart', pistonVersion: '2.19.6', extension: 'dart', monacoLanguage: 'dart' },
  { id: 'perl', label: 'Perl', pistonLanguage: 'perl', pistonVersion: '5.36.0', extension: 'pl', monacoLanguage: 'perl' },
  { id: 'scala', label: 'Scala', pistonLanguage: 'scala', pistonVersion: '3.2.2', extension: 'scala', monacoLanguage: 'scala' },
  { id: 'julia', label: 'Julia', pistonLanguage: 'julia', pistonVersion: '1.8.5', extension: 'jl', monacoLanguage: 'julia' },
  { id: 'php', label: 'PHP', pistonLanguage: 'php', pistonVersion: '8.2.3', extension: 'php', monacoLanguage: 'php' },
  { id: 'bash', label: 'Bash', pistonLanguage: 'bash', pistonVersion: '5.2.0', extension: 'sh', monacoLanguage: 'shell' },
  { id: 'sql', label: 'SQLite3', pistonLanguage: 'sqlite3', pistonVersion: '3.36.0', extension: 'sql', monacoLanguage: 'sql' },
  { id: 'verilog', label: 'Verilog', pistonLanguage: 'verilog', pistonVersion: '11.0.0', extension: 'v', monacoLanguage: 'verilog' },
];

export function getRemoteLanguageById(id: RemoteLanguageId): RemoteLanguageOption | undefined {
  return REMOTE_LANGUAGES.find((lang) => lang.id === id);
}

export function inferRemoteLanguageFromFilename(filename: string): RemoteLanguageId | null {
  const ext = filename.split('.').pop()?.toLowerCase();
  if (!ext) return null;
  const match = REMOTE_LANGUAGES.find((lang) => lang.extension === ext);
  return match ? match.id : null;
}
