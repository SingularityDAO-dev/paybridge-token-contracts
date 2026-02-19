# PB Token - Governance Token

Paybridge governance token with vesting and lockup.

## Architecture

- **PBToken**: ERC-20 governance token
- **TokenVesting**: Vesting schedule for team/investors
- **VestingFactory**: Create vesting contracts for different allocations

## Usage

```bash
npm install
npx hardhat compile
npx hardhat test
```
