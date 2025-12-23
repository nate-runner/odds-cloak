import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { ethers, fhevm } from "hardhat";
import { OddsCloakGame, OddsCloakGame__factory } from "../types";
import { expect } from "chai";
import { FhevmType } from "@fhevm/hardhat-plugin";

type Signers = {
  deployer: HardhatEthersSigner;
  alice: HardhatEthersSigner;
  bob: HardhatEthersSigner;
};

async function deployFixture() {
  const factory = (await ethers.getContractFactory("OddsCloakGame")) as OddsCloakGame__factory;
  const gameContract = (await factory.deploy()) as OddsCloakGame;
  const gameContractAddress = await gameContract.getAddress();

  return { gameContract, gameContractAddress };
}

describe("OddsCloakGame", function () {
  let signers: Signers;
  let gameContract: OddsCloakGame;
  let gameContractAddress: string;

  before(async function () {
    const ethSigners: HardhatEthersSigner[] = await ethers.getSigners();
    signers = { deployer: ethSigners[0], alice: ethSigners[1], bob: ethSigners[2] };
  });

  beforeEach(async function () {
    // Check whether the tests are running against an FHEVM mock environment
    if (!fhevm.isMock) {
      console.warn(`This hardhat test suite cannot run on Sepolia Testnet`);
      this.skip();
    }

    ({ gameContract, gameContractAddress } = await deployFixture());
  });

  it("creates, joins, and starts a game with initial balances", async function () {
    await gameContract.connect(signers.alice).createGame();
    const gameId = await gameContract.gameCount();
    await gameContract.connect(signers.bob).joinGame(gameId);
    await gameContract.connect(signers.alice).startGame(gameId);

    const gameInfo = await gameContract.getGameInfo(gameId);
    expect(gameInfo[0]).to.eq(signers.alice.address);
    expect(gameInfo[1]).to.eq(signers.bob.address);
    expect(gameInfo[2]).to.eq(true);
    expect(Number(gameInfo[3])).to.eq(1);

    const encryptedAliceBalance = await gameContract.getPlayerBalance(gameId, signers.alice.address);
    const encryptedBobBalance = await gameContract.getPlayerBalance(gameId, signers.bob.address);

    const aliceBalance = await fhevm.userDecryptEuint(
      FhevmType.euint32,
      encryptedAliceBalance,
      gameContractAddress,
      signers.alice,
    );
    const bobBalance = await fhevm.userDecryptEuint(
      FhevmType.euint32,
      encryptedBobBalance,
      gameContractAddress,
      signers.bob,
    );

    expect(aliceBalance).to.eq(1000);
    expect(bobBalance).to.eq(1000);
  });

  it("submits offers, updates balances, and awards a score", async function () {
    await gameContract.connect(signers.alice).createGame();
    const gameId = await gameContract.gameCount();
    await gameContract.connect(signers.bob).joinGame(gameId);
    await gameContract.connect(signers.bob).startGame(gameId);

    const aliceOffer = await fhevm
      .createEncryptedInput(gameContractAddress, signers.alice.address)
      .add32(200)
      .encrypt();
    const bobOffer = await fhevm
      .createEncryptedInput(gameContractAddress, signers.bob.address)
      .add32(300)
      .encrypt();

    await (
      await gameContract.connect(signers.alice).submitOffer(gameId, aliceOffer.handles[0], aliceOffer.inputProof)
    ).wait();
    await (await gameContract.connect(signers.bob).submitOffer(gameId, bobOffer.handles[0], bobOffer.inputProof)).wait();

    const encryptedAliceBalance = await gameContract.getPlayerBalance(gameId, signers.alice.address);
    const encryptedBobBalance = await gameContract.getPlayerBalance(gameId, signers.bob.address);
    const encryptedAliceScore = await gameContract.getPlayerScore(gameId, signers.alice.address);
    const encryptedBobScore = await gameContract.getPlayerScore(gameId, signers.bob.address);

    const aliceBalance = await fhevm.userDecryptEuint(
      FhevmType.euint32,
      encryptedAliceBalance,
      gameContractAddress,
      signers.alice,
    );
    const bobBalance = await fhevm.userDecryptEuint(
      FhevmType.euint32,
      encryptedBobBalance,
      gameContractAddress,
      signers.bob,
    );
    const aliceScore = await fhevm.userDecryptEuint(
      FhevmType.euint32,
      encryptedAliceScore,
      gameContractAddress,
      signers.alice,
    );
    const bobScore = await fhevm.userDecryptEuint(
      FhevmType.euint32,
      encryptedBobScore,
      gameContractAddress,
      signers.bob,
    );

    expect(aliceBalance).to.eq(800);
    expect(bobBalance).to.eq(700);
    expect(aliceScore).to.eq(0);
    expect(bobScore).to.eq(1);

    const gameInfo = await gameContract.getGameInfo(gameId);
    expect(Number(gameInfo[3])).to.eq(2);
  });
});
