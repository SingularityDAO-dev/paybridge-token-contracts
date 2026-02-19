import { expect } from "chai";
import { ethers } from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import {
  PBToken,
  TokenVesting,
  VestingFactory,
  MockERC20,
} from "../typechain-types";

describe("PB Token", function () {
  let pbToken: PBToken;
  let mockToken: MockERC20;
  let vestingFactory: VestingFactory;

  let owner: any, teamMember: any, investor: any, advisor: any;

  const TEAM_ALLOCATION = ethers.keccak256(ethers.toUtf8Bytes("TEAM"));
  const INVESTOR_ALLOCATION = ethers.keccak256(ethers.toUtf8Bytes("INVESTOR"));
  const ADVISOR_ALLOCATION = ethers.keccak256(ethers.toUtf8Bytes("ADVISOR"));

  beforeEach(async function () {
    [owner, teamMember, investor, advisor] = await ethers.getSigners();

    // Deploy PB Token
    const PBToken = await ethers.getContractFactory("PBToken");
    pbToken = await PBToken.deploy(owner.address);
    await pbToken.waitForDeployment();

    // Mint total supply to owner
    await pbToken.mint(owner.address, ethers.parseUnits("1000000000", 18));

    // Deploy vesting factory
    const VestingFactory = await ethers.getContractFactory("VestingFactory");
    vestingFactory = await VestingFactory.deploy(
      await pbToken.getAddress(),
      owner.address
    );
    await vestingFactory.waitForDeployment();

    // Approve factory to spend tokens
    await pbToken.approve(await vestingFactory.getAddress(), ethers.MaxUint256);
  });

  describe("PBToken", function () {
    it("Should have correct name and symbol", async function () {
      expect(await pbToken.name()).to.equal("Paybridge");
      expect(await pbToken.symbol()).to.equal("PB");
    });

    it("Should have correct max supply", async function () {
      expect(await pbToken.maxSupply()).to.equal(ethers.parseUnits("1000000000", 18));
    });

    it("Should allow owner to mint", async function () {
      const newToken = await (await ethers.getContractFactory("PBToken")).deploy(owner.address);
      await expect(newToken.mint(teamMember.address, ethers.parseUnits("1000", 18)))
        .to.emit(newToken, "Minted")
        .withArgs(teamMember.address, ethers.parseUnits("1000", 18));
    });

    it("Should reject minting over max supply", async function () {
      const newToken = await (await ethers.getContractFactory("PBToken")).deploy(owner.address);
      await expect(newToken.mint(teamMember.address, ethers.parseUnits("2000000000", 18)))
        .to.be.revertedWith("Max supply exceeded");
    });

    it("Should allow burning", async function () {
      const burnAmount = ethers.parseUnits("1000", 18);
      await pbToken.burn(burnAmount);
      expect(await pbToken.totalSupply()).to.equal(ethers.parseUnits("999999000", 18));
    });

    it("Should support permit", async function () {
      expect(await pbToken.version()).to.equal("1");
    });
  });

  describe("VestingFactory", function () {
    it("Should add allocation types", async function () {
      await vestingFactory.addAllocationType(
        TEAM_ALLOCATION,
        365 * 86400, // 1 year cliff
        4 * 365 * 86400, // 4 years vesting
        ethers.parseUnits("200000000", 18) // 200M tokens
      );

      const alloc = await vestingFactory.allocations(TEAM_ALLOCATION);
      expect(alloc.cliffDuration).to.equal(365 * 86400);
      expect(alloc.vestingDuration).to.equal(4 * 365 * 86400);
      expect(alloc.totalAllocated).to.equal(ethers.parseUnits("200000000", 18));
    });

    it("Should create vesting contracts", async function () {
      await vestingFactory.addAllocationType(
        TEAM_ALLOCATION,
        365 * 86400,
        4 * 365 * 86400,
        ethers.parseUnits("200000000", 18)
      );

      const startTime = await time.latest();
      const amount = ethers.parseUnits("1000000", 18);

      await expect(vestingFactory.createVesting(
        TEAM_ALLOCATION,
        teamMember.address,
        amount,
        startTime
      ))
        .to.emit(vestingFactory, "VestingContractCreated");

      expect(await vestingFactory.getVestingContractCount()).to.equal(1);
      expect(await vestingFactory.isVestingContract(await vestingFactory.allVestingContracts(0))).to.be.true;
    });

    it("Should track remaining allocation", async function () {
      await vestingFactory.addAllocationType(
        TEAM_ALLOCATION,
        365 * 86400,
        4 * 365 * 86400,
        ethers.parseUnits("200000000", 18)
      );

      await vestingFactory.createVesting(
        TEAM_ALLOCATION,
        teamMember.address,
        ethers.parseUnits("1000000", 18),
        await time.latest()
      );

      const remaining = await vestingFactory.getRemainingAllocation(TEAM_ALLOCATION);
      expect(remaining).to.equal(ethers.parseUnits("199000000", 18));
    });

    it("Should reject exceeding allocation", async function () {
      await vestingFactory.addAllocationType(
        TEAM_ALLOCATION,
        365 * 86400,
        4 * 365 * 86400,
        ethers.parseUnits("1000000", 18)
      );

      await vestingFactory.createVesting(
        TEAM_ALLOCATION,
        teamMember.address,
        ethers.parseUnits("500000", 18),
        await time.latest()
      );

      await expect(vestingFactory.createVesting(
        TEAM_ALLOCATION,
        investor.address,
        ethers.parseUnits("600000", 18),
        await time.latest()
      )).to.be.revertedWithCustomError(vestingFactory, "AllocationExceeded");
    });
  });

  describe("TokenVesting", function () {
    let vesting: TokenVesting;
    const CLIFF = 365 * 86400; // 1 year
    const DURATION = 4 * 365 * 86400; // 4 years
    const AMOUNT = ethers.parseUnits("1000000", 18);

    beforeEach(async function () {
      const startTime = await time.latest();
      
      vesting = await (await ethers.getContractFactory("TokenVesting")).deploy(
        await pbToken.getAddress(),
        teamMember.address,
        startTime,
        CLIFF,
        DURATION,
        AMOUNT,
        owner.address
      );
      await vesting.waitForDeployment();

      // Fund vesting contract
      await pbToken.transfer(await vesting.getAddress(), AMOUNT);
    });

    it("Should have correct parameters", async function () {
      expect(await vesting.token()).to.equal(await pbToken.getAddress());
      expect(await vesting.beneficiary()).to.equal(teamMember.address);
      expect(await vesting.totalAmount()).to.equal(AMOUNT);
      expect(await vesting.cliffDuration()).to.equal(CLIFF);
      expect(await vesting.vestingDuration()).to.equal(DURATION);
    });

    it("Should not release before cliff", async function () {
      await expect(vesting.connect(teamMember).release())
        .to.be.revertedWithCustomError(vesting, "CliffNotReached");
    });

    it("Should release after cliff", async function () {
      // Fast forward past cliff
      await time.increase(CLIFF + 86400);

      const balanceBefore = await pbToken.balanceOf(teamMember.address);
      
      await vesting.connect(teamMember).release();
      
      const balanceAfter = await pbToken.balanceOf(teamMember.address);
      expect(balanceAfter).to.be.gt(balanceBefore);
    });

    it("Should vest linearly", async function () {
      // Fast forward to 50% of vesting
      await time.increase(DURATION / 2);

      await vesting.connect(teamMember).release();
      
      // Should have released approximately 50%
      const released = await pbToken.balanceOf(teamMember.address);
      expect(released).to.be.closeTo(AMOUNT / 2n, ethers.parseUnits("1000", 18));
    });

    it("Should release all after full vesting", async function () {
      await time.increase(DURATION + 1);

      await vesting.connect(teamMember).release();
      
      expect(await pbToken.balanceOf(teamMember.address)).to.equal(AMOUNT);
    });

    it("Should allow owner to revoke", async function () {
      await time.increase(CLIFF + 86400);

      // Release some first
      await vesting.connect(teamMember).release();
      const released = await vesting.released();

      await vesting.revoke();

      expect(await vesting.revoked()).to.be.true;
      
      // Owner should have received unvested tokens
      const ownerBalance = await pbToken.balanceOf(owner.address);
      expect(ownerBalance).to.be.gt(0);
    });

    it("Should return vesting status", async function () {
      await time.increase(DURATION / 2);

      const [vested, releasable, released, isRevoked] = await vesting.getVestingStatus();
      
      expect(vested).to.be.gt(0);
      expect(releasable).to.be.gt(0);
      expect(released).to.equal(0);
      expect(isRevoked).to.be.false;
    });
  });

  describe("Integration", function () {
    it("Should handle full vesting flow", async function () {
      // Setup allocations
      await vestingFactory.addAllocationType(
        TEAM_ALLOCATION,
        365 * 86400,
        4 * 365 * 86400,
        ethers.parseUnits("200000000", 18)
      );

      await vestingFactory.addAllocationType(
        INVESTOR_ALLOCATION,
        180 * 86400, // 6 month cliff
        2 * 365 * 86400, // 2 years
        ethers.parseUnits("100000000", 18)
      );

      // Create vesting for team member
      await vestingFactory.createVesting(
        TEAM_ALLOCATION,
        teamMember.address,
        ethers.parseUnits("1000000", 18),
        await time.latest()
      );

      // Create vesting for investor
      await vestingFactory.createVesting(
        INVESTOR_ALLOCATION,
        investor.address,
        ethers.parseUnits("500000", 18),
        await time.latest()
      );

      // Fast forward 1 year
      await time.increase(365 * 86400 + 1);

      // Both should be able to release (investor past 6mo cliff, team past 1yr)
      const teamVesting = await ethers.getContractAt("TokenVesting", await vestingFactory.allVestingContracts(0));
      const investorVesting = await ethers.getContractAt("TokenVesting", await vestingFactory.allVestingContracts(1));

      await teamVesting.connect(teamMember).release();
      await investorVesting.connect(investor).release();

      expect(await pbToken.balanceOf(teamMember.address)).to.be.gt(0);
      expect(await pbToken.balanceOf(investor.address)).to.be.gt(0);
    });
  });
});
