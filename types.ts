export interface Property {
  id: string;
  name: string;
  region: string;
  visited: boolean;
  notes?: string;
  coordinates?: { lat: number; lng: number }; // Optional for future expansion
}

export interface ChatMessage {
  role: 'user' | 'model';
  text: string;
}

export type FilterType = 'all' | 'visited' | 'not-visited';