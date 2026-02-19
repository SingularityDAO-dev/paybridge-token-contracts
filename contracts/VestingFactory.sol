// SPDX-License-Identifier: MIT
pragma solidity ^0.8.23;

import {TokenVesting} from "./TokenVesting.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title VestingFactory
 * @notice Factory for creating vesting contracts for different allocations
 */
contract VestingFactory is Ownable {
    using SafeERC20 for IERC20;
    
    IERC20 public immutable token;
    
    struct Allocation {
        uint256 cliffDuration;
        uint256 vestingDuration;
        uint256 totalAllocated;
        uint256 totalCreated;
    }
    
    mapping(bytes32 => Allocation) public allocations;
    mapping(address => bool) public isVestingContract;
    address[] public allVestingContracts;
    
    event VestingContractCreated(
        address indexed vestingContract,
        bytes32 indexed allocationType,
        address indexed beneficiary,
        uint256 amount
    );
    
    event AllocationTypeAdded(
        bytes32 indexed allocationType,
        uint256 cliffDuration,
        uint256 vestingDuration,
        uint256 totalAllocated
    );
    
    error InvalidAllocationType();
    error AllocationExceeded();
    error InvalidBeneficiary();
    error InvalidAmount();
    
    constructor(address token_, address initialOwner) Ownable(initialOwner) {
        require(token_ != address(0), "Invalid token");
        token = IERC20(token_);
    }
    
    /**
     * @notice Add a new allocation type
     * @param allocationType Unique identifier (e.g., keccak256("TEAM"))
     * @param cliffDuration Cliff period in seconds
     * @param vestingDuration Total vesting period in seconds
     * @param totalAllocated Total tokens allocated for this type
     */
    function addAllocationType(
        bytes32 allocationType,
        uint256 cliffDuration,
        uint256 vestingDuration,
        uint256 totalAllocated
    ) external onlyOwner {
        require(cliffDuration <= vestingDuration, "Cliff exceeds duration");
        require(totalAllocated > 0, "Invalid allocation");
        
        allocations[allocationType] = Allocation({
            cliffDuration: cliffDuration,
            vestingDuration: vestingDuration,
            totalAllocated: totalAllocated,
            totalCreated: 0
        });
        
        emit AllocationTypeAdded(allocationType, cliffDuration, vestingDuration, totalAllocated);
    }
    
    /**
     * @notice Create a vesting contract for a beneficiary
     * @param allocationType Type of allocation
     * @param beneficiary Address to receive vested tokens
     * @param amount Amount of tokens to vest
     * @param startTime When vesting starts
     */
    function createVesting(
        bytes32 allocationType,
        address beneficiary,
        uint256 amount,
        uint256 startTime
    ) external onlyOwner returns (address vestingContract) {
        if (beneficiary == address(0)) revert InvalidBeneficiary();
        if (amount == 0) revert InvalidAmount();
        
        Allocation storage alloc = allocations[allocationType];
        if (alloc.totalAllocated == 0) revert InvalidAllocationType();
        if (alloc.totalCreated + amount > alloc.totalAllocated) revert AllocationExceeded();
        
        vestingContract = address(new TokenVesting(
            address(token),
            beneficiary,
            startTime,
            alloc.cliffDuration,
            alloc.vestingDuration,
            amount,
            owner()
        ));
        
        alloc.totalCreated += amount;
        isVestingContract[vestingContract] = true;
        allVestingContracts.push(vestingContract);
        
        // Transfer tokens to vesting contract
        token.safeTransferFrom(msg.sender, vestingContract, amount);
        
        emit VestingContractCreated(vestingContract, allocationType, beneficiary, amount);
    }
    
    /**
     * @notice Get all vesting contracts
     */
    function getAllVestingContracts() external view returns (address[] memory) {
        return allVestingContracts;
    }
    
    /**
     * @notice Get vesting contract count
     */
    function getVestingContractCount() external view returns (uint256) {
        return allVestingContracts.length;
    }
    
    /**
     * @notice Get remaining allocation for a type
     */
    function getRemainingAllocation(bytes32 allocationType) external view returns (uint256) {
        Allocation storage alloc = allocations[allocationType];
        return alloc.totalAllocated - alloc.totalCreated;
    }
}
