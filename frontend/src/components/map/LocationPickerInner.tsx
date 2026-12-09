import { useEffect, useMemo, useState } from 'react';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { LocateFixed, MapPin } from 'lucide-react';
import { Button } from '@/components/ui/Button';

function createOxbloodPinIcon() {
  return L.divIcon({
    className: 'zw-leaflet-pin',
    html: `<span style="display:flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:9999px;background:var(--zw-oxblood);border:3px solid var(--zw-surface);box-shadow:var(--zw-shadow-subtle);"></span>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  });
}

function MapViewportSync({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lng], map.getZoom(), { animate: false });
  }, [map, lat, lng]);
  return null;
}

function MapClickHandler({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onPick(Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5)));
    },
  });
  return null;
}

export interface LocationPickerProps {
  lat: number;
  lng: number;
  onChange: (coords: { lat: number; lng: number }) => void;
  label?: string;
}

export function LocationPickerInner({
  lat,
  lng,
  onChange,
  label = 'Pin your entrance or pickup location on the map',
}: LocationPickerProps) {
  const [locating, setLocating] = useState(false);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);
  const pinIcon = useMemo(() => createOxbloodPinIcon(), []);

  const handleUseMyLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoMessage('Location detection is unavailable in this browser. Click the map or drag the pin.');
      return;
    }
    setLocating(true);
    setGeoMessage(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        onChange({
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        });
      },
      () => {
        setLocating(false);
        setGeoMessage('Could not access device location. Click anywhere on the map or drag the pin.');
      },
      { enableHighAccuracy: false, timeout: 8000 },
    );
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--zw-ink)]">
          <MapPin className="h-3.5 w-3.5 text-[var(--zw-oxblood)]" aria-hidden="true" />
          {label}
        </span>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={handleUseMyLocation}
          loading={locating}
        >
          <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
          Use my location
        </Button>
      </div>

      <div className="zw-leaflet-map relative h-[220px] w-full overflow-hidden rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-canvas)]">
        <MapContainer
          center={[lat, lng]}
          zoom={13}
          scrollWheelZoom={false}
          className="h-full w-full z-0"
        >
          <TileLayer
            attribution="&copy; OpenStreetMap contributors"
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <MapViewportSync lat={lat} lng={lng} />
          <MapClickHandler onPick={(nextLat, nextLng) => onChange({ lat: nextLat, lng: nextLng })} />
          <Marker
            position={[lat, lng]}
            icon={pinIcon}
            draggable
            eventHandlers={{
              dragend: (e) => {
                const pos = e.target.getLatLng();
                onChange({
                  lat: Number(pos.lat.toFixed(5)),
                  lng: Number(pos.lng.toFixed(5)),
                });
              },
            }}
          />
        </MapContainer>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--zw-ink-muted)]">
        <span>Click the map or drag the pin to adjust.</span>
        <div className="flex items-center gap-2 font-mono text-[11.5px] tabular-nums">
          <label htmlFor="picker-lat" className="sr-only">
            Latitude
          </label>
          <input
            id="picker-lat"
            type="number"
            step="0.0001"
            min={-90}
            max={90}
            value={lat}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isFinite(v) && v >= -90 && v <= 90) onChange({ lat: v, lng });
            }}
            className="w-24 rounded border border-[var(--zw-border)] bg-[var(--zw-surface)] px-1.5 py-0.5 text-[11.5px]"
          />
          <label htmlFor="picker-lng" className="sr-only">
            Longitude
          </label>
          <input
            id="picker-lng"
            type="number"
            step="0.0001"
            min={-180}
            max={180}
            value={lng}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isFinite(v) && v >= -180 && v <= 180) onChange({ lat, lng: v });
            }}
            className="w-24 rounded border border-[var(--zw-border)] bg-[var(--zw-surface)] px-1.5 py-0.5 text-[11.5px]"
          />
        </div>
      </div>

      {geoMessage && (
        <p role="status" className="text-[12px] text-[var(--zw-review-fg)]">
          {geoMessage}
        </p>
      )}
    </div>
  );
}

export default LocationPickerInner;
