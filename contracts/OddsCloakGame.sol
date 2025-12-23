// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, euint32, ebool, externalEuint32} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title Odds Cloak - Two-player encrypted coin game
/// @notice Players submit encrypted coin offers; higher offer wins a point.
contract OddsCloakGame is ZamaEthereumConfig {
    uint32 public constant STARTING_COINS = 1000;

    struct Game {
        address player1;
        address player2;
        bool started;
        uint32 round;
    }

    uint256 public gameCount;

    mapping(uint256 => Game) private _games;
    mapping(uint256 => mapping(address => euint32)) private _balances;
    mapping(uint256 => mapping(address => euint32)) private _scores;
    mapping(uint256 => mapping(address => euint32)) private _offers;
    mapping(uint256 => mapping(address => bool)) private _submitted;

    event GameCreated(uint256 indexed gameId, address indexed creator);
    event GameJoined(uint256 indexed gameId, address indexed player);
    event GameStarted(uint256 indexed gameId);
    event OfferSubmitted(uint256 indexed gameId, address indexed player);
    event RoundResolved(uint256 indexed gameId, uint32 round);

    /// @notice Create a new game as player1.
    function createGame() external returns (uint256 gameId) {
        gameId = ++gameCount;
        Game storage game = _games[gameId];
        game.player1 = msg.sender;
        game.started = false;
        game.round = 0;

        _initPlayer(gameId, msg.sender);

        emit GameCreated(gameId, msg.sender);
    }

    /// @notice Join an existing game as player2.
    function joinGame(uint256 gameId) external {
        Game storage game = _games[gameId];
        require(game.player1 != address(0), "Game does not exist");
        require(game.player2 == address(0), "Game is full");
        require(msg.sender != game.player1, "Player already joined");

        game.player2 = msg.sender;
        _initPlayer(gameId, msg.sender);

        emit GameJoined(gameId, msg.sender);
    }

    /// @notice Start the game once both players have joined.
    function startGame(uint256 gameId) external {
        Game storage game = _games[gameId];
        require(game.player1 != address(0), "Game does not exist");
        require(game.player2 != address(0), "Game is not full");
        require(!game.started, "Game already started");
        require(msg.sender == game.player1 || msg.sender == game.player2, "Only players can start");

        game.started = true;
        if (game.round == 0) {
            game.round = 1;
        }

        emit GameStarted(gameId);
    }

    /// @notice Submit an encrypted offer for the current round.
    function submitOffer(uint256 gameId, externalEuint32 encryptedAmount, bytes calldata inputProof) external {
        Game storage game = _games[gameId];
        require(game.player1 != address(0), "Game does not exist");
        require(game.started, "Game is not started");
        require(msg.sender == game.player1 || msg.sender == game.player2, "Only players can submit");
        require(!_submitted[gameId][msg.sender], "Offer already submitted");

        euint32 amount = FHE.fromExternal(encryptedAmount, inputProof);
        euint32 balance = _balances[gameId][msg.sender];
        ebool canSpend = FHE.ge(balance, amount);
        euint32 spend = FHE.select(canSpend, amount, balance);

        euint32 updatedBalance = FHE.sub(balance, spend);
        _balances[gameId][msg.sender] = updatedBalance;
        _offers[gameId][msg.sender] = spend;
        _submitted[gameId][msg.sender] = true;

        _grantAccess(updatedBalance, msg.sender);
        _grantAccess(spend, msg.sender);

        emit OfferSubmitted(gameId, msg.sender);

        if (_submitted[gameId][game.player1] && _submitted[gameId][game.player2]) {
            _resolveRound(gameId);
        }
    }

    /// @notice Returns core game info without using msg.sender.
    function getGameInfo(
        uint256 gameId
    ) external view returns (address player1, address player2, bool started, uint32 round, bool isFull) {
        Game storage game = _games[gameId];
        player1 = game.player1;
        player2 = game.player2;
        started = game.started;
        round = game.round;
        isFull = game.player2 != address(0);
    }

    /// @notice Returns whether a player has submitted an offer.
    function hasSubmitted(uint256 gameId, address player) external view returns (bool) {
        return _submitted[gameId][player];
    }

    /// @notice Returns the encrypted balance for a player.
    function getPlayerBalance(uint256 gameId, address player) external view returns (euint32) {
        return _balances[gameId][player];
    }

    /// @notice Returns the encrypted score for a player.
    function getPlayerScore(uint256 gameId, address player) external view returns (euint32) {
        return _scores[gameId][player];
    }

    /// @notice Returns the encrypted offer for a player.
    function getPlayerOffer(uint256 gameId, address player) external view returns (euint32) {
        return _offers[gameId][player];
    }

    function _initPlayer(uint256 gameId, address player) internal {
        euint32 startingBalance = FHE.asEuint32(STARTING_COINS);
        euint32 zeroScore = FHE.asEuint32(0);
        euint32 zeroOffer = FHE.asEuint32(0);

        _balances[gameId][player] = startingBalance;
        _scores[gameId][player] = zeroScore;
        _offers[gameId][player] = zeroOffer;
        _submitted[gameId][player] = false;

        _grantAccess(startingBalance, player);
        _grantAccess(zeroScore, player);
        _grantAccess(zeroOffer, player);
    }

    function _resolveRound(uint256 gameId) internal {
        Game storage game = _games[gameId];
        address player1 = game.player1;
        address player2 = game.player2;

        euint32 offer1 = _offers[gameId][player1];
        euint32 offer2 = _offers[gameId][player2];

        ebool player1Wins = FHE.gt(offer1, offer2);
        ebool player2Wins = FHE.gt(offer2, offer1);

        euint32 score1 = _scores[gameId][player1];
        euint32 score2 = _scores[gameId][player2];

        euint32 score1Updated = FHE.select(player1Wins, FHE.add(score1, FHE.asEuint32(1)), score1);
        euint32 score2Updated = FHE.select(player2Wins, FHE.add(score2, FHE.asEuint32(1)), score2);

        _scores[gameId][player1] = score1Updated;
        _scores[gameId][player2] = score2Updated;

        _grantAccess(score1Updated, player1);
        _grantAccess(score2Updated, player2);

        euint32 zeroOffer = FHE.asEuint32(0);
        _offers[gameId][player1] = zeroOffer;
        _offers[gameId][player2] = zeroOffer;
        _submitted[gameId][player1] = false;
        _submitted[gameId][player2] = false;

        _grantAccess(zeroOffer, player1);
        _grantAccess(zeroOffer, player2);

        game.round += 1;
        emit RoundResolved(gameId, game.round);
    }

    function _grantAccess(euint32 value, address player) internal {
        FHE.allowThis(value);
        FHE.allow(value, player);
    }
}
