import { useEffect, useMemo } from 'react';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet';
import { clsx } from 'clsx';
import { formatRemainingDuration } from '@/lib/format';
import type { Donation, Organization } from '@/types/domain';
import { BENGALURU_CENTER, OSM_ATTRIBUTION, OSM_TILE_URL } from './mapConstants';

export interface MappedDonationPin {
  donation: Donation;
  donor: Organization;
  lat: number;
  lng: number;
  hoursRemaining: number;
  urgencyColor: string;
  urgencyLabel: string;
}

export interface DonationMapViewProps {
  donations: Donation[];
  organizations: Organization[];
  activeNgo: Organization;
  nowMs: number;
  selectedDonationId: string | null;
  onSelectDonation: (donationId: string) => void;
}

function getUrgencyMeta(hoursRemaining: number): { color: string; label: string } {
  if (hoursRemaining < 2) {
    return { color: '#9B302B', label: 'Urgent (< 2h)' };
  }
  if (hoursRemaining <= 4) {
    return { color: '#79500D', label: 'Soon (2–4h)' };
  }
  return { color: '#702D3D', label: 'Standard (> 4h)' };
}

function MapBoundsController({
  pins,
  ngoLat,
  ngoLng,
  selectedPin,
}: {
  pins: MappedDonationPin[];
  ngoLat: number;
  ngoLng: number;
  selectedPin: MappedDonationPin | null;
}) {
  const map = useMap();

  useEffect(() => {
    if (selectedPin) {
      map.setView([selectedPin.lat, selectedPin.lng], Math.max(map.getZoom(), 12), {
        animate: false,
      });
      return;
    }

    const points: [number, number][] = [[ngoLat, ngoLng], ...pins.map((p) => [p.lat, p.lng] as [number, number])];
    if (points.length >= 2) {
      const bounds = L.latLngBounds(points);
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 13, animate: false });
    } else {
      map.setView([ngoLat, ngoLng], 12, { animate: false });
    }
  }, [map, ngoLat, ngoLng, pins.length, selectedPin]);

  return null;
}

export default function DonationMapInner({
  donations,
  organizations,
  activeNgo,
  nowMs,
  selectedDonationId,
  onSelectDonation,
}: DonationMapViewProps) {
  const ngoLat = typeof activeNgo.lat === 'number' ? activeNgo.lat : BENGALURU_CENTER.lat;
  const ngoLng = typeof activeNgo.lng === 'number' ? activeNgo.lng : BENGALURU_CENTER.lng;

  const pins = useMemo<MappedDonationPin[]>(() => {
    const mapped: MappedDonationPin[] = [];
    for (const donation of donations) {
      const donor = organizations.find((o) => o.id === donation.donorId);
      if (!donor || typeof donor.lat !== 'number' || typeof donor.lng !== 'number') {
        continue;
      }
      const hoursRemaining =
        (new Date(donation.expiresAt).getTime() - nowMs) / 3_600_000;
      const urgency = getUrgencyMeta(hoursRemaining);
      mapped.push({
        donation,
        donor,
        lat: donor.lat,
        lng: donor.lng,
        hoursRemaining,
        urgencyColor: urgency.color,
        urgencyLabel: urgency.label,
      });
    }
    return mapped;
  }, [donations, organizations, nowMs]);

  const selectedPin = useMemo(
    () => pins.find((p) => p.donation.id === selectedDonationId) ?? null,
    [pins, selectedDonationId],
  );

  return (
    <div className="space-y-2.5">
      <div className="zw-leaflet-map h-[340px] sm:h-[400px] w-full overflow-hidden rounded-[var(--zw-radius-control)] border border-[var(--zw-border)]">
        <MapContainer
          center={[ngoLat, ngoLng]}
          zoom={12}
          scrollWheelZoom
          className="h-full w-full z-0"
        >
          <TileLayer url={OSM_TILE_URL} attribution={OSM_ATTRIBUTION} />
          <MapBoundsController
            pins={pins}
            ngoLat={ngoLat}
            ngoLng={ngoLng}
            selectedPin={selectedPin}
          />

          {/* Current NGO home marker */}
          <CircleMarker
            center={[ngoLat, ngoLng]}
            radius={9}
            pathOptions={{
              color: '#FAF7F2',
              weight: 2.5,
              fillColor: '#205638',
              fillOpacity: 0.95,
            }}
          >
            <Popup>
              <div className="text-[12.5px] leading-snug">
                <div className="font-semibold text-[#205638]">Your location</div>
                <div>{activeNgo.name}</div>
                <div className="text-[11px] text-[#66595A]">{activeNgo.addressLabel}</div>
              </div>
            </Popup>
          </CircleMarker>

          {/* Donor surplus food pins colored by urgency */}
          {pins.map((pin) => {
            const isSelected = pin.donation.id === selectedDonationId;
            const timeInfo = formatRemainingDuration(pin.donation.expiresAt, nowMs);
            return (
              <CircleMarker
                key={pin.donation.id}
                center={[pin.lat, pin.lng]}
                radius={isSelected ? 11 : 8}
                pathOptions={{
                  color: isSelected ? '#2C2425' : '#FAF7F2',
                  weight: isSelected ? 3 : 2,
                  fillColor: pin.urgencyColor,
                  fillOpacity: 0.92,
                }}
                eventHandlers={{
                  click: () => onSelectDonation(pin.donation.id),
                }}
              >
                <Popup>
                  <div className="space-y-1 text-[12.5px] leading-snug min-w-[170px]">
                    <div className="font-semibold text-[#2C2425]">{pin.donation.title}</div>
                    <div className="text-[#66595A]">{pin.donor.name}</div>
                    <div className="font-medium tabular-nums text-[#2C2425]">
                      {pin.donation.remainingServings} servings · {timeInfo.label}
                    </div>
                  </div>
                </Popup>
              </CircleMarker>
            );
          })}
        </MapContainer>
      </div>

      {/* Keyboard-reachable pin selector strip (prevents map-only mouse dependency) */}
      <div
        className="flex items-center gap-1.5 overflow-x-auto pb-1"
        role="region"
        aria-label="Select donation pin by keyboard"
      >
        {pins.length === 0 ? (
          <span className="text-[12px] text-[var(--zw-ink-muted)]">
            No mapped donations match the current filters.
          </span>
        ) : (
          pins.map((pin) => {
            const isSelected = pin.donation.id === selectedDonationId;
            const timeInfo = formatRemainingDuration(pin.donation.expiresAt, nowMs);
            return (
              <button
                key={pin.donation.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectDonation(pin.donation.id)}
                className={clsx(
                  'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--zw-oxblood)]',
                  isSelected
                    ? 'border-[var(--zw-oxblood)] bg-[var(--zw-rose-wash)]/75 text-[var(--zw-oxblood)] font-semibold'
                    : 'border-[var(--zw-border)] bg-[var(--zw-surface)] text-[var(--zw-ink)] hover:border-[var(--zw-border-strong)]',
                )}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: pin.urgencyColor }}
                  aria-hidden="true"
                />
                <span className="max-w-[140px] truncate">{pin.donation.title}</span>
                <span className="font-mono text-[11px] tabular-nums text-[var(--zw-ink-muted)]">
                  {timeInfo.label}
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
