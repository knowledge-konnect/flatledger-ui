export const FLAT_LEDGER_ICON_SIZES = {
  navbarDesktop: 40,
  navbarMobile: 36,
  authHero: 42,
  authCompact: 32,
  status: 48,
  loader: 48,
} as const;

interface Props {
  size?: number;
  className?: string;
}

export function FlatLedgerIcon({
  size = 40,
  className = '',
}: Props) {
  return (
    <img
      src="/icons/icon.svg"
      width={size}
      height={size}
      className={className}
      aria-hidden="true"
      alt=""
      loading="eager"
      decoding="sync"
    />
  );
}
