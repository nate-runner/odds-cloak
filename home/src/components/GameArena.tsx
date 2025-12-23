import { useEffect, useMemo, useState } from 'react';
import { Contract } from 'ethers';
import { useAccount, useReadContract } from 'wagmi';
import type { Address } from 'viem';
import { CONTRACT_ADDRESS, CONTRACT_ABI } from '../config/contracts';
import { useZamaInstance } from '../hooks/useZamaInstance';
import { useEthersSigner } from '../hooks/useEthersSigner';
import '../styles/GameArena.css';

const ZERO_ADDRESS: Address = '0x0000000000000000000000000000000000000000';

type GameInfoTuple = readonly [Address, Address, boolean, number | bigint, boolean];

type GameArenaProps = {
  activeGameId: number | null;
  activeGame: {
    id: number;
    player1: string;
    player2: string;
    started: boolean;
    round: number;
    isFull: boolean;
  } | null;
  onRefresh: () => void;
  contractReady: boolean;
};

const shortAddress = (value?: string) => {
  if (!value) {
    return '--';
  }
  return `${value.slice(0, 6)}...${value.slice(-4)}`;
};

export function GameArena({ activeGameId, activeGame, onRefresh, contractReady }: GameArenaProps) {
  const { address } = useAccount();
  const signerPromise = useEthersSigner();
  const { instance, isLoading: zamaLoading, error: zamaError } = useZamaInstance();

  const [offerValue, setOfferValue] = useState('');
  const [isStarting, setIsStarting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [decryptedStats, setDecryptedStats] = useState<{ balance: string; score: string } | null>(null);
  const [isDecrypting, setIsDecrypting] = useState(false);

  const { data: gameInfo } = useReadContract({
    address: CONTRACT_ADDRESS,
    abi: CONTRACT_ABI,
    functionName: 'getGameInfo',
    args: activeGameId ? [BigInt(activeGameId)] : undefined,
    query: {
      enabled: contractReady && !!activeGameId,
      refetchInterval: 4000,
    },
  });

  const parsedGameInfo = useMemo(() => {
    if (!gameInfo || gameInfo.length !== 5) {
      return null;
    }
    return gameInfo as GameInfoTuple;
  }, [gameInfo]);

  const [player1, player2, started, round, isFull] =
    parsedGameInfo ?? [ZERO_ADDRESS, ZERO_ADDRESS, false, 0, false];

  const player1Address = (player1 || activeGame?.player1 || ZERO_ADDRESS) as Address;
  const player2Address = (player2 || activeGame?.player2 || ZERO_ADDRESS) as Address;
  const roundNumber = typeof round === 'bigint' ? Number(round) : round;
  const startedStatus = typeof started === 'boolean' ? started : activeGame?.started ?? false;
  const isFullStatus = typeof isFull === 'boolean' ? isFull : activeGame?.isFull ?? false;

  const isPlayer = useMemo(() => {
    if (!address) {
      return false;
    }
    const normalized = address.toLowerCase();
    return normalized === player1Address.toLowerCase() || normalized === player2Address.toLowerCase();
  }, [address, player1Address, player2Address]);

  const { data: myBalanceHandle } = useReadContract({
    address: CONTRACT_ADDRESS,
    abi: CONTRACT_ABI,
    functionName: 'getPlayerBalance',
    args: activeGameId && address ? [BigInt(activeGameId), address] : undefined,
    query: {
      enabled: contractReady && !!activeGameId && !!address && isPlayer,
      refetchInterval: 4000,
    },
  });

  const { data: myScoreHandle } = useReadContract({
    address: CONTRACT_ADDRESS,
    abi: CONTRACT_ABI,
    functionName: 'getPlayerScore',
    args: activeGameId && address ? [BigInt(activeGameId), address] : undefined,
    query: {
      enabled: contractReady && !!activeGameId && !!address && isPlayer,
      refetchInterval: 4000,
    },
  });

  const { data: mySubmitted } = useReadContract({
    address: CONTRACT_ADDRESS,
    abi: CONTRACT_ABI,
    functionName: 'hasSubmitted',
    args: activeGameId && address ? [BigInt(activeGameId), address] : undefined,
    query: {
      enabled: contractReady && !!activeGameId && !!address && isPlayer,
      refetchInterval: 4000,
    },
  });

  const { data: player1Submitted } = useReadContract({
    address: CONTRACT_ADDRESS,
    abi: CONTRACT_ABI,
    functionName: 'hasSubmitted',
    args: activeGameId && player1Address ? [BigInt(activeGameId), player1Address] : undefined,
    query: {
      enabled: contractReady && !!activeGameId && player1Address !== ZERO_ADDRESS,
      refetchInterval: 4000,
    },
  });

  const { data: player2Submitted } = useReadContract({
    address: CONTRACT_ADDRESS,
    abi: CONTRACT_ABI,
    functionName: 'hasSubmitted',
    args: activeGameId && player2Address ? [BigInt(activeGameId), player2Address] : undefined,
    query: {
      enabled: contractReady && !!activeGameId && player2Address !== ZERO_ADDRESS,
      refetchInterval: 4000,
    },
  });

  useEffect(() => {
    setDecryptedStats(null);
  }, [myBalanceHandle, myScoreHandle, activeGameId]);

  useEffect(() => {
    setOfferValue('');
  }, [activeGameId]);

  const handleStartGame = async () => {
    if (!contractReady) {
      setActionError('Contract address is not configured yet.');
      return;
    }
    if (!activeGameId || !signerPromise) {
      setActionError('Connect a wallet to start the game.');
      return;
    }
    setIsStarting(true);
    setActionError(null);
    try {
      const signer = await signerPromise;
      if (!signer) {
        throw new Error('Wallet signer not available');
      }
      const contract = new Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);
      const tx = await contract.startGame(activeGameId);
      await tx.wait();
      onRefresh();
    } catch (error) {
      console.error('Failed to start game:', error);
      setActionError('Failed to start game. Please try again.');
    } finally {
      setIsStarting(false);
    }
  };

  const handleSubmitOffer = async () => {
    if (!contractReady) {
      setActionError('Contract address is not configured yet.');
      return;
    }
    if (!activeGameId) {
      setActionError('Select a game before submitting.');
      return;
    }
    if (!instance || !address || !signerPromise) {
      setActionError('Connect a wallet and wait for encryption to load.');
      return;
    }
    if (offerValue.trim().length === 0) {
      setActionError('Enter an offer amount.');
      return;
    }
    const parsed = Number(offerValue);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setActionError('Enter a valid offer amount.');
      return;
    }
    setIsSubmitting(true);
    setActionError(null);
    try {
      const signer = await signerPromise;
      if (!signer) {
        throw new Error('Wallet signer not available');
      }
      const input = instance.createEncryptedInput(CONTRACT_ADDRESS, address);
      input.add32(Math.floor(parsed));
      const encryptedInput = await input.encrypt();
      const contract = new Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);
      const tx = await contract.submitOffer(
        activeGameId,
        encryptedInput.handles[0],
        encryptedInput.inputProof,
      );
      await tx.wait();
      setOfferValue('');
      onRefresh();
    } catch (error) {
      console.error('Failed to submit offer:', error);
      setActionError('Failed to submit offer. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDecryptStats = async () => {
    if (!instance || !address || !myBalanceHandle || !myScoreHandle || !signerPromise) {
      setActionError('Missing encrypted data to decrypt.');
      return;
    }
    setIsDecrypting(true);
    setActionError(null);
    try {
      const keypair = instance.generateKeypair();
      const handleContractPairs = [
        { handle: myBalanceHandle, contractAddress: CONTRACT_ADDRESS },
        { handle: myScoreHandle, contractAddress: CONTRACT_ADDRESS },
      ];
      const startTimeStamp = Math.floor(Date.now() / 1000).toString();
      const durationDays = '7';
      const contractAddresses = [CONTRACT_ADDRESS];
      const eip712 = instance.createEIP712(keypair.publicKey, contractAddresses, startTimeStamp, durationDays);

      const signer = await signerPromise;
      if (!signer) {
        throw new Error('Wallet signer not available');
      }
      const signature = await signer.signTypedData(
        eip712.domain,
        { UserDecryptRequestVerification: eip712.types.UserDecryptRequestVerification },
        eip712.message,
      );

      const result = await instance.userDecrypt(
        handleContractPairs,
        keypair.privateKey,
        keypair.publicKey,
        signature.replace('0x', ''),
        contractAddresses,
        address,
        startTimeStamp,
        durationDays,
      );

      const balance = result[myBalanceHandle as string];
      const score = result[myScoreHandle as string];

      setDecryptedStats({
        balance: balance?.toString() ?? '0',
        score: score?.toString() ?? '0',
      });
    } catch (error) {
      console.error('Failed to decrypt stats:', error);
      setActionError('Failed to decrypt stats. Please try again.');
    } finally {
      setIsDecrypting(false);
    }
  };

  const canStart = isPlayer && isFullStatus && !startedStatus;
  const canSubmit = isPlayer && startedStatus && !mySubmitted;

  return (
    <section className="panel arena-panel">
      <div className="panel-header">
        <div>
          <h3>Game Room</h3>
          <p>Track round progress and submit your encrypted offer.</p>
        </div>
        {activeGameId && (
          <span className="game-id-pill">Game #{activeGameId}</span>
        )}
      </div>

      <div className="panel-body">
        {!activeGameId ? (
          <div className="empty-state">
            <p>Select a game from the lobby to begin.</p>
          </div>
        ) : (
          <div className="arena-content">
            <div className="arena-grid">
              <div className="arena-card">
                <h4>Players</h4>
                <div className="player-row">
                  <span>Player 1</span>
                  <span>{shortAddress(player1Address)}</span>
                </div>
                <div className="player-row">
                  <span>Player 2</span>
                  <span>{player2Address === ZERO_ADDRESS ? 'Waiting...' : shortAddress(player2Address)}</span>
                </div>
                <div className="player-row">
                  <span>Status</span>
                  <span>{startedStatus ? 'Live' : isFullStatus ? 'Ready' : 'Open'}</span>
                </div>
                <div className="player-row">
                  <span>Round</span>
                  <span>{roundNumber}</span>
                </div>
              </div>

              <div className="arena-card">
                <h4>Round Signals</h4>
                <div className="status-row">
                  <span>{player1Address === ZERO_ADDRESS ? 'Player 1' : shortAddress(player1Address)}</span>
                  <span className={player1Submitted ? 'status-ready' : 'status-wait'}>
                    {player1Submitted ? 'Submitted' : 'Waiting'}
                  </span>
                </div>
                <div className="status-row">
                  <span>{player2Address === ZERO_ADDRESS ? 'Player 2' : shortAddress(player2Address)}</span>
                  <span className={player2Submitted ? 'status-ready' : 'status-wait'}>
                    {player2Submitted ? 'Submitted' : 'Waiting'}
                  </span>
                </div>
                {canStart && (
                  <button className="primary-button" onClick={handleStartGame} disabled={isStarting}>
                    {isStarting ? 'Starting...' : 'Start Game'}
                  </button>
                )}
                {!canStart && !startedStatus && (
                  <p className="muted-text">Waiting for both players before starting.</p>
                )}
              </div>
            </div>

            <div className="arena-card">
              <h4>Your Move</h4>
              <p className="muted-text">
                Enter the number of coins to offer this round. The amount is encrypted before it hits the chain.
              </p>
              <div className="offer-row">
                <input
                  type="number"
                  min="0"
                  placeholder="Offer amount"
                  value={offerValue}
                  onChange={(event) => setOfferValue(event.target.value)}
                  className="offer-input"
                  disabled={!canSubmit || isSubmitting || zamaLoading}
                />
                <button
                  className="primary-button"
                  onClick={handleSubmitOffer}
                  disabled={!canSubmit || isSubmitting || zamaLoading || offerValue.trim().length === 0}
                >
                  {isSubmitting ? 'Submitting...' : mySubmitted ? 'Offer Sent' : 'Submit Offer'}
                </button>
              </div>
              {!isPlayer && <p className="muted-text">Join the game to submit an offer.</p>}
              {zamaLoading && <p className="muted-text">Encryption service is warming up...</p>}
              {zamaError && <p className="error-text">Encryption service error. Refresh and try again.</p>}
            </div>

            <div className="arena-card">
              <h4>Your Encrypted Stats</h4>
              <div className="stats-grid">
                <div>
                  <p className="stat-label">Balance</p>
                  <p className="stat-value">
                    {decryptedStats ? decryptedStats.balance : 'Encrypted'}
                  </p>
                </div>
                <div>
                  <p className="stat-label">Score</p>
                  <p className="stat-value">
                    {decryptedStats ? decryptedStats.score : 'Encrypted'}
                  </p>
                </div>
              </div>
              <button
                className="secondary-button"
                onClick={handleDecryptStats}
                disabled={!isPlayer || isDecrypting || !instance || !myBalanceHandle || !myScoreHandle}
              >
                {isDecrypting ? 'Decrypting...' : 'Decrypt Stats'}
              </button>
            </div>
          </div>
        )}

        {actionError && <div className="error-banner">{actionError}</div>}
      </div>
    </section>
  );
}
