
export enum Language {
  ENGLISH = 'en',
  MARATHI = 'mr',
  HINDI = 'hi'
}

export enum Category {
  FARMER = 'Farmer',
  STUDENT = 'Student',
  EMPLOYED = 'Employed',
  UNEMPLOYED = 'Unemployed',
  WOMEN = 'Women',
  DISABLED = 'Disabled Person',
  SENIOR_CITIZEN = 'Senior Citizen'
}

export interface Message {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: number;
  sources?: string[];
}

export interface ChatSession {
  id: string;
  category: Category;
  language: Language;
  messages: Message[];
  timestamp: number;
}

export type AppView = 'hero' | 'category' | 'chat' | 'history';

export interface AppState {
  view: AppView;
  userEmail: string | null;
  language: Language | null;
  category: Category | null;
  messages: Message[];
  isThinking: boolean;
  theme: 'light' | 'dark';
  isSettingsOpen: boolean;
  searchHistory: ChatSession[];
}
