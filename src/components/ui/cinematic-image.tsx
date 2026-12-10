'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';

const BLUR_DATA_URL =
  'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMzIwIiBoZWlnaHQ9IjQ4MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iMTAwJSIgaGVpZ2h0PSIxMDAlIiBmaWxsPSIjMTcxYTI5Ii8+PC9zdmc+';

const FALLBACK_POSTER =
  'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=500';

export function CinematicImage({
  src,
  alt,
  className,
  fill = false,
  width = 400,
  height = 600,
  priority = false,
}: {
  src: string;
  alt: string;
  className?: string;
  fill?: boolean;
  width?: number;
  height?: number;
  priority?: boolean;
}) {
  const [imgSrc, setImgSrc] = useState(src || FALLBACK_POSTER);

  useEffect(() => {
    setImgSrc(src || FALLBACK_POSTER);
  }, [src]);

  if (fill) {
    return (
      <Image
        src={imgSrc}
        alt={alt}
        fill
        sizes="(max-width: 768px) 100vw, 33vw"
        placeholder="blur"
        blurDataURL={BLUR_DATA_URL}
        priority={priority}
        className={className}
        onError={() => setImgSrc(FALLBACK_POSTER)}
      />
    );
  }

  return (
    <Image
      src={imgSrc}
      alt={alt}
      width={width}
      height={height}
      placeholder="blur"
      blurDataURL={BLUR_DATA_URL}
      priority={priority}
      className={className}
      onError={() => setImgSrc(FALLBACK_POSTER)}
    />
  );
}
