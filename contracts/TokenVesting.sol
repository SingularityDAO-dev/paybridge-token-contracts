// SPDX-License-Identifier: MIT
pragma solidity ^0.8.23;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title TokenVesting
 * @notice Vesting contract for team/investor allocations
 * @dev Linear vesting with cliff
 */
contract TokenVesting is ReentrancyGuard {
    using SafeERC20 for IERC20;
    
    IERC20 public immutable token;
    address public immutable beneficiary;
    
    uint256 public immutable startTime;
    uint256 public immutable cliffDuration;
    uint256 public immutable vestingDuration;
    uint256 public immutable totalAmount;
    
    uint256 public released;
    bool public revoked;
    address public immutable owner;
    
    event TokensReleased(uint256 amount);
    event VestingRevoked();
    
    error OnlyBeneficiary();
    error OnlyOwner();
    error CliffNotReached();
    error NoTokensDue();
    error AlreadyRevoked();
    error VestingEnded();
    error TransferFailed();
    
    modifier onlyBeneficiary() {
        if (msg.sender != beneficiary) revert OnlyBeneficiary();
        _;
    }
    
    modifier onlyOwner() {
        if (msg.sender != owner) revert OnlyOwner();
        _;
    }
    
    constructor(
        address token_,
        address beneficiary_,
        uint256 startTime_,
        uint256 cliffDuration_,
        uint256 vestingDuration_,
        uint256 totalAmount_,
        address owner_
    ) {
        require(token_ != address(0), "Invalid token");
        require(beneficiary_ != address(0), "Invalid beneficiary");
        require(vestingDuration_ > 0, "Invalid duration");
        require(cliffDuration_ <= vestingDuration_, "Cliff exceeds duration");
        
        token = IERC20(token_);
        beneficiary = beneficiary_;
        startTime = startTime_;
        cliffDuration = cliffDuration_;
        vestingDuration = vestingDuration_;
        totalAmount = totalAmount_;
        owner = owner_;
    }
    
    /**
     * @notice Release vested tokens
     */
    function release() external nonReentrant onlyBeneficiary {
        if (revoked) revert AlreadyRevoked();
        if (block.timestamp < startTime + cliffDuration) revert CliffNotReached();
        
        uint256 releasable = _releasableAmount();
        if (releasable == 0) revert NoTokensDue();
        
        released += releasable;
        token.safeTransfer(beneficiary, releasable);
        
        emit TokensReleased(releasable);
    }
    
    /**
     * @notice Revoke vesting (only owner, only if not already revoked)
     * @dev Returns unvested tokens to owner
     */
    function revoke() external onlyOwner {
        if (revoked) revert AlreadyRevoked();
        
        revoked = true;
        
        uint256 unreleased = totalAmount - released;
        uint256 releasable = _releasableAmount();
        uint256 unvested = unreleased - releasable;
        
        if (unvested > 0) {
            token.safeTransfer(owner, unvested);
        }
        
        emit VestingRevoked();
    }
    
    /**
     * @notice Calculate releasable amount
     */
    function _releasableAmount() internal view returns (uint256) {
        return _vestedAmount() - released;
    }
    
    /**
     * @notice Calculate vested amount
     */
    function _vestedAmount() internal view returns (uint256) {
        if (revoked) {
            return released;
        }
        
        if (block.timestamp < startTime + cliffDuration) {
            return 0;
        }
        
        if (block.timestamp >= startTime + vestingDuration) {
            return totalAmount;
        }
        
        return (totalAmount * (block.timestamp - startTime)) / vestingDuration;
    }
    
    /**
     * @notice Get vesting status
     */
    function getVestingStatus() external view returns (
        uint256 vested,
        uint256 releasable,
        uint256 releasedAmount,
        bool isRevoked
    ) {
        vested = _vestedAmount();
        releasable = _releasableAmount();
        releasedAmount = released;
        isRevoked = revoked;
    }
    
    /**
     * @notice Get time until cliff
     */
    function timeUntilCliff() external view returns (uint256) {
        uint256 cliffEnd = startTime + cliffDuration;
        if (block.timestamp >= cliffEnd) return 0;
        return cliffEnd - block.timestamp;
    }
    
    /**
     * @notice Get time until fully vested
     */
    function timeUntilVested() external view returns (uint256) {
        uint256 vestingEnd = startTime + vestingDuration;
        if (block.timestamp >= vestingEnd) return 0;
        return vestingEnd - block.timestamp;
    }
}
