import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { useAppPreferences } from '../settings/AppPreferencesProvider';

/** The system "reduce motion" setting or the app's motion level turns decorative animation off. */
export function useFullMotion(): boolean {
  const { motionLevel } = useAppPreferences();
  // Static until the system preference is read, so nothing moves for someone who asked not to.
  const [reduceMotion, setReduceMotion] = useState(true);
  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (mounted) setReduceMotion(reduced);
    });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      mounted = false;
      subscription?.remove();
    };
  }, []);
  return !reduceMotion && (motionLevel == null || motionLevel === 'full');
}
