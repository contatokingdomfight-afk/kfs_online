const PATHS = {
  back: <path d="M15 5l-7 7 7 7" />,
  help: <><circle cx="12" cy="12" r="9.5" /><path d="M9 9a3 3 0 1 1 4 2.8c-.7.3-1 .8-1 1.7M12 17v.1" /></>,
  full: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
  sound: <path d="M4 9.5v5h3.5L12 18V6L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" />,
  mute: <path d="M4 9.5v5h3.5L12 18V6L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5" />,
  turn: <path d="M20 12a8 8 0 1 1-2.5-5.8M20 3v4h-4" />,
  list: <path d="M8 6h12M8 12h12M8 18h12M4 6v.1M4 12v.1M4 18v.1" />,
  learn: <path d="M12 5L2.5 9.5 12 14l9.5-4.5zM6 11.5V16c3 2.5 9 2.5 12 0v-4.5" />,
};

/** Ícones de linha dos ecrãs da Arena (o texto ou o `aria-label` fica no botão). */
export function ArenaIcon({ name }: { name: keyof typeof PATHS }) {
  return <svg viewBox="0 0 24 24" width={22} height={22} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{PATHS[name]}</svg>;
}
