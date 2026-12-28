import { useEffect, useState } from 'react';

export interface DeviceParallax {
  x: number; // -1..1 (left/right tilt)
  y: number; // -1..1 (front/back tilt)
}

/**
 * Lightweight gyroscope/orientation parallax hook.
 * Gracefully returns { x: 0, y: 0 } on desktop or when permission is unavailable.
 */
export function useDeviceParallax(enabled: boolean): DeviceParallax {
  const [parallax, setParallax] = useState<DeviceParallax>({ x: 0, y: 0 });

  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      return;
    }

    let active = true;
    const handleOrientation = (e: DeviceOrientationEvent) => {
      if (!active) return;
      const gamma = typeof e.gamma === 'number' ? e.gamma : 0; // -90..90
      const beta = typeof e.beta === 'number' ? e.beta : 0; // -180..180
      const x = Math.max(-1, Math.min(1, gamma / 35));
      const y = Math.max(-1, Math.min(1, (beta - 35) / 35));
      setParallax({ x, y });
    };

    const DOEvent = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };

    if (typeof DOEvent.requestPermission !== 'function') {
      window.addEventListener('deviceorientation', handleOrientation, { passive: true });
    }

    return () => {
      active = false;
      window.removeEventListener('deviceorientation', handleOrientation);
    };
  }, [enabled]);

  return parallax;
}
