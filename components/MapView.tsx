import React from 'react';
import { MAP_EMBED_URL } from '../constants';

const MapView: React.FC = () => {
  return (
    <div className="w-full h-full bg-gray-200 relative overflow-hidden rounded-xl shadow-inner">
      <iframe
        src={MAP_EMBED_URL}
        width="100%"
        height="100%"
        style={{ border: 0 }}
        allowFullScreen={false}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        title="National Trust Map"
        className="absolute inset-0 w-full h-full"
      />
      <div className="absolute bottom-4 left-4 bg-white/90 backdrop-blur-sm px-3 py-1 rounded text-xs text-gray-600 shadow-sm pointer-events-none">
        Map Source: Google MyMaps
      </div>
    </div>
  );
};

export default MapView;