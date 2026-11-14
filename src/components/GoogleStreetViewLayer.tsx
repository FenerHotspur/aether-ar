/// <reference types="google.maps" />
import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { GeoPoint, StreetViewNavLink } from '../ar-engine/types';

export interface GoogleStreetViewHandle {
  setPov: (headingDeg: number, pitchDeg: number) => void;
  stepToPano: (panoId: string, headingDeg?: number) => void;
}

interface GoogleStreetViewLayerProps {
  visible: boolean;
  location: GeoPoint;
  initialHeadingDeg: number;
  onPanoramaReady: (info: {
    panoId: string;
    latLng: GeoPoint;
    description: string | null;
    links: StreetViewNavLink[];
  }) => void;
  onStreetViewError: (message: string | null) => void;
  onLinksUpdate: (links: StreetViewNavLink[]) => void;
}

export const GoogleStreetViewLayer = forwardRef<
  GoogleStreetViewHandle,
  GoogleStreetViewLayerProps
>(
  (
    {
      visible,
      location,
      initialHeadingDeg,
      onPanoramaReady,
      onStreetViewError,
      onLinksUpdate,
    },
    ref,
  ) => {
    const streetViewLib = useMapsLibrary('streetView');
    const containerRef = useRef<HTMLDivElement | null>(null);
    const panoRef = useRef<google.maps.StreetViewPanorama | null>(null);
    const svServiceRef = useRef<google.maps.StreetViewService | null>(null);
    const lastQueriedLocRef = useRef<GeoPoint | null>(null);
    const lastPovRef = useRef({ heading: initialHeadingDeg, pitch: 0 });

    const callbacksRef = useRef({
      onPanoramaReady,
      onStreetViewError,
      onLinksUpdate,
    });
    callbacksRef.current = {
      onPanoramaReady,
      onStreetViewError,
      onLinksUpdate,
    };

    useImperativeHandle(ref, () => ({
      setPov(headingDeg: number, pitchDeg: number) {
        const pano = panoRef.current;
        if (!pano) return;
        const dh = Math.abs(headingDeg - lastPovRef.current.heading);
        const dp = Math.abs(pitchDeg - lastPovRef.current.pitch);
        if (dh < 0.15 && dp < 0.15) return;
        lastPovRef.current = { heading: headingDeg, pitch: pitchDeg };
        pano.setPov({ heading: headingDeg, pitch: pitchDeg });
      },
      stepToPano(panoId: string, headingDeg?: number) {
        const pano = panoRef.current;
        if (!pano) return;
        pano.setPano(panoId);
        if (headingDeg !== undefined) {
          lastPovRef.current = { heading: headingDeg, pitch: 0 };
          pano.setPov({ heading: headingDeg, pitch: 0 });
        }
      },
    }));

    // Initialize StreetViewPanorama once streetView library is ready and visible
    useEffect(() => {
      if (!visible || !streetViewLib || !containerRef.current) return;
      if (panoRef.current) return;

      const { StreetViewPanorama, StreetViewService } = streetViewLib;
      svServiceRef.current = new StreetViewService();

      const pano = new StreetViewPanorama(containerRef.current, {
        position: location,
        pov: { heading: initialHeadingDeg, pitch: 0 },
        visible: true,
        addressControl: false,
        linksControl: false,
        panControl: false,
        zoomControl: false,
        fullscreenControl: false,
        enableCloseButton: false,
        motionTracking: false,
        motionTrackingControl: false,
        clickToGo: false,
        scrollwheel: false,
        showRoadLabels: false,
      });

      panoRef.current = pano;

      const linksListener = pano.addListener('links_changed', () => {
        const rawLinks = pano.getLinks() ?? [];
        const cleanLinks: StreetViewNavLink[] = rawLinks
          .filter(
            (l): l is google.maps.StreetViewLink =>
              Boolean(l && l.pano && l.heading !== null && l.heading !== undefined),
          )
          .map((l) => ({
            pano: l.pano as string,
            heading: Math.round(l.heading ?? 0),
            description: l.description || 'Sokak Bağlantısı',
          }));
        callbacksRef.current.onLinksUpdate(cleanLinks);
      });

      const posListener = pano.addListener('position_changed', () => {
        const pos = pano.getPosition();
        if (!pos) return;
        const rawLinks = pano.getLinks() ?? [];
        const cleanLinks: StreetViewNavLink[] = rawLinks
          .filter((l): l is google.maps.StreetViewLink => Boolean(l && l.pano))
          .map((l) => ({
            pano: l.pano as string,
            heading: Math.round(l.heading ?? 0),
            description: l.description || 'Sokak Bağlantısı',
          }));
        callbacksRef.current.onPanoramaReady({
          panoId: pano.getPano(),
          latLng: { lat: pos.lat(), lng: pos.lng() },
          description: null,
          links: cleanLinks,
        });
      });

      return () => {
        linksListener.remove();
        posListener.remove();
      };
    }, [visible, streetViewLib]);

    // Clean up panorama on unmount
    useEffect(() => {
      return () => {
        if (panoRef.current) {
          google.maps.event.clearInstanceListeners(panoRef.current);
          panoRef.current = null;
        }
      };
    }, []);

    // Lookup nearest Street View panorama whenever target location shifts noticeably
    useEffect(() => {
      if (!visible || !streetViewLib || !panoRef.current || !svServiceRef.current) {
        return;
      }

      const prev = lastQueriedLocRef.current;
      if (prev) {
        const dLat = Math.abs(prev.lat - location.lat);
        const dLng = Math.abs(prev.lng - location.lng);
        // Skip tiny jitter < ~4 meters
        if (dLat < 0.000035 && dLng < 0.000035) return;
      }
      lastQueriedLocRef.current = location;

      let cancelled = false;
      svServiceRef.current
        .getPanorama({
          location,
          radius: 150,
          preference: streetViewLib.StreetViewPreference.NEAREST,
          source: streetViewLib.StreetViewSource.OUTDOOR,
        })
        .then(({ data }) => {
          if (cancelled || !panoRef.current || !data.location?.pano) return;
          callbacksRef.current.onStreetViewError(null);
          panoRef.current.setPano(data.location.pano);
          const latLng = data.location.latLng
            ? {
                lat: data.location.latLng.lat(),
                lng: data.location.latLng.lng(),
              }
            : location;
          const cleanLinks: StreetViewNavLink[] = (data.links ?? [])
            .filter((l): l is google.maps.StreetViewLink => Boolean(l && l.pano))
            .map((l) => ({
              pano: l.pano as string,
              heading: Math.round(l.heading ?? 0),
              description: l.description || 'Sokak Bağlantısı',
            }));
          callbacksRef.current.onPanoramaReady({
            panoId: data.location.pano,
            latLng,
            description: data.location.description ?? null,
            links: cleanLinks,
          });
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          const msg = String(err ?? '');
          if (
            msg.includes('OVER_QUERY_LIMIT') ||
            msg.includes('RESOURCE_EXHAUSTED') ||
            msg.includes('429')
          ) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
            callbacksRef.current.onStreetViewError(
              'Google Street View kota sınırına ulaşıldı.',
            );
          } else {
            callbacksRef.current.onStreetViewError(
              'Bu konumun yakınında Street View görüntüsü bulunamadı. Haritadan başka bir cadde seçin.',
            );
          }
        });

      return () => {
        cancelled = true;
      };
    }, [visible, streetViewLib, location.lat, location.lng]);

    if (!visible) return null;

    return (
      <div
        ref={containerRef}
        className="w-full h-full min-w-[200px] min-h-[200px] bg-zinc-950"
        aria-label="Google Street View 360 derece sokak görünümü"
      />
    );
  },
);

GoogleStreetViewLayer.displayName = 'GoogleStreetViewLayer';
