import React from 'react';

export const LogoTextComponent = () => {
  return (
    <div className="flex items-center gap-[10px]">
      <svg
        width="33"
        height="33"
        viewBox="0 0 60 60"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient
            id="logo-text-crystal-light"
            x1="6"
            y1="35"
            x2="26"
            y2="6"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#7DD3FC" />
            <stop offset="1" stopColor="#E0F2FE" />
          </linearGradient>
          <linearGradient
            id="logo-text-crystal-mid"
            x1="26"
            y1="6"
            x2="54"
            y2="17"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#60A5FA" />
            <stop offset="1" stopColor="#3B82F6" />
          </linearGradient>
        </defs>
        <path d="M6 35 26 6l5 23Z" fill="url(#logo-text-crystal-light)" />
        <path d="M26 6l28 11-23 12Z" fill="url(#logo-text-crystal-mid)" />
        <path d="M54 17 45 45 31 29Z" fill="#2563EB" />
        <path d="M6 35l25-6-4 25Z" fill="#3B82F6" />
        <path d="M31 29l14 16-18 9Z" fill="#1E3A8A" />
        <path
          d="M6 35 26 6l28 11"
          stroke="#fff"
          strokeOpacity=".55"
          strokeWidth=".9"
          strokeLinejoin="round"
        />
      </svg>
      <span className="text-[22px] font-[600] leading-none whitespace-nowrap">
        Prismo Forge
      </span>
    </div>
  );
};
