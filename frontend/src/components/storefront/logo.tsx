import Link from "next/link";
import { useId } from "react";

export function Logo({
  light = false,
  onClick,
}: {
  light?: boolean;
  onClick?: () => void;
}) {
  const clipId = `tl-logo-clip-${useId().replace(/:/g, "")}`;

  return (
    <Link
      href="/"
      aria-label="Timeless Luxe Designs home"
      onClick={onClick}
      data-light={light ? "true" : "false"}
      className="tl-logo"
    >
      <svg
        className="tl-logo-mark"
        viewBox="30 20 960 740"
        role="img"
        aria-label="Timeless Luxe architectural monogram"
      >
        <defs>
          <clipPath id={clipId}>
            <rect x="345" y="150" width="327" height="250" />
          </clipPath>
        </defs>
        <g
          fill="none"
          stroke="#CD9A31"
          strokeWidth="46"
          strokeMiterlimit="10"
        >
          <path d="M463 207V75Q330 118 219 270V722H372V385" />
          <path d="M557 207V75Q690 118 801 270V722H648V385" />
          <path d="M463 290V745M557 290V745" />
          <path
            clipPath={`url(#${clipId})`}
            strokeWidth="56"
            d="M330 330Q510 190 690 340"
          />
          <path
            stroke="none"
            fill="#CD9A31"
            d="M40 745L196 703V745ZM980 745L824 703V745Z"
          />
        </g>
      </svg>
      <span className="tl-logo-type">
        <span className="tl-logo-word">TIMELESS</span>
        <span className="tl-logo-sub">LUXE DESIGNS</span>
      </span>
    </Link>
  );
}
