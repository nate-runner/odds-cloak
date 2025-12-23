import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { ethers, deployments } from "hardhat";
import { OddsCloakGame } from "../types";
import { expect } from "chai";

type Signers = {
  alice: HardhatEthersSigner;
};

describe("OddsCloakGameSepolia", function () {
  let signers: Signers;
  let gameContract: OddsCloakGame;
  let step: number;
  let steps: number;

  function progress(message: string) {
    console.log(`${++step}/${steps} ${message}`);
  }

  before(async function () {
    if ((await ethers.provider.getNetwork()).chainId !== 11155111n) {
      console.warn(`This hardhat test suite can only run on Sepolia Testnet`);
      this.skip();
    }

    try {
      const gameDeployment = await deployments.get("OddsCloakGame");
      gameContract = await ethers.getContractAt("OddsCloakGame", gameDeployment.address);
    } catch (e) {
      (e as Error).message += ". Call 'npx hardhat deploy --network sepolia'";
      throw e;
    }

    const ethSigners: HardhatEthersSigner[] = await ethers.getSigners();
    signers = { alice: ethSigners[0] };
  });

  beforeEach(async () => {
    step = 0;
    steps = 0;
  });

  it("creates a game and reads back metadata", async function () {
    steps = 4;

    this.timeout(4 * 40000);

    progress("Creating a new game...");
    const tx = await gameContract.connect(signers.alice).createGame();
    await tx.wait();

    progress("Reading game count...");
    const gameId = await gameContract.gameCount();

    progress("Reading game info...");
    const gameInfo = await gameContract.getGameInfo(gameId);

    expect(gameInfo[0]).to.eq(signers.alice.address);
    expect(gameInfo[1]).to.eq(ethers.ZeroAddress);
    expect(gameInfo[2]).to.eq(false);
  });
});
