// SPDX-License-Identifier: MIT
pragma solidity ^0.8.23;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC20Burnable} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Burnable.sol";
import {ERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title PBToken
 * @notice Paybridge governance token
 * @dev Simple ERC-20 with burn and permit functionality
 */
contract PBToken is ERC20, ERC20Burnable, ERC20Permit, Ownable {
    uint256 public constant MAX_SUPPLY = 1_000_000_000 * 10**18; // 1 billion tokens
    
    event Minted(address indexed to, uint256 amount);
    
    constructor(address initialOwner) 
        ERC20("Paybridge", "PB") 
        ERC20Permit("Paybridge")
        Ownable(initialOwner) 
    {}
    
    /**
     * @notice Mint tokens (only owner - used for initial distribution)
     * @param to Address to mint to
     * @param amount Amount to mint
     */
    function mint(address to, uint256 amount) external onlyOwner {
        require(totalSupply() + amount <= MAX_SUPPLY, "Max supply exceeded");
        _mint(to, amount);
        emit Minted(to, amount);
    }
    
    /**
     * @notice Get max supply
     */
    function maxSupply() external pure returns (uint256) {
        return MAX_SUPPLY;
    }
}
