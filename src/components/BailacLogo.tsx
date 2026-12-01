import { useState } from 'react';

interface BailacLogoProps {
  className?: string;
}

export function BailacLogo({ className = 'h-8' }: BailacLogoProps) {
  const [imgError, setImgError] = useState(false);

  if (imgError) {
    return (
      <span
        className={`inline-flex items-center font-bold tracking-tight text-zinc-900 text-xl select-none whitespace-nowrap shrink-0 ${className}`}
      >
        BAILAC
      </span>
    );
  }

  return (
    <img
      src="https://bailac.com.ar/wp-content/uploads/2019/09/Logo1-2.png"
      alt="BAILAC"
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      className={`w-auto object-contain select-none shrink-0 ${className}`}
    />
  );
}
