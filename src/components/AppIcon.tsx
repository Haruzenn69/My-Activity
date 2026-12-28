import { useState, type CSSProperties } from 'react';
import { appIconUrl } from '../lib/api';
import { appColor, appInitial, appShapeIndex } from '../lib/format';

interface AppIconProps {
  appKey: string;
  appName: string;
  size?: 'md' | 'lg';
}

export function AppIcon({ appKey, appName, size = 'md' }: AppIconProps) {
  const [failed, setFailed] = useState(false);
  const shape = appShapeIndex(appKey);
  const style = {
    backgroundColor: appColor(appKey),
    color: 'var(--app-on-color)',
  } satisfies CSSProperties;

  return (
    <span
      className={`app-icon app-icon--${size} app-icon--shape-${shape}`}
      style={style}
      aria-hidden="true"
    >
      {failed ? (
        <span className="app-icon__fallback">{appInitial(appName)}</span>
      ) : (
        <img
          className="app-icon__image"
          src={appIconUrl(appKey)}
          alt=""
          loading="lazy"
          draggable={false}
          onError={() => setFailed(true)}
        />
      )}
    </span>
  );
}
