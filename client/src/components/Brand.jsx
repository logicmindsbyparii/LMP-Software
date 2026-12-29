import logo from '../assets/logo-white.svg';
import mark from '../assets/mark-white.svg';
import { cx } from './ui';

/** Official logo artwork: white on brand blue only, never recoloured or stretched. */
export const Logo = ({ className }) => <img src={logo} alt="Logic Minds by Parii" className={cx('block h-auto select-none', className)} width={518} height={270} draggable={false} />;
export const LogoMark = ({ className }) => <img src={mark} alt="Logic Minds by Parii" className={cx('block h-auto select-none', className)} width={160} height={158} draggable={false} />;
export const LogoTile = ({ size = 40 }) => (
  <span className="flex shrink-0 items-center justify-center rounded-md bg-brand-500" style={{ width: size, height: size }}>
    <LogoMark className="w-[66%]" />
  </span>
);
