import { useEffect, useMemo, useState } from 'react';
import { Contract } from 'ethers';
import { useAccount, usePublicClient, useReadContract } from 'wagmi';
import type { Address } from 'viem';
import { Header } from './Header';
import { GameLobby } from './GameLobby';
import { GameArena } from './GameArena';
import { CONTRACT_ADDRESS, CONTRACT_ABI } from '../config/contracts';
import { useEthersSigner } from '../hooks/useEthersSigner';
import '../styles/GameApp.css';

const ZERO_ADDRESS: Address = '0x0000000000000000000000000000000000000000';

type GameSummary = {
  id: number;
  player1: Address;
  player2: Address;
  started: boolean;
  round: number;
  isFull: boolean;
};

type GameInfoTuple = readonly [Address, Address, boolean, number | bigint, boolean];

export function GameApp() {
  const { address } = useAccount();
  const signerPromise = useEthersSigner();
  const publicClient = usePublicClient();

  const [games, setGames] = useState<GameSummary[]>([]);
  const [activeGameId, setActiveGameId] = useState<number | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [joiningId, setJoiningId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const contractReady = CONTRACT_ADDRESS !== ZERO_ADDRESS;

  const { data: gameCount, refetch: refetchGameCount } = useReadContract({
    address: CONTRACT_ADDRESS,
    abi: CONTRACT_ABI,
    functionName: 'gameCount',
    query: {
      enabled: contractReady,
    },
  });

  useEffect(() => {
    let isMounted = true;
    const loadGames = async () => {
      if (!publicClient || !contractReady) {
        if (isMounted) {
          setGames([]);
        }
        return;
      }
      const total = gameCount ? Number(gameCount) : 0;
      if (total === 0) {
        if (isMounted) {
          setGames([]);
        }
        return;
      }

      const limit = Math.min(total, 50);
      const startId = Math.max(1, total - limit + 1);
      const requests = [];
      for (let id = startId; id <= total; id += 1) {
        requests.push(
          publicClient.readContract({
            address: CONTRACT_ADDRESS,
            abi: CONTRACT_ABI,
            functionName: 'getGameInfo',
            args: [BigInt(id)],
          }),
        );
      }

      try {
        const results = await Promise.all(requests);
        if (!isMounted) {
          return;
        }
        const nextGames = results.map((info, index) => {
          const [player1, player2, started, round, isFull] = info as GameInfoTuple;
          const roundNumber = typeof round === 'bigint' ? Number(round) : round;
          return {
            id: startId + index,
            player1,
            player2,
            started,
            round: roundNumber,
            isFull,
          };
        });
        setGames(nextGames);
        const hasActive = activeGameId && nextGames.some((game) => game.id === activeGameId);
        if (!hasActive && nextGames.length > 0) {
          setActiveGameId(nextGames[0].id);
        }
      } catch (error) {
        console.error('Failed to load games:', error);
        if (isMounted) {
          setGames([]);
        }
      }
    };

    loadGames();
    return () => {
      isMounted = false;
    };
  }, [publicClient, contractReady, gameCount, refreshKey, activeGameId]);

  const activeGame = useMemo(
    () => games.find((game) => game.id === activeGameId) || null,
    [games, activeGameId],
  );

  const triggerRefresh = () => {
    setRefreshKey((prev) => prev + 1);
  };

  const handleCreateGame = async () => {
    if (!contractReady) {
      setActionError('Contract address is not configured yet.');
      return;
    }
    if (!signerPromise) {
      setActionError('Connect a wallet to create a game.');
      return;
    }
    setIsCreating(true);
    setActionError(null);
    try {
      const signer = await signerPromise;
      if (!signer) {
        throw new Error('Wallet signer not available');
      }
      const contract = new Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);
      const tx = await contract.createGame();
      await tx.wait();
      const refreshed = await refetchGameCount();
      const nextId = refreshed.data ? Number(refreshed.data) : null;
      if (nextId) {
        setActiveGameId(nextId);
      }
      triggerRefresh();
    } catch (error) {
      console.error('Failed to create game:', error);
      setActionError('Failed to create game. Please try again.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleJoinGame = async (gameId: number) => {
    if (!contractReady) {
      setActionError('Contract address is not configured yet.');
      return;
    }
    if (!signerPromise) {
      setActionError('Connect a wallet to join a game.');
      return;
    }
    setJoiningId(gameId);
    setActionError(null);
    try {
      const signer = await signerPromise;
      if (!signer) {
        throw new Error('Wallet signer not available');
      }
      const contract = new Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);
      const tx = await contract.joinGame(gameId);
      await tx.wait();
      setActiveGameId(gameId);
      triggerRefresh();
    } catch (error) {
      console.error('Failed to join game:', error);
      setActionError('Failed to join game. Please try again.');
    } finally {
      setJoiningId(null);
    }
  };

  return (
    <div className="game-app">
      <Header />
      <main className="app-shell">
        <section className="hero">
          <div className="hero-copy">
            <span className="hero-pill">Encrypted Two-Player Duel</span>
            <h2 className="hero-title">Stake in secret. Win by boldness.</h2>
            <p className="hero-description">
              Create or join a room, lock in an encrypted coin offer, and let FHE decide the winner
              without revealing your move. Each player starts with 1000 coins and every round is a
              new mind game.
            </p>
            <div className="hero-grid">
              <div>
                <p className="hero-stat">1000</p>
                <p className="hero-label">Starting coins</p>
              </div>
              <div>
                <p className="hero-stat">2</p>
                <p className="hero-label">Players per game</p>
              </div>
              <div>
                <p className="hero-stat">FHE</p>
                <p className="hero-label">Encrypted offers</p>
              </div>
            </div>
          </div>
          <div className="hero-card">
            <h3>How a round works</h3>
            <ol>
              <li>Both players submit encrypted offers.</li>
              <li>Balances update without revealing the amount.</li>
              <li>Higher offer earns one encrypted point.</li>
            </ol>
            <p className="hero-note">Tie rounds give no points. Play until you decide to stop.</p>
          </div>
        </section>

        {!contractReady && (
          <div className="warning-banner">
            <strong>Contract address missing.</strong> Add your deployed address in{' '}
            <code>home/src/config/contracts.ts</code> to enable gameplay.
          </div>
        )}

        {actionError && <div className="error-banner">{actionError}</div>}

        <section className="game-grid">
          <GameLobby
            address={address}
            games={games}
            activeGameId={activeGameId}
            isCreating={isCreating}
            joiningId={joiningId}
            onCreate={handleCreateGame}
            onJoin={handleJoinGame}
            onSelect={setActiveGameId}
            contractReady={contractReady}
          />
          <GameArena
            activeGameId={activeGameId}
            activeGame={activeGame}
            onRefresh={triggerRefresh}
            contractReady={contractReady}
          />
        </section>
      </main>
    </div>
  );
}
