// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {AggregatorV3Interface} from "../interfaces/AggregatorV3Interface.sol";

/// @notice Mock price feed for testnets, where the real stock feeds do not exist.
contract MockAggregator is AggregatorV3Interface {
    uint8 public immutable override decimals;
    string public override description;
    address public immutable owner;

    int256 private _answer;
    uint256 private _updatedAt;
    uint80 private _roundId;

    error NotOwner();

    constructor(uint8 decimals_, string memory description_, int256 answer_) {
        decimals = decimals_;
        description = description_;
        owner = msg.sender;
        _set(answer_, block.timestamp);
    }

    function setAnswer(int256 answer_) external {
        if (msg.sender != owner) revert NotOwner();
        _set(answer_, block.timestamp);
    }

    /// @dev Lets tests make the price look old.
    function setAnswerAt(int256 answer_, uint256 updatedAt_) external {
        if (msg.sender != owner) revert NotOwner();
        _set(answer_, updatedAt_);
    }

    function latestRoundData() external view override returns (uint80, int256, uint256, uint256, uint80) {
        return (_roundId, _answer, _updatedAt, _updatedAt, _roundId);
    }

    function _set(int256 answer_, uint256 updatedAt_) private {
        _roundId++;
        _answer = answer_;
        _updatedAt = updatedAt_;
    }
}
