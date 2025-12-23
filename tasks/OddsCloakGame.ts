import { FhevmType } from "@fhevm/hardhat-plugin";
import { task } from "hardhat/config";
import type { TaskArguments } from "hardhat/types";

task("game:address", "Prints the OddsCloakGame address").setAction(async function (_taskArguments: TaskArguments, hre) {
  const { deployments } = hre;
  const deployment = await deployments.get("OddsCloakGame");
  console.log("OddsCloakGame address is " + deployment.address);
});

task("game:create", "Creates a new game")
  .addOptionalParam("address", "Optionally specify the contract address")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, deployments } = hre;
    const deployment = taskArguments.address ? { address: taskArguments.address } : await deployments.get("OddsCloakGame");
    const contract = await ethers.getContractAt("OddsCloakGame", deployment.address);
    const tx = await contract.createGame();
    console.log(`Wait for tx:${tx.hash}...`);
    await tx.wait();
    const gameId = await contract.gameCount();
    console.log(`Game created: ${gameId}`);
  });

task("game:join", "Joins a game by id")
  .addParam("gameid", "The game id")
  .addOptionalParam("address", "Optionally specify the contract address")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, deployments } = hre;
    const deployment = taskArguments.address ? { address: taskArguments.address } : await deployments.get("OddsCloakGame");
    const contract = await ethers.getContractAt("OddsCloakGame", deployment.address);
    const tx = await contract.joinGame(taskArguments.gameid);
    console.log(`Wait for tx:${tx.hash}...`);
    await tx.wait();
    console.log(`Joined game ${taskArguments.gameid}`);
  });

task("game:start", "Starts a full game")
  .addParam("gameid", "The game id")
  .addOptionalParam("address", "Optionally specify the contract address")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, deployments } = hre;
    const deployment = taskArguments.address ? { address: taskArguments.address } : await deployments.get("OddsCloakGame");
    const contract = await ethers.getContractAt("OddsCloakGame", deployment.address);
    const tx = await contract.startGame(taskArguments.gameid);
    console.log(`Wait for tx:${tx.hash}...`);
    await tx.wait();
    console.log(`Started game ${taskArguments.gameid}`);
  });

task("game:offer", "Submits an encrypted offer")
  .addParam("gameid", "The game id")
  .addParam("value", "The offer amount")
  .addOptionalParam("address", "Optionally specify the contract address")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, deployments, fhevm } = hre;
    const value = parseInt(taskArguments.value);
    if (!Number.isInteger(value)) {
      throw new Error(`Argument --value is not an integer`);
    }

    await fhevm.initializeCLIApi();
    const deployment = taskArguments.address ? { address: taskArguments.address } : await deployments.get("OddsCloakGame");
    const signers = await ethers.getSigners();
    const contract = await ethers.getContractAt("OddsCloakGame", deployment.address);

    const encryptedValue = await fhevm
      .createEncryptedInput(deployment.address, signers[0].address)
      .add32(value)
      .encrypt();

    const tx = await contract.submitOffer(taskArguments.gameid, encryptedValue.handles[0], encryptedValue.inputProof);
    console.log(`Wait for tx:${tx.hash}...`);
    await tx.wait();
    console.log(`Submitted offer ${value} for game ${taskArguments.gameid}`);
  });

task("game:decrypt-balance", "Decrypts a player's balance")
  .addParam("gameid", "The game id")
  .addOptionalParam("player", "Player address (defaults to first signer)")
  .addOptionalParam("address", "Optionally specify the contract address")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, deployments, fhevm } = hre;
    await fhevm.initializeCLIApi();
    const deployment = taskArguments.address ? { address: taskArguments.address } : await deployments.get("OddsCloakGame");
    const contract = await ethers.getContractAt("OddsCloakGame", deployment.address);
    const signers = await ethers.getSigners();
    const player = taskArguments.player ?? signers[0].address;
    const signer = taskArguments.player
      ? signers.find((candidate) => candidate.address.toLowerCase() === player.toLowerCase()) ?? signers[0]
      : signers[0];

    const encryptedBalance = await contract.getPlayerBalance(taskArguments.gameid, player);
    const clearBalance = await fhevm.userDecryptEuint(
      FhevmType.euint32,
      encryptedBalance,
      deployment.address,
      signer,
    );
    console.log(`Balance for ${player}: ${clearBalance}`);
  });

task("game:decrypt-score", "Decrypts a player's score")
  .addParam("gameid", "The game id")
  .addOptionalParam("player", "Player address (defaults to first signer)")
  .addOptionalParam("address", "Optionally specify the contract address")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, deployments, fhevm } = hre;
    await fhevm.initializeCLIApi();
    const deployment = taskArguments.address ? { address: taskArguments.address } : await deployments.get("OddsCloakGame");
    const contract = await ethers.getContractAt("OddsCloakGame", deployment.address);
    const signers = await ethers.getSigners();
    const player = taskArguments.player ?? signers[0].address;
    const signer = taskArguments.player
      ? signers.find((candidate) => candidate.address.toLowerCase() === player.toLowerCase()) ?? signers[0]
      : signers[0];

    const encryptedScore = await contract.getPlayerScore(taskArguments.gameid, player);
    const clearScore = await fhevm.userDecryptEuint(
      FhevmType.euint32,
      encryptedScore,
      deployment.address,
      signer,
    );
    console.log(`Score for ${player}: ${clearScore}`);
  });
