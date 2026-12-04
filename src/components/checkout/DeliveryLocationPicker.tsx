import { useCallback, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  Map as GoogleMap,
  MapMouseEvent,
  Pin,
} from '@vis.gl/react-google-maps';
import { Crosshair, Loader2, MapPin, Navigation } from 'lucide-react';
import {
  reverseGeocodeCoordinates,
  type ReverseGeocodedAddress,
} from '../../services/apiClient';

interface DeliveryLocationPickerProps {
  selectedEmirate: string;
  pinnedCoords?: { lat: number; lng: number } | null;
  onLocationResolved: (address: ReverseGeocodedAddress) => void;
  pushToast: (msg: string, type?: 'success' | 'error') => void;
}

interface LatLng {
  lat: number;
  lng: number;
}

const EMIRATE_CENTERS: Record<string, LatLng> = {
  Dubai: { lat: 25.2048, lng: 55.2708 },
  'Abu Dhabi': { lat: 24.4539, lng: 54.3773 },
  Sharjah: { lat: 25.3463, lng: 55.4209 },
  Ajman: { lat: 25.4052, lng: 55.5136 },
  'Umm Al Quwain': { lat: 25.5647, lng: 55.5552 },
  'Ras Al Khaimah': { lat: 25.7895, lng: 55.9432 },
  Fujairah: { lat: 25.1288, lng: 56.3265 },
};

const QUICK_EMIRATES = ['Dubai', 'Abu Dhabi', 'Sharjah', 'Ajman', 'Ras Al Khaimah', 'Fujairah'];

export function DeliveryLocationPicker({
  selectedEmirate,
  pinnedCoords,
  onLocationResolved,
  pushToast,
}: DeliveryLocationPickerProps) {
  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
  const initialCenter = EMIRATE_CENTERS[selectedEmirate] || EMIRATE_CENTERS.Dubai;

  const [mapOpen, setMapOpen] = useState(false);
  const [locatingCurrent, setLocatingCurrent] = useState(false);
  const [resolvingPin, setResolvingPin] = useState(false);
  const [mapCenter, setMapCenter] = useState<LatLng>(pinnedCoords || initialCenter);
  const [markerPosition, setMarkerPosition] = useState<LatLng>(pinnedCoords || initialCenter);
  const [mapZoom, setMapZoom] = useState(pinnedCoords ? 15 : 12);
  const [resolvedSummary, setResolvedSummary] = useState<string>('');

  const applyCoordinates = useCallback(
    async (coords: LatLng, sourceLabel: string) => {
      const result = await reverseGeocodeCoordinates(coords.lat, coords.lng);
      setResolvedSummary(
        result.formatted_address || `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`,
      );
      onLocationResolved(result);
      if (result.resolved_by === 'coordinates_fallback' && !result.street) {
        pushToast(
          `${sourceLabel} pinned (${result.emirate}). Please enter your street or villa number.`,
        );
      } else {
        pushToast(`${sourceLabel} applied to your delivery address.`);
      }
    },
    [onLocationResolved, pushToast],
  );

  const handleUseCurrentLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      pushToast('Location access is not supported in this browser.', 'error');
      return;
    }
    setLocatingCurrent(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const coords = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        };
        setMarkerPosition(coords);
        setMapCenter(coords);
        setMapZoom(16);
        try {
          await applyCoordinates(coords, 'Current location');
        } catch (err) {
          pushToast(
            err instanceof Error ? err.message : 'Could not fetch address for current location.',
            'error',
          );
        } finally {
          setLocatingCurrent(false);
        }
      },
      (geoErr) => {
        setLocatingCurrent(false);
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          pushToast(
            'Location permission denied. Allow location access or select your pin on the map.',
            'error',
          );
        } else if (geoErr.code === geoErr.TIMEOUT) {
          pushToast(
            'GPS location request timed out. Try again or pick your address on the map.',
            'error',
          );
        } else {
          pushToast(
            'Unable to detect current location. You can select your location on the map instead.',
            'error',
          );
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 60000,
      },
    );
  };

  const handleMapClick = (ev: MapMouseEvent) => {
    const latLng = ev.detail?.latLng;
    if (!latLng) return;
    setMarkerPosition({
      lat: Number(latLng.lat.toFixed(6)),
      lng: Number(latLng.lng.toFixed(6)),
    });
  };

  const handleConfirmPin = async () => {
    setResolvingPin(true);
    try {
      await applyCoordinates(markerPosition, 'Map pin location');
      setMapOpen(false);
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Could not apply pinned map location.',
        'error',
      );
    } finally {
      setResolvingPin(false);
    }
  };

  return (
    <div className="rounded-xl border border-[#E5E9E3] bg-[#F6F3E9]/45 p-4 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-[#303A34]">Quick UAE Location Fill</p>
          <p className="text-[11px] text-[#8A928C]">
            Detect your current GPS location or drop a pin on Google Maps to auto-fill address details.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={locatingCurrent}
            onClick={handleUseCurrentLocation}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#285943] text-white text-xs font-semibold hover:bg-[#1E4433] disabled:opacity-60"
          >
            {locatingCurrent ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Navigation className="w-3.5 h-3.5" />
            )}
            {locatingCurrent ? 'Detecting GPS...' : 'Use Current Location'}
          </button>
          <button
            type="button"
            onClick={() => setMapOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#285943]/40 bg-white text-[#285943] text-xs font-semibold hover:bg-[#EEF4ED]"
          >
            <MapPin className="w-3.5 h-3.5" />
            {mapOpen ? 'Hide Map' : 'Select on Map'}
          </button>
        </div>
      </div>

      {resolvedSummary && (
        <div className="flex items-center gap-2 text-xs text-[#285943] bg-[#EEF4ED] border border-[#A8C99A] rounded-lg px-3 py-2">
          <Crosshair className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Pinned location: {resolvedSummary}</span>
        </div>
      )}

      {mapOpen && (
        <div className="space-y-3 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-[#8A928C] mr-1">Jump to Emirate:</span>
            {QUICK_EMIRATES.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => {
                  const hub = EMIRATE_CENTERS[em];
                  if (hub) {
                    setMapCenter(hub);
                    setMarkerPosition(hub);
                    setMapZoom(12);
                  }
                }}
                className="px-2.5 py-1 rounded-md border border-[#E5E9E3] bg-white text-[11px] font-medium text-[#303A34] hover:border-[#285943]"
              >
                {em}
              </button>
            ))}
          </div>

          {apiKey ? (
            <div className="rounded-xl overflow-hidden border border-[#E5E9E3] bg-white">
              <div className="h-72 sm:h-80 w-full relative">
                <APIProvider apiKey={apiKey} language="en" region="AE">
                  <GoogleMap
                    center={mapCenter}
                    zoom={mapZoom}
                    mapId="DEMO_MAP_ID"
                    gestureHandling="greedy"
                    streetViewControl={false}
                    mapTypeControl={false}
                    internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                    onCameraChanged={(ev) => {
                      if (ev.detail?.center) setMapCenter(ev.detail.center);
                      if (typeof ev.detail?.zoom === 'number') setMapZoom(ev.detail.zoom);
                    }}
                    onClick={handleMapClick}
                    style={{ width: '100%', height: '100%' }}
                  >
                    <AdvancedMarker
                      position={markerPosition}
                      draggable
                      title="Drag or click map to set delivery location"
                      onDragEnd={(ev) => {
                        const lat = ev.latLng?.lat();
                        const lng = ev.latLng?.lng();
                        if (typeof lat === 'number' && typeof lng === 'number') {
                          setMarkerPosition({
                            lat: Number(lat.toFixed(6)),
                            lng: Number(lng.toFixed(6)),
                          });
                        }
                      }}
                    >
                      <Pin background="#285943" borderColor="#1E4433" glyphColor="#FFFFFF" />
                    </AdvancedMarker>
                  </GoogleMap>
                </APIProvider>
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2.5 bg-[#F6F3E9]/60 border-t border-[#E5E9E3]">
                <p className="text-[11px] text-[#303A34] font-mono tabular-nums">
                  Pin: {markerPosition.lat.toFixed(5)}, {markerPosition.lng.toFixed(5)} · Tap map or drag pin
                </p>
                <button
                  type="button"
                  disabled={resolvingPin}
                  onClick={() => void handleConfirmPin()}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#285943] text-white text-xs font-semibold hover:bg-[#1E4433] disabled:opacity-60"
                >
                  {resolvingPin && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {resolvingPin ? 'Applying Address...' : 'Use Pinned Location'}
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              Google Maps display key is not configured in this environment. You can still use{' '}
              <strong>Use Current Location</strong> or type your address manually below.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
