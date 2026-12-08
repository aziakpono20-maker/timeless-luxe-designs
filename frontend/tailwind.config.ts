import type { Config } from "tailwindcss";
const config: Config = { content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"], theme: { extend: { colors: { luxe: { gold: "#CD9A31", black: "#090909", ivory: "#F6F2E9", charcoal: "#292724", grey: "#77716A", pale: "#F4EAD4" } }, fontFamily: { display: ["Cormorant Garamond", "serif"], sans: ["Inter", "sans-serif"] }, letterSpacing: { editorial: ".18em" } } }, plugins: [] };
export default config;
