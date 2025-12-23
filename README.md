# Odds Cloak

Odds Cloak is a two-player encrypted coin duel built on the Zama FHEVM. Each player starts with 1000 coins, submits
encrypted offers per round, and the contract awards one encrypted point to the higher offer without revealing the
amounts.

## Project overview
Odds Cloak demonstrates how fully homomorphic encryption can power a fair on-chain game where strategy stays private.
All balances, offers, and scores live on-chain as encrypted values, while the game flow remains transparent and
verifiable.

## Problems solved
- On-chain bidding games usually expose bids and strategies.
- Off-chain games can hide bids but require trust in a server.
- Odds Cloak keeps all game state on-chain while preserving privacy.

## Advantages
- Private strategy: offers, balances, and scores are encrypted euint32 values.
- Fair resolution: the contract compares encrypted offers and updates scores deterministically.
- No negative balances: overspending clamps to the remaining balance, never below zero.
- Simple onboarding: create a room, join a seat, start, and play.
- Clear auditability: game progress and events are visible without leaking amounts.

## Game mechanics
1. Create a game (player1). A new game id is minted.
2. Join a game (player2). The game becomes full.
3. Start the game once both players are in.
4. Each round, both players submit an encrypted offer.
5. The contract:
   - Checks if a player can afford the offer in encrypted form.
   - Deducts the spend from the encrypted balance.
   - Compares encrypted offers and awards one encrypted point to the higher offer.
   - Resets offers and submission flags.
   - Increments the round number.
6. Ties give no points. Rounds can continue as long as players keep submitting.

## Privacy model
- Balances, scores, and offers are stored as encrypted euint32 values.
- Only the contract and the player receive access permissions for their data.
- Amounts never appear in events or public state.
- Players decrypt their own stats through the Zama relayer flow.

## Architecture
- Smart contract: `OddsCloakGame` manages game creation, encrypted balances, offers, and scores.
- Encryption layer: the frontend uses the Zama relayer SDK to encrypt offers and request user decryption.
- Frontend: a React + Vite UI with a lobby and a game arena.
- Wallet interaction:
  - Writes use `ethers` with a signer.
  - Reads use `viem` via `wagmi`.
  - Wallet connection is handled by RainbowKit.

## Tech stack
- Solidity 0.8.24
- Zama FHEVM and FHE library
- Hardhat and hardhat-deploy
- TypeScript
- React + Vite
- wagmi, viem, RainbowKit
- ethers
- Zama relayer SDK

## Repository layout
- `contracts/` smart contracts
- `deploy/` hardhat-deploy scripts
- `tasks/` Hardhat tasks for creating games and decrypting data
- `test/` contract test suites
- `home/` frontend application
- `docs/` Zama reference notes

## Setup and usage

### Prerequisites
- Node.js 20+
- npm
- A wallet funded on Sepolia
- A WalletConnect project id for RainbowKit

### Install dependencies
```
npm install
```

Frontend dependencies:
```
cd home
npm install
```

### Local contract development
Compile and run tests:
```
npm run compile
npm run test
```

Start a local node and deploy:
```
npx hardhat node
npx hardhat deploy --network localhost
```

### Hardhat tasks
These tasks help exercise the encrypted flow from the CLI:
```
npx hardhat game:address --network localhost
npx hardhat game:create --network localhost
npx hardhat game:join --network localhost --gameid 1
npx hardhat game:start --network localhost --gameid 1
npx hardhat game:offer --network localhost --gameid 1 --value 250
npx hardhat game:decrypt-balance --network localhost --gameid 1 --player <ADDRESS>
npx hardhat game:decrypt-score --network localhost --gameid 1 --player <ADDRESS>
```

### Sepolia deployment
1. Create a `.env` file in the repo root:
   - `INFURA_API_KEY`
   - `PRIVATE_KEY`
   - `ETHERSCAN_API_KEY` (optional, for verification)
2. Run tests and tasks locally.
3. Deploy to Sepolia:
```
npx hardhat deploy --network sepolia
```
4. (Optional) Verify:
```
npx hardhat verify --network sepolia <CONTRACT_ADDRESS>
```
5. Copy the deployed address and ABI from `deployments/sepolia` into the frontend config.

### Frontend configuration
1. Update `home/src/config/contracts.ts`:
   - Set `CONTRACT_ADDRESS` to the deployed address.
   - Replace `CONTRACT_ABI` with the ABI from `deployments/sepolia/OddsCloakGame.json`.
2. Update `home/src/config/wagmi.ts`:
   - Set the WalletConnect `projectId`.
3. Start the app:
```
cd home
npm run dev
```

The frontend is configured for Sepolia. Point it to a Sepolia deployment for gameplay.

### Using the app
- Connect a wallet on Sepolia.
- Create or join a game in the lobby.
- Start the game once both players are seated.
- Submit an offer each round.
- Decrypt your balance and score when needed.

## Known limitations
- Two players per game, no matchmaking queue.
- No timeouts or auto-resolve if a player stops submitting.
- Coins and points are internal game state, not ERC20 tokens.
- Ties award no points.

## Future roadmap
- Add optional time limits and automatic round resolution.
- Introduce match formats (best of N, target score).
- Add indexed game history and player stats dashboards.
- Support multiple game tables and filters in the lobby.
- Expand privacy UX with clearer encryption status and retry flows.
- Explore multi-chain deployments and additional FHE features.

## License
BSD-3-Clause-Clear. See `LICENSE`.
