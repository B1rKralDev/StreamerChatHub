import { useState } from 'react';
import type { MessageSegment } from '../shared/types';

interface MessageContentProps {
  segments: MessageSegment[];
  emoteSizeClass?: string;
}

function EmoteImage({ id, name, url, sizeClass }: { id: string; name: string; url: string; sizeClass: string }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return <span className="font-mono text-xs opacity-75">:{name}:</span>;
  }

  return (
    <img
      key={id}
      src={url}
      alt={name}
      title={name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`inline-block align-middle object-contain mx-0.5 ${sizeClass}`}
    />
  );
}

export function MessageContent({ segments, emoteSizeClass = 'h-5 w-5' }: MessageContentProps) {
  return (
    <span className="break-words leading-relaxed">
      {segments.map((seg, idx) =>
        seg.type === 'text' ? (
          <span key={`t-${idx}`}>{seg.value}</span>
        ) : (
          <EmoteImage
            key={`e-${seg.id}-${idx}`}
            id={seg.id}
            name={seg.name}
            url={seg.url}
            sizeClass={emoteSizeClass}
          />
        )
      )}
    </span>
  );
}
