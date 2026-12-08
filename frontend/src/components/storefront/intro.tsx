"use client";

import { useEffect, useId, useState } from "react";
import { useReducedMotionSafe } from "@/lib/motion/use-reduced-motion-safe";

export function Intro() {
  const reduced = useReducedMotionSafe();
  const clipId = `tl-intro-clip-${useId().replace(/:/g, "")}`;
  const [visible, setVisible] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (reduced) return;

    let alreadySeen = false;
    try {
      alreadySeen = window.localStorage.getItem("tl-intro") === "1";
    } catch {
      // The intro can still run when browser storage is unavailable.
    }

    if (alreadySeen) return;

    try {
      window.localStorage.setItem("tl-intro", "1");
    } catch {
      // Ignore storage restrictions; the intro remains usable this visit.
    }

    setVisible(true);
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem("tl-intro", "1");
      } catch {
        // Ignore storage restrictions; the intro still closes normally.
      }
      setLeaving(true);
    }, 2600);
    return () => window.clearTimeout(timer);
  }, [reduced]);

  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(() => setVisible(false), 850);
    return () => window.clearTimeout(timer);
  }, [leaving]);

  if (!visible) return null;

  return (
    <div
      id="tl-intro"
      className={`tl-intro${leaving ? " is-leaving" : ""}`}
      role="dialog"
      aria-label="Timeless Luxe Designs introduction"
      aria-modal="true"
    >
      <svg
        className="tl-intro-mark"
        viewBox="30 20 960 740"
        aria-hidden="true"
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
          strokeLinejoin="miter"
          strokeMiterlimit="10"
        >
          <path
            className="tl-intro-draw"
            pathLength={1}
            d="M463 207V75Q330 118 219 270V722H372V385"
          />
          <path
            className="tl-intro-draw"
            pathLength={1}
            d="M557 207V75Q690 118 801 270V722H648V385"
          />
          <path
            className="tl-intro-draw"
            pathLength={1}
            d="M463 290V745M557 290V745"
          />
          <path
            className="tl-intro-draw"
            pathLength={1}
            clipPath={`url(#${clipId})`}
            strokeWidth="56"
            d="M330 330Q510 190 690 340"
          />
          <path
            className="tl-intro-fill"
            stroke="none"
            fill="#CD9A31"
            d="M40 745L196 703V745ZM980 745L824 703V745Z"
          />
        </g>
      </svg>

      <div className="tl-intro-mask">
        <span>TIMELESS</span>
      </div>
      <div className="tl-intro-sub">LUXE DESIGNS</div>
      <div className="tl-intro-tagline">Designing Space That Inspires</div>

      <button
        type="button"
        className="tl-intro-skip"
        onClick={() => {
          try {
            window.localStorage.setItem("tl-intro", "1");
          } catch {
            // Ignore storage restrictions; the skip button still works.
          }
          setLeaving(true);
        }}
      >
        Skip
      </button>
    </div>
  );
}
