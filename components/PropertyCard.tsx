import React, { useState } from 'react';
import { Property } from '../types';
import { getPropertyInsights } from '../services/geminiService';

interface PropertyCardProps {
  property: Property;
  onToggleVisited: (id: string) => void;
}

const PropertyCard: React.FC<PropertyCardProps> = ({ property, onToggleVisited }) => {
  const [insight, setInsight] = useState<string | null>(null);
  const [loadingInsight, setLoadingInsight] = useState(false);

  const handleAskAI = async () => {
    if (insight) return; // Already loaded
    setLoadingInsight(true);
    const text = await getPropertyInsights(property.name);
    setInsight(text);
    setLoadingInsight(false);
  };

  // Styles to replicate the Map's aesthetic:
  // Unvisited: Faded, grayish, low opacity
  // Visited: Full opacity, colorful, vibrant
  
  const containerClasses = property.visited 
    ? 'bg-white border-emerald-500 ring-1 ring-emerald-500 shadow-md opacity-100'
    : 'bg-slate-50 border-gray-200 opacity-70 hover:opacity-100 transition-opacity grayscale-[0.5] hover:grayscale-0';

  return (
    <div className={`p-4 rounded-xl border transition-all duration-300 ${containerClasses}`}>
      <div className="flex justify-between items-start">
        <div>
          <h3 className={`text-lg font-bold ${property.visited ? 'text-emerald-900' : 'text-slate-600'}`}>
            {property.name}
          </h3>
          <p className={`text-sm font-medium ${property.visited ? 'text-emerald-700' : 'text-slate-400'}`}>
            {property.region}
          </p>
        </div>
        <button
          onClick={() => onToggleVisited(property.id)}
          className={`flex-shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
            property.visited
              ? 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm'
              : 'bg-slate-200 text-slate-500 hover:bg-slate-300'
          }`}
        >
          {property.visited ? '✓ Visited' : 'Mark Visited'}
        </button>
      </div>

      <div className="mt-4 flex items-center justify-end">
        <button
          onClick={handleAskAI}
          disabled={loadingInsight}
          className={`text-xs flex items-center gap-1 font-medium ${property.visited ? 'text-emerald-600' : 'text-slate-500 hover:text-blue-600'}`}
        >
          {loadingInsight ? (
            <span className="animate-pulse">Thinking...</span>
          ) : (
            <>
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4">
                <path fillRule="evenodd" d="M9 4.5a.75.75 0 01.721.544l.813 2.846a3.75 3.75 0 002.576 2.576l2.846.813a.75.75 0 010 1.442l-2.846.813a3.75 3.75 0 00-2.576 2.576l-.813 2.846a.75.75 0 01-1.442 0l-.813-2.846a3.75 3.75 0 00-2.576-2.576l-2.846-.813a.75.75 0 010-1.442l2.846-.813a3.75 3.75 0 002.576-2.576l.813-2.846A.75.75 0 019 4.5zM6.97 6.97L5.636 5.636a1.5 1.5 0 00-2.121 0l-.354.354a1.5 1.5 0 000 2.121l1.334 1.334 3.109-3.109zm8.94 8.94l3.109-3.109 1.334 1.334a1.5 1.5 0 010 2.121l-.354.354a1.5 1.5 0 01-2.121 0l-1.334-1.334-.634.634zm-8.94.634l-.634-.634-1.334 1.334a1.5 1.5 0 000 2.121l.354.354a1.5 1.5 0 002.121 0l1.334-1.334 3.109-3.109-3.109 3.109z" clipRule="evenodd" />
              </svg>
              {insight ? 'Refresh Info' : 'AI Guide'}
            </>
          )}
        </button>
      </div>
      
      {insight && (
        <div className="mt-3 text-sm text-gray-700 bg-emerald-50 p-3 rounded-lg border border-emerald-100 italic">
          "{insight}"
        </div>
      )}
    </div>
  );
};

export default PropertyCard;