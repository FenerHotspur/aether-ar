import { ARGeoWaypoint, GeoPoint } from './types';

const EARTH_RADIUS_M = 6371000;

export function haversineMeters(a: GeoPoint, b: GeoPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function bearingDeg(from: GeoPoint, to: GeoPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return ((toDeg(Math.atan2(y, x)) % 360) + 360) % 360;
}

export function offsetGeoPoint(
  origin: GeoPoint,
  distanceMeters: number,
  bearingDegrees: number,
): GeoPoint {
  const brng = (bearingDegrees * Math.PI) / 180;
  const lat1 = (origin.lat * Math.PI) / 180;
  const lng1 = (origin.lng * Math.PI) / 180;
  const angDist = distanceMeters / EARTH_RADIUS_M;

  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(angDist) +
      Math.cos(lat1) * Math.sin(angDist) * Math.cos(brng),
  );
  const lng2 =
    lng1 +
    Math.atan2(
      Math.sin(brng) * Math.sin(angDist) * Math.cos(lat1),
      Math.cos(angDist) - Math.sin(lat1) * Math.sin(lat2),
    );

  return {
    lat: (lat2 * 180) / Math.PI,
    lng: (lng2 * 180) / Math.PI,
  };
}

export function generateNearbyWaypoints(center: GeoPoint): ARGeoWaypoint[] {
  const specs: Array<{
    id: string;
    label: string;
    dist: number;
    bearing: number;
    kind: 'rift' | 'relic';
  }> = [
    { id: 'wp_1', label: 'Kuzey Yarığı', dist: 42, bearing: 18, kind: 'rift' },
    {
      id: 'wp_2',
      label: 'Enerji Kristali',
      dist: 64,
      bearing: 112,
      kind: 'relic',
    },
    {
      id: 'wp_3',
      label: 'Güney Sinyal Noktası',
      dist: 55,
      bearing: 215,
      kind: 'rift',
    },
    {
      id: 'wp_4',
      label: 'Rezonans Çapası',
      dist: 78,
      bearing: 305,
      kind: 'relic',
    },
  ];

  return specs.map((s) => ({
    id: s.id,
    label: s.label,
    position: offsetGeoPoint(center, s.dist, s.bearing),
    kind: s.kind,
    collected: false,
  }));
}
