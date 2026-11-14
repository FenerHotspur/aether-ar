import React, { useState } from 'react';
import {
  AdvancedMarker,
  Map as GoogleMap,
  MapMouseEvent,
} from '@vis.gl/react-google-maps';
import { LocateFixed, MapPin, Minimize2, Navigation } from 'lucide-react';
import {
  ARGeoWaypoint,
  GeoPoint,
  PRESET_STREET_SPOTS,
} from '../ar-engine/types';

interface ARWalkingRadarMapProps {
  location: GeoPoint;
  headingDeg: number;
  waypoints: ARGeoWaypoint[];
  walkedMeters: number;
  gpsActive: boolean;
  streetLabel: string | null;
  onSelectLocation: (loc: GeoPoint, heading?: number, label?: string) => void;
  onToggleGps: () => void;
}

export const ARWalkingRadarMap: React.FC<ARWalkingRadarMapProps> = ({
  location,
  headingDeg,
  waypoints,
  walkedMeters,
  gpsActive,
  streetLabel,
  onSelectLocation,
  onToggleGps,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [collapsed, setCollapsed] = useState(true);

  const handleMapClick = (e: MapMouseEvent) => {
    const latLng = e.detail.latLng;
    if (!latLng) return;
    onSelectLocation({ lat: latLng.lat, lng: latLng.lng });
  };

  if (collapsed) {
    return (
      <div className="fixed top-4 left-4 z-30 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-zinc-50 border border-zinc-200 text-xs font-semibold text-zinc-900 shadow-md transition-colors whitespace-nowrap"
        >
          <MapPin className="w-3.5 h-3.5 text-zinc-900" />
          Harita
        </button>
        <button
          type="button"
          onClick={onToggleGps}
          title={gpsActive ? 'GPS Takibini Durdur' : 'Canlı GPS Başlat'}
          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold shadow-md transition-colors whitespace-nowrap ${
            gpsActive
              ? 'bg-emerald-600 border-emerald-600 text-white'
              : 'bg-white hover:bg-zinc-50 border-zinc-200 text-zinc-900'
          }`}
        >
          <LocateFixed className="w-3.5 h-3.5" />
          GPS
        </button>
      </div>
    );
  }

  return (
    <div
      className={`fixed top-4 left-4 z-30 rounded-2xl bg-white border border-zinc-200 shadow-xl overflow-hidden transition-all duration-200 ${
        expanded ? 'w-[340px] sm:w-[400px]' : 'w-[244px] sm:w-[272px]'
      }`}
    >
      {/* Compact White Header */}
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-zinc-200 gap-2">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-zinc-900 truncate">
            {streetLabel || 'Sokak Haritası'}
          </div>
          <div className="text-[11px] text-zinc-500 font-mono-tabular">
            {Math.round(walkedMeters)} m · {headingDeg}°
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleGps}
            title={gpsActive ? 'GPS Takibini Durdur' : 'Canlı GPS Başlat'}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap ${
              gpsActive
                ? 'bg-emerald-600 text-white border border-emerald-600'
                : 'bg-zinc-100 text-zinc-800 border border-zinc-200 hover:bg-zinc-200'
            }`}
          >
            <LocateFixed className="w-3 h-3" />
            GPS
          </button>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? 'Haritayı Küçült' : 'Haritayı Büyüt'}
            className="px-2 py-1 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-800 border border-zinc-200 text-[11px] font-medium"
          >
            {expanded ? 'Küçült' : 'Büyüt'}
          </button>
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            aria-label="Haritayı Gizle"
            className="p-1.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-600 border border-zinc-200"
          >
            <Minimize2 className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Real Google Map with AdvancedMarker */}
      <div className={expanded ? 'w-full h-[220px]' : 'w-full h-[148px]'}>
        <GoogleMap
          mapId="DEMO_MAP_ID"
          center={location}
          defaultZoom={17}
          gestureHandling="greedy"
          disableDefaultUI
          colorScheme="LIGHT"
          onClick={handleMapClick}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          style={{ width: '100%', height: '100%' }}
        >
          {/* Player Heading Marker */}
          <AdvancedMarker position={location} title="Konumunuz">
            <div
              className="w-7 h-7 rounded-full bg-zinc-900 border-2 border-white shadow-md flex items-center justify-center"
              style={{ transform: `rotate(${headingDeg}deg)` }}
            >
              <Navigation className="w-3.5 h-3.5 text-white fill-white" />
            </div>
          </AdvancedMarker>

          {/* Nearby AR Rift & Relic Waypoints */}
          {waypoints.map((wp) => (
            <AdvancedMarker
              key={wp.id}
              position={wp.position}
              title={wp.label}
              onClick={() => onSelectLocation(wp.position, undefined, wp.label)}
            >
              <div
                className={`w-3.5 h-3.5 rounded-full border-2 border-white shadow ${
                  wp.kind === 'rift' ? 'bg-red-500' : 'bg-sky-500'
                }`}
              />
            </AdvancedMarker>
          ))}
        </GoogleMap>
      </div>

      {/* Preset Street Jump Strip */}
      <div className="px-2.5 py-2 border-t border-zinc-200 bg-zinc-50 flex items-center gap-1.5 overflow-x-auto">
        {PRESET_STREET_SPOTS.map((spot) => (
          <button
            key={spot.id}
            type="button"
            onClick={() =>
              onSelectLocation(spot.location, spot.heading, spot.name)
            }
            className="px-2.5 py-1 rounded-lg bg-white hover:bg-zinc-100 border border-zinc-200 text-[11px] font-medium text-zinc-800 whitespace-nowrap shrink-0 transition-colors"
          >
            {spot.name}
          </button>
        ))}
      </div>
    </div>
  );
};
