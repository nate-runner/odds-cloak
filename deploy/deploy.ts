import { DeployFunction } from "hardhat-deploy/types";
import { HardhatRuntimeEnvironment } from "hardhat/types";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy } = hre.deployments;

  const deployedGame = await deploy("OddsCloakGame", {
    from: deployer,
    log: true,
  });

  console.log(`OddsCloakGame contract: `, deployedGame.address);
};
export default func;
func.id = "deploy_oddsCloakGame"; // id required to prevent reexecution
func.tags = ["OddsCloakGame"];
