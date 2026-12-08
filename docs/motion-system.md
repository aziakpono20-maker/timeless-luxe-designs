# Motion system

Use Motion for React (`motion/react`). Shared easing is `[0.22, 1, 0.36, 1]`. Intro: 2.7s total, first visit only, skippable, localStorage flag; disabled entirely for reduced-motion users. Hero: subtle 1.04 scale over 12s; headline stagger 90ms. Page transitions: opacity and y only, 350ms; never gate route changes. Scroll reveals: viewport once, 500ms with 80ms stagger. Cards: hover y -4px and image scale 1.025, 220ms. Gallery crossfade 250ms. Buttons press scale .98, 100ms.

Only opacity and transform are animated. `useReducedMotionSafe` removes movement and intro. Content must be visible without animation; avoid hidden initial states that strand content when JS fails.
