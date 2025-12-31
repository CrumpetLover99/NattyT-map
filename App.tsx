import React, { useState, useEffect, useMemo, useRef } from 'react';
import MapView from './components/MapView';
import PropertyCard from './components/PropertyCard';
import { loadProperties, saveProperties } from './services/storageService';
import { Property, FilterType } from './types';
import { suggestItinerary } from './services/geminiService';
import { MAP_EDIT_URL } from './constants';

const App: React.FC = () => {
  const [properties, setProperties] = useState<Property[]>([]);
  const [filter, setFilter] = useState<FilterType>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileTab, setMobileTab] = useState<'map' | 'list'>('list');
  const [changesToSync, setChangesToSync] = useState<Set<string>>(new Set());
  
  // Modals
  const [showSyncModal, setShowSyncModal] = useState(false);
  const [showItineraryModal, setShowItineraryModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);

  // Gemini Itinerary State
  const [itineraryLoading, setItineraryLoading] = useState(false);
  const [itineraryResult, setItineraryResult] = useState<string>('');
  const [targetRegion, setTargetRegion] = useState('Dorset');

  // Add Property Form State
  const [newPropName, setNewPropName] = useState('');
  const [newPropRegion, setNewPropRegion] = useState('');

  // File Input Refs
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bulkInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Load data from local storage (simulating sheet read)
    const data = loadProperties();
    setProperties(data);
  }, []);

  useEffect(() => {
    // Save to local storage whenever properties change (simulating sheet write)
    if (properties.length > 0) {
      saveProperties(properties);
    }
  }, [properties]);

  const toggleVisited = (id: string) => {
    setProperties(prev => prev.map(p => {
      if (p.id === id) {
        return { ...p, visited: !p.visited };
      }
      return p;
    }));
    
    setChangesToSync(prev => {
        const next = new Set(prev);
        if (next.has(id)) {
            next.delete(id); // Toggle back = no change
        } else {
            next.add(id);
        }
        return next;
    });
  };

  const handleAddProperty = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPropName || !newPropRegion) return;

    const newProperty: Property = {
        id: `custom-${Date.now()}`,
        name: newPropName,
        region: newPropRegion,
        visited: false
    };

    setProperties(prev => [...prev, newProperty].sort((a, b) => a.name.localeCompare(b.name)));
    setNewPropName('');
    setNewPropRegion('');
    setShowAddModal(false);
  };

  const handleExportData = () => {
    const dataStr = JSON.stringify(properties, null, 2);
    const blob = new Blob([dataStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `trusttracker-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadTemplate = () => {
    const template = [
        {
            "id": "optional-unique-id-1",
            "name": "Bodnant Garden",
            "region": "Wales",
            "visited": false
        },
        {
            "id": "optional-unique-id-2",
            "name": "Culzean Castle",
            "region": "Scotland",
            "visited": true
        }
    ];
    const dataStr = JSON.stringify(template, null, 2);
    const blob = new Blob([dataStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `trusttracker-import-template.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleImportData = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
        try {
            const result = event.target?.result;
            if (typeof result === 'string') {
                const importedData = JSON.parse(result);
                if (Array.isArray(importedData)) {
                    // Full replace for restore
                    if (window.confirm("This will replace all current data with the backup. Are you sure?")) {
                        setProperties(importedData);
                        setShowSettingsModal(false);
                        alert("Data restored successfully!");
                    }
                } else {
                    alert("Invalid data format.");
                }
            }
        } catch (err) {
            alert("Error reading file.");
        }
    };
    reader.readAsText(file);
    // Reset input
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleBulkImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
        try {
            const result = event.target?.result;
            if (typeof result === 'string') {
                const newItems = JSON.parse(result);
                if (Array.isArray(newItems)) {
                    let addedCount = 0;
                    setProperties(prev => {
                        // Create a Set of existing names for easy duplicate checking
                        const existingNames = new Set(prev.map(p => p.name.toLowerCase()));
                        
                        const uniqueNewItems = newItems.filter((p: any) => {
                            if (!p.name || !p.region) return false;
                            if (existingNames.has(p.name.toLowerCase())) return false;
                            return true;
                        }).map((p: any) => ({
                            id: p.id || `import-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
                            name: p.name,
                            region: p.region,
                            visited: !!p.visited,
                            notes: p.notes
                        }));

                        addedCount = uniqueNewItems.length;
                        return [...prev, ...uniqueNewItems].sort((a, b) => a.name.localeCompare(b.name));
                    });
                    
                    alert(`Successfully imported ${addedCount} new properties. Duplicates were skipped.`);
                    setShowSettingsModal(false);
                } else {
                    alert("Invalid JSON format. Expected an array.");
                }
            }
        } catch (err) {
            alert("Error reading file. Please ensure it is valid JSON.");
        }
    };
    reader.readAsText(file);
    // Reset input
    if (bulkInputRef.current) bulkInputRef.current.value = '';
  };

  const generateTrip = async () => {
      setItineraryLoading(true);
      const visitedNames = properties.filter(p => p.visited).map(p => p.name);
      const result = await suggestItinerary(visitedNames, targetRegion);
      setItineraryResult(result);
      setItineraryLoading(false);
  };

  const filteredProperties = useMemo(() => {
    return properties.filter(p => {
      // Filter by status
      if (filter === 'visited' && !p.visited) return false;
      if (filter === 'not-visited' && p.visited) return false;
      
      // Filter by search query (name or region)
      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        return p.name.toLowerCase().includes(query) || p.region.toLowerCase().includes(query);
      }
      
      return true;
    });
  }, [properties, filter, searchQuery]);

  const stats = useMemo(() => {
    const visited = properties.filter(p => p.visited).length;
    const total = properties.length;
    const percentage = total === 0 ? 0 : Math.round((visited / total) * 100);
    return { visited, total, percentage };
  }, [properties]);

  return (
    <div className="flex flex-col h-screen w-full bg-slate-50 overflow-hidden">
      {/* Header */}
      <header className="bg-emerald-900 text-white shadow-lg z-20 flex-shrink-0 relative">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-white/10 p-2 rounded-lg backdrop-blur-sm">
                 <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
                </svg>
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">TrustTracker</h1>
              <p className="text-emerald-200 text-xs">National Trust Log & Map</p>
            </div>
          </div>

          <div className="flex items-center gap-4">
             {changesToSync.size > 0 && (
                 <button 
                    onClick={() => setShowSyncModal(true)}
                    className="bg-amber-400 hover:bg-amber-500 text-amber-900 px-3 py-1.5 rounded-full text-xs font-bold transition-all animate-bounce shadow-lg flex items-center gap-2"
                 >
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                      <path fillRule="evenodd" d="M15.312 11.424a5.5 5.5 0 01-9.201 2.466l-.312-.311h2.433a.75.75 0 000-1.5H3.989a.75.75 0 00-.75.75v4.242a.75.75 0 001.5 0v-2.43l.31.31a7 7 0 0011.712-3.138.75.75 0 00-1.449-.39zm1.23-3.723a.75.75 0 00.219-.53V2.929a.75.75 0 00-1.5 0V5.36l-.31-.31A7 7 0 003.239 8.188a.75.75 0 101.448.389A5.5 5.5 0 0113.89 6.11l.311.31h-2.432a.75.75 0 000 1.5h4.243a.75.75 0 00.53-.219z" clipRule="evenodd" />
                    </svg>
                    Update Map ({changesToSync.size})
                 </button>
             )}
            
            <button 
                onClick={() => setShowSettingsModal(true)}
                className="text-emerald-200 hover:text-white transition-colors p-1"
                title="Settings"
            >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-6 h-6">
                    <path fillRule="evenodd" d="M7.84 1.804A1 1 0 018.82 1h2.36a1 1 0 01.98.804l.331 1.652a6.993 6.993 0 011.929 1.115l1.598-.54a1 1 0 011.186.447l1.18 2.044a1 1 0 01-.205 1.251l-1.267 1.113a7.047 7.047 0 010 2.228l1.267 1.113a1 1 0 01.206 1.25l-1.18 2.045a1 1 0 01-1.187.447l-1.598-.54a6.993 6.993 0 01-1.929 1.115l-.33 1.652a1 1 0 01-.98.804H8.82a1 1 0 01-.98-.804l-.331-1.652a6.993 6.993 0 01-1.929-1.115l-1.598.54a1 1 0 01-1.186-.447l-1.18-2.044a1 1 0 01.205-1.251l1.267-1.114a7.05 7.05 0 010-2.227L1.821 7.773a1 1 0 01-.206-1.25l1.18-2.045a1 1 0 011.187-.447l1.598.54A6.993 6.993 0 017.51 3.456l.33-1.652zM10 13a3 3 0 100-6 3 3 0 000 6z" clipRule="evenodd" />
                </svg>
            </button>

            <div className="text-right hidden sm:block">
                <div className="text-2xl font-bold font-mono">{stats.visited} <span className="text-emerald-400 text-sm font-normal">/ {stats.total}</span></div>
                <div className="text-xs text-emerald-300 uppercase tracking-wide">Properties Visited</div>
            </div>
          </div>
          
          {/* Mobile Stats Compact */}
          <div className="sm:hidden bg-emerald-800 px-3 py-1 rounded-full text-xs font-bold border border-emerald-700 ml-2">
             {stats.visited} / {stats.total}
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="flex-1 flex overflow-hidden relative">
        
        {/* Left Panel: Property List */}
        <div className={`w-full md:w-[450px] flex-shrink-0 bg-white border-r border-gray-200 flex flex-col z-10 transition-transform duration-300 absolute md:relative h-full ${mobileTab === 'list' ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}`}>
          
          {/* Controls */}
          <div className="p-4 border-b border-gray-100 bg-white">
            
            {/* Search Bar & Add Button */}
            <div className="flex gap-2 mb-4">
                <div className="relative flex-1">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <svg className="h-4 w-4 text-gray-400" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z" clipRule="evenodd" />
                    </svg>
                </div>
                <input
                    type="text"
                    placeholder="Search properties or regions..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="block w-full pl-9 pr-3 py-2.5 border border-gray-200 rounded-lg leading-5 bg-gray-50 placeholder-gray-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500 text-sm transition-all shadow-sm text-gray-900"
                />
                {searchQuery && (
                    <button 
                    onClick={() => setSearchQuery('')}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600"
                    >
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                        <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
                    </svg>
                    </button>
                )}
                </div>
                <button
                    onClick={() => setShowAddModal(true)}
                    className="flex-shrink-0 bg-emerald-600 hover:bg-emerald-700 text-white p-2.5 rounded-lg transition-colors shadow-sm"
                    title="Add Property"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5">
                        <path d="M10.75 4.75a.75.75 0 00-1.5 0v4.5h-4.5a.75.75 0 000 1.5h4.5v4.5a.75.75 0 001.5 0v-4.5h4.5a.75.75 0 000-1.5h-4.5v-4.5z" />
                    </svg>
                </button>
            </div>

            <div className="flex gap-2 mb-4">
              {(['all', 'visited', 'not-visited'] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={`flex-1 py-2 px-3 rounded-lg text-xs font-medium capitalize transition-all ${
                    filter === f 
                    ? 'bg-emerald-100 text-emerald-800 ring-2 ring-emerald-500/20' 
                    : 'bg-gray-50 text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  {f.replace('-', ' ')}
                </button>
              ))}
            </div>
            <div className="flex justify-between items-center text-xs text-gray-400">
               <span>Showing {filteredProperties.length} items</span>
               <button onClick={() => setShowItineraryModal(true)} className="text-emerald-600 hover:underline flex items-center gap-1">
                 <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                  <path fillRule="evenodd" d="M9.661 2.237a.531.531 0 01.678 0 11.947 11.947 0 006.878 2.743c.133.003.237.126.216.258l-.916 5.95c-.065.426-.412.744-.84.768a14.202 14.202 0 01-3.18.351v.99a2.75 2.75 0 01-5.5 0v-.99c-1.077-.05-2.143-.167-3.18-.352-.428-.024-.775-.342-.84-.768l-.916-5.95a.256.256 0 01.216-.258 11.947 11.947 0 006.878-2.743z" clipRule="evenodd" />
                  <path d="M5.5 13a.75.75 0 000 1.5h9a.75.75 0 000-1.5h-9z" />
                 </svg>
                 Plan a trip
               </button>
            </div>
          </div>

          {/* Scrollable List */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar bg-slate-50">
            {filteredProperties.length === 0 ? (
              <div className="text-center py-10 text-gray-400">
                <p>No properties found.</p>
                {searchQuery && (
                   <button 
                    onClick={() => setSearchQuery('')}
                    className="mt-2 text-emerald-600 text-sm hover:underline"
                   >
                     Clear search
                   </button>
                )}
              </div>
            ) : (
              filteredProperties.map(p => (
                <PropertyCard 
                  key={p.id} 
                  property={p} 
                  onToggleVisited={toggleVisited} 
                />
              ))
            )}
            
            <div className="pt-8 pb-4 text-center">
                <p className="text-[10px] text-gray-400 max-w-xs mx-auto">
                    Note: Toggling "Visited" saves to your local device browser storage.
                </p>
            </div>
          </div>
        </div>

        {/* Right Panel: Map */}
        <div className={`flex-1 h-full absolute md:relative w-full transition-transform duration-300 ${mobileTab === 'map' ? 'translate-x-0' : 'translate-x-full md:translate-x-0'}`}>
          <MapView />
        </div>

        {/* Mobile Tab Bar */}
        <div className="md:hidden absolute bottom-6 left-1/2 transform -translate-x-1/2 bg-white rounded-full shadow-xl border border-gray-200 p-1 flex gap-1 z-30">
          <button
            onClick={() => setMobileTab('list')}
            className={`px-6 py-2 rounded-full text-sm font-semibold transition-colors ${mobileTab === 'list' ? 'bg-emerald-900 text-white' : 'text-gray-600 hover:bg-gray-100'}`}
          >
            List
          </button>
          <button
            onClick={() => setMobileTab('map')}
            className={`px-6 py-2 rounded-full text-sm font-semibold transition-colors ${mobileTab === 'map' ? 'bg-emerald-900 text-white' : 'text-gray-600 hover:bg-gray-100'}`}
          >
            Map
          </button>
        </div>

      </div>

      {/* Settings Modal */}
      {showSettingsModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden flex flex-col max-h-[85vh]">
                <div className="p-5 border-b border-gray-100 bg-gray-50 flex justify-between items-center flex-shrink-0">
                    <h3 className="text-lg font-bold text-gray-900">Settings</h3>
                    <button onClick={() => setShowSettingsModal(false)} className="text-gray-400 hover:text-gray-600">
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5">
                            <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
                        </svg>
                    </button>
                </div>
                <div className="p-6 space-y-8 overflow-y-auto">
                    {/* Backup Section */}
                    <div>
                        <h4 className="text-sm font-semibold text-emerald-900 mb-2 border-b border-gray-100 pb-1">1. Full Backup & Restore</h4>
                        <p className="text-xs text-gray-500 mb-4">
                            Save a copy of your current list and progress, or restore from a previous backup. 
                            <span className="font-semibold text-red-500"> Warning: Restore replaces all current data.</span>
                        </p>
                        <div className="flex gap-3">
                            <button 
                                onClick={handleExportData}
                                className="flex-1 py-2 px-3 bg-white border border-gray-300 text-gray-700 rounded-lg font-medium text-xs hover:bg-gray-50 transition-colors flex items-center justify-center gap-2"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-3 h-3">
                                    <path d="M10.75 2.75a.75.75 0 00-1.5 0v8.614L6.295 8.235a.75.75 0 10-1.09 1.03l4.25 4.5a.75.75 0 001.09 0l4.25-4.5a.75.75 0 00-1.09-1.03l-2.955 3.129V2.75z" />
                                    <path d="M3.5 12.75a.75.75 0 00-1.5 0v2.5A2.75 2.75 0 004.75 18h10.5A2.75 2.75 0 0018 15.25v-2.5a.75.75 0 00-1.5 0v2.5c0 .69-.56 1.25-1.25 1.25H4.75c-.69 0-1.25-.56-1.25-1.25v-2.5z" />
                                </svg>
                                Download Backup
                            </button>
                            
                            <div className="relative flex-1">
                                <input 
                                    type="file" 
                                    ref={fileInputRef}
                                    onChange={handleImportData}
                                    accept=".json"
                                    className="hidden" 
                                />
                                <button 
                                    onClick={() => fileInputRef.current?.click()}
                                    className="w-full py-2 px-3 bg-white border border-gray-300 text-gray-700 rounded-lg font-medium text-xs hover:bg-gray-50 transition-colors flex items-center justify-center gap-2"
                                >
                                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-3 h-3">
                                        <path d="M9.25 13.25a.75.75 0 001.5 0V4.636l2.955 3.129a.75.75 0 001.09-1.03l-4.25-4.5a.75.75 0 00-1.09 0l-4.25 4.5a.75.75 0 101.09 1.03L9.25 4.636v8.614z" />
                                        <path d="M3.5 12.75a.75.75 0 00-1.5 0v2.5A2.75 2.75 0 004.75 18h10.5A2.75 2.75 0 0018 15.25v-2.5a.75.75 0 00-1.5 0v2.5c0 .69-.56 1.25-1.25 1.25H4.75c-.69 0-1.25-.56-1.25-1.25v-2.5z" />
                                    </svg>
                                    Restore Backup
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Bulk Import Section */}
                    <div>
                        <h4 className="text-sm font-semibold text-emerald-900 mb-2 border-b border-gray-100 pb-1">2. Bulk Import Properties</h4>
                        <p className="text-xs text-gray-500 mb-3">
                            Add multiple properties (e.g., Scotland, Wales) without deleting your existing list. Duplicates will be skipped.
                        </p>
                        
                        <div className="bg-slate-800 rounded-lg p-3 mb-4 overflow-x-auto">
                            <p className="text-[10px] text-gray-400 mb-1 font-mono uppercase">Required JSON Format:</p>
                            <pre className="text-[10px] text-emerald-300 font-mono leading-relaxed">
{`[
  {
    "name": "Bodnant Garden",
    "region": "Wales",
    "visited": false
  },
  ...
]`}
                            </pre>
                        </div>

                        <div className="flex gap-3">
                             <button 
                                onClick={handleDownloadTemplate}
                                className="flex-1 py-2 px-3 bg-emerald-50 text-emerald-700 border border-emerald-100 rounded-lg font-medium text-xs hover:bg-emerald-100 transition-colors"
                            >
                                Get Template
                            </button>
                             <div className="relative flex-1">
                                <input 
                                    type="file" 
                                    ref={bulkInputRef}
                                    onChange={handleBulkImport}
                                    accept=".json"
                                    className="hidden" 
                                />
                                <button 
                                    onClick={() => bulkInputRef.current?.click()}
                                    className="w-full py-2 px-3 bg-emerald-600 text-white rounded-lg font-medium text-xs hover:bg-emerald-700 transition-colors shadow-sm flex items-center justify-center gap-2"
                                >
                                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-3 h-3">
                                        <path d="M10.75 4.75a.75.75 0 00-1.5 0v4.5h-4.5a.75.75 0 000 1.5h4.5v4.5a.75.75 0 001.5 0v-4.5h4.5a.75.75 0 000-1.5h-4.5v-4.5z" />
                                    </svg>
                                    Import File
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
                <div className="p-4 bg-gray-50 border-t border-gray-100 text-center">
                    <button onClick={() => setShowSettingsModal(false)} className="text-xs text-gray-500 hover:text-gray-800 underline">Close Settings</button>
                </div>
            </div>
          </div>
      )}

      {/* Add Property Modal */}
      {showAddModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm overflow-hidden">
                <form onSubmit={handleAddProperty}>
                    <div className="p-5 border-b border-gray-100 bg-gray-50 flex justify-between items-center">
                        <h3 className="text-lg font-bold text-gray-900">Add Property</h3>
                        <button type="button" onClick={() => setShowAddModal(false)} className="text-gray-400 hover:text-gray-600">
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5">
                                <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
                            </svg>
                        </button>
                    </div>
                    <div className="p-6 space-y-4">
                        <p className="text-sm text-gray-600">
                            Add a property from Scotland, Wales, or Northern Ireland manually.
                        </p>
                        <div>
                            <label className="block text-xs font-medium text-gray-700 mb-1">Property Name</label>
                            <input 
                                required
                                type="text" 
                                value={newPropName}
                                onChange={e => setNewPropName(e.target.value)}
                                className="w-full border border-gray-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                                placeholder="e.g. Bodnant Garden"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-gray-700 mb-1">Region / Country</label>
                            <input 
                                required
                                type="text" 
                                value={newPropRegion}
                                onChange={e => setNewPropRegion(e.target.value)}
                                className="w-full border border-gray-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                                placeholder="e.g. Wales"
                            />
                        </div>
                    </div>
                    <div className="p-5 border-t border-gray-100 bg-gray-50 flex justify-end gap-3">
                         <button 
                            type="button"
                            onClick={() => setShowAddModal(false)}
                            className="px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-200 rounded-lg"
                        >
                            Cancel
                        </button>
                        <button 
                            type="submit"
                            className="px-4 py-2 text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm"
                        >
                            Add Property
                        </button>
                    </div>
                </form>
            </div>
          </div>
      )}

      {/* Itinerary Modal */}
      {showItineraryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
                <div className="p-6 border-b border-gray-100 bg-emerald-50">
                    <h2 className="text-xl font-bold text-emerald-900">AI Trip Planner</h2>
                    <p className="text-sm text-emerald-700 mt-1">Find new places based on what you haven't seen yet.</p>
                </div>
                
                <div className="p-6 overflow-y-auto">
                    {!itineraryResult ? (
                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Target Region</label>
                                <select 
                                    value={targetRegion}
                                    onChange={(e) => setTargetRegion(e.target.value)}
                                    className="w-full border border-gray-300 rounded-lg p-2.5 bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                                >
                                    <option>Dorset</option>
                                    <option>Cornwall</option>
                                    <option>Lake District</option>
                                    <option>Kent</option>
                                    <option>Yorkshire</option>
                                </select>
                            </div>
                            <p className="text-sm text-gray-500">
                                This will use Gemini AI to check your visited list and suggest 3 unvisited properties in {targetRegion}.
                            </p>
                        </div>
                    ) : (
                        <div className="prose prose-sm prose-emerald">
                            <h3 className="text-lg font-semibold text-gray-900 mb-2">Suggestions for {targetRegion}:</h3>
                            <div className="whitespace-pre-line text-gray-700 leading-relaxed">
                                {itineraryResult}
                            </div>
                        </div>
                    )}
                </div>

                <div className="p-4 border-t border-gray-100 bg-gray-50 flex justify-end gap-3">
                    <button 
                        onClick={() => { setShowItineraryModal(false); setItineraryResult(''); }}
                        className="px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-800 hover:bg-gray-200 rounded-lg"
                    >
                        Close
                    </button>
                    {!itineraryResult && (
                        <button 
                            onClick={generateTrip}
                            disabled={itineraryLoading}
                            className="px-4 py-2 text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm disabled:opacity-50 flex items-center gap-2"
                        >
                            {itineraryLoading ? 'Planning...' : 'Generate Itinerary'}
                        </button>
                    )}
                </div>
            </div>
        </div>
      )}

      {/* Sync Assistant Modal */}
      {showSyncModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
              <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
                  <div className="p-5 border-b border-gray-100 bg-amber-50">
                      <h3 className="text-lg font-bold text-amber-900 flex items-center gap-2">
                          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5 text-amber-600">
                              <path fillRule="evenodd" d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495zM10 5a.75.75 0 01.75.75v3.5a.75.75 0 01-1.5 0v-3.5A.75.75 0 0110 5zm0 9a1 1 0 100-2 1 1 0 000 2z" clipRule="evenodd" />
                          </svg>
                          Manual Map Sync Required
                      </h3>
                      <p className="text-xs text-amber-800 mt-2 leading-relaxed">
                          Browser security prevents this app from directly editing the Google Map. You must update the icons manually to see them change on the map.
                      </p>
                  </div>
                  
                  <div className="p-5 max-h-[50vh] overflow-y-auto">
                      <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3">Changes to Apply ({changesToSync.size})</h4>
                      <ul className="space-y-2">
                          {Array.from(changesToSync).map(id => {
                              const prop = properties.find(p => p.id === id);
                              if (!prop) return null;
                              return (
                                  <li key={id} className="flex items-center justify-between text-sm p-2 bg-gray-50 rounded border border-gray-100">
                                      <span className="font-medium text-gray-800">{prop.name}</span>
                                      <span className={`text-xs px-2 py-0.5 rounded font-semibold ${prop.visited ? 'bg-green-100 text-green-700' : 'bg-gray-200 text-gray-600'}`}>
                                          Set to: {prop.visited ? 'Full Color' : 'Faded'}
                                      </span>
                                  </li>
                              );
                          })}
                      </ul>
                  </div>

                  <div className="p-5 bg-gray-50 border-t border-gray-100 flex flex-col gap-3">
                      <a 
                          href={MAP_EDIT_URL} 
                          target="_blank" 
                          rel="noreferrer"
                          className="flex justify-center items-center gap-2 w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold text-sm transition-colors shadow-sm"
                      >
                          Open Map Editor <span aria-hidden="true">&rarr;</span>
                      </a>
                      <button 
                          onClick={() => {
                              setChangesToSync(new Set());
                              setShowSyncModal(false);
                          }}
                          className="text-gray-500 hover:text-gray-700 text-xs font-medium underline"
                      >
                          I've updated them, clear this list
                      </button>
                      <button 
                          onClick={() => setShowSyncModal(false)}
                          className="w-full py-2 bg-white border border-gray-300 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50"
                      >
                          Close
                      </button>
                  </div>
              </div>
          </div>
      )}
    </div>
  );
};

export default App;