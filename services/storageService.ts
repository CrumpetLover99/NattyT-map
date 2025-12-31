import { Property } from '../types';
import { INITIAL_PROPERTIES } from '../constants';

// Bumped version to v2 to invalidate the old short list of 15 properties
const STORAGE_KEY = 'nt_tracker_data_v2';

export const loadProperties = (): Property[] => {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored) {
    return JSON.parse(stored);
  }
  return INITIAL_PROPERTIES;
};

export const saveProperties = (properties: Property[]) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(properties));
  // In a real application with backend integration, 
  // this is where we would call the Google Sheets API 
  // to update the specific cell for 'Visited'.
  console.log('Syncing to "Sheet" (LocalStorage)...', properties);
};

export const resetData = () => {
    localStorage.removeItem(STORAGE_KEY);
    return INITIAL_PROPERTIES;
}