import '../styles/GameLobby.css';

type GameSummary = {
  id: number;
  player1: string;
  player2: string;
  started: boolean;
  round: number;
  isFull: boolean;
};

type GameLobbyProps = {
  address?: string;
  games: GameSummary[];
  activeGameId: number | null;
  isCreating: boolean;
  joiningId: number | null;
  onCreate: () => void;
  onJoin: (id: number) => void;
  onSelect: (id: number) => void;
  contractReady: boolean;
};

const shortAddress = (value?: string) => {
  if (!value) {
    return '--';
  }
  return `${value.slice(0, 6)}...${value.slice(-4)}`;
};

export function GameLobby({
  address,
  games,
  activeGameId,
  isCreating,
  joiningId,
  onCreate,
  onJoin,
  onSelect,
  contractReady,
}: GameLobbyProps) {
  const normalizedAddress = address?.toLowerCase();

  return (
    <section className="panel lobby-panel">
      <div className="panel-header">
        <div>
          <h3>Lobby</h3>
          <p>Spin up a duel or jump into an open seat.</p>
        </div>
        <button
          className="primary-button"
          onClick={onCreate}
          disabled={isCreating || !contractReady}
        >
          {isCreating ? 'Creating...' : 'Create Game'}
        </button>
      </div>

      <div className="panel-body">
        {games.length === 0 ? (
          <div className="empty-state">
            <p>No games yet. Create the first duel.</p>
          </div>
        ) : (
          <div className="game-list">
            {games.map((game) => {
              const isActive = activeGameId === game.id;
              const player1 = game.player1;
              const player2 = game.player2;
              const hasSeat =
                normalizedAddress &&
                (normalizedAddress === player1.toLowerCase() || normalizedAddress === player2.toLowerCase());
              const canJoin = !game.isFull && !game.started && !hasSeat;

              const statusLabel = game.started ? 'Live' : game.isFull ? 'Ready' : 'Open';
              const statusClass = game.started ? 'tag-live' : game.isFull ? 'tag-ready' : 'tag-open';

              return (
                <div
                  key={game.id}
                  className={`game-card ${isActive ? 'active' : ''}`}
                  onClick={() => onSelect(game.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      onSelect(game.id);
                    }
                  }}
                >
                  <div className="game-card-header">
                    <div>
                      <p className="game-id">Game #{game.id}</p>
                      <p className="game-round">Round {game.round || 0}</p>
                    </div>
                    <span className={`status-tag ${statusClass}`}>{statusLabel}</span>
                  </div>
                  <div className="game-card-body">
                    <div>
                      <p className="game-label">Player 1</p>
                      <p className="game-value">
                        {shortAddress(player1)}
                        {normalizedAddress && normalizedAddress === player1.toLowerCase() && (
                          <span className="you-tag">You</span>
                        )}
                      </p>
                    </div>
                    <div>
                      <p className="game-label">Player 2</p>
                      <p className="game-value">
                        {player2 === '0x0000000000000000000000000000000000000000'
                          ? 'Waiting...'
                          : shortAddress(player2)}
                        {normalizedAddress && player2 !== '0x0000000000000000000000000000000000000000' &&
                          normalizedAddress === player2.toLowerCase() && <span className="you-tag">You</span>}
                      </p>
                    </div>
                  </div>
                  <div className="game-card-actions">
                    {canJoin ? (
                      <button
                        className="secondary-button"
                        onClick={(event) => {
                          event.stopPropagation();
                          onJoin(game.id);
                        }}
                        disabled={joiningId === game.id || !contractReady}
                      >
                        {joiningId === game.id ? 'Joining...' : 'Join Game'}
                      </button>
                    ) : (
                      <span className="muted-text">{hasSeat ? 'Your game' : 'Unavailable'}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
