import { ethers } from "hardhat";
import * as fs from "fs";
import * as path from "path";

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying PB Token contracts with account:", deployer.address);

  // Deploy PB Token
  const PBToken = await ethers.getContractFactory("PBToken");
  const pbToken = await PBToken.deploy(deployer.address);
  await pbToken.waitForDeployment();
  console.log("PBToken deployed to:", await pbToken.getAddress());

  // Mint total supply
  await pbToken.mint(deployer.address, ethers.parseUnits("1000000000", 18));
  console.log("Minted 1,000,000,000 PB to deployer");

  // Deploy Vesting Factory
  const VestingFactory = await ethers.getContractFactory("VestingFactory");
  const vestingFactory = await VestingFactory.deploy(
    await pbToken.getAddress(),
    deployer.address
  );
  await vestingFactory.waitForDeployment();
  console.log("VestingFactory deployed to:", await vestingFactory.getAddress());

  // Save deployment info
  const deploymentInfo = {
    network: (await ethers.provider.getNetwork()).name,
    chainId: (await ethers.provider.getNetwork()).chainId.toString(),
    timestamp: new Date().toISOString(),
    deployer: deployer.address,
    contracts: {
      pbToken: await pbToken.getAddress(),
      vestingFactory: await vestingFactory.getAddress(),
    },
    totalSupply: "1000000000",
  };

  const deploymentsDir = path.join(__dirname, "..", "deployments");
  if (!fs.existsSync(deploymentsDir)) {
    fs.mkdirSync(deploymentsDir);
  }

  const filename = `deployment-${deploymentInfo.network}-${Date.now()}.json`;
  fs.writeFileSync(
    path.join(deploymentsDir, filename),
    JSON.stringify(deploymentInfo, null, 2)
  );

  console.log("\nDeployment info saved to:", filename);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
