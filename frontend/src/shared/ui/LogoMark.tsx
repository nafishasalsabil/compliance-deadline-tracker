import * as React from "react";

import { cn } from "@/lib/utils";

type LogoMarkProps = React.SVGProps<SVGSVGElement> & {
  size?: number;
};

export function LogoMark({ size = 28, className, ...props }: LogoMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      role="img"
      aria-label="Compliance Deadline Tracker"
      className={cn("shrink-0", className)}
      {...props}
    >
      <defs>
        <linearGradient id="cdt_g" x1="10" y1="10" x2="54" y2="54" gradientUnits="userSpaceOnUse">
          <stop stopColor="#60A5FA" />
          <stop offset="1" stopColor="#A78BFA" />
        </linearGradient>
      </defs>
      <path
        d="M20 10h24a6 6 0 0 1 6 6v34a6 6 0 0 1-6 6H20a6 6 0 0 1-6-6V16a6 6 0 0 1 6-6Z"
        fill="url(#cdt_g)"
        opacity="0.22"
      />
      <path
        d="M22 14h20a6 6 0 0 1 6 6v30a6 6 0 0 1-6 6H22a6 6 0 0 1-6-6V20a6 6 0 0 1 6-6Z"
        stroke="url(#cdt_g)"
        strokeWidth="3.5"
      />
      <path
        d="M24 26h18"
        stroke="currentColor"
        strokeOpacity="0.85"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <path
        d="M24 34h14"
        stroke="currentColor"
        strokeOpacity="0.8"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <path
        d="M24 42h10"
        stroke="currentColor"
        strokeOpacity="0.75"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <path
        d="M42.5 43.5 47 48l9-10"
        stroke="currentColor"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

