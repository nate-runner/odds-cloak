import { ConnectButton } from '@rainbow-me/rainbowkit';
import '../styles/Header.css';

export function Header() {
  return (
    <header className="header">
      <div className="header-container">
        <div className="header-content">
          <div className="header-left">
            <div>
              <h1 className="header-title">Odds Cloak</h1>
              <p className="header-subtitle">Encrypted coin duels on FHEVM</p>
            </div>
          </div>
          <ConnectButton />
        </div>
      </div>
    </header>
  );
}
