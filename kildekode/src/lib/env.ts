/** true in the phone/web build (VITE_TARGET=web), false in the PC app */
export const WEB = import.meta.env.VITE_TARGET === 'web'
