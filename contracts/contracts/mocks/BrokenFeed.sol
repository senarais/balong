// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @notice Test-only feed that answers decimals() but fails on every price read.
contract BrokenFeed {
    error FeedDown();

    function decimals() external pure returns (uint8) {
        return 8;
    }

    function latestRoundData() external pure returns (uint80, int256, uint256, uint256, uint80) {
        revert FeedDown();
    }
}
