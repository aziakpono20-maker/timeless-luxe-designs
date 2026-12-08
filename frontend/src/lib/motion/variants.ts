export const luxeEase=[0.22,1,0.36,1] as const;
export const fadeUp={hidden:{opacity:0,y:18},visible:{opacity:1,y:0,transition:{duration:.55,ease:luxeEase}}};
export const stagger={hidden:{opacity:1},visible:{opacity:1,transition:{staggerChildren:.09}}};
