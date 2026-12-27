// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {AggregatorV3Interface} from "../interfaces/AggregatorV3Interface.sol";

/// @notice Mock price feed for testnets, where the real stock feeds do not exist.
contract MockAggregator is AggregatorV3Interface {
    uint8 public immutable override decimals;
    string public override description;
    address public immutable owner;

    struct Round {
        int256 answer;
        uint256 updatedAt;
    }

    /// @dev Every round is kept, so getRoundData can show the price history like a real feed.
    mapping(uint80 => Round) private _rounds;
    uint80 private _roundId;

    event AnswerUpdated(int256 indexed current, uint256 indexed roundId, uint256 updatedAt);

    error NotOwner();
    error NoDataPresent();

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
        Round memory r = _rounds[_roundId];
        return (_roundId, r.answer, r.updatedAt, r.updatedAt, _roundId);
    }

    /// @dev Like Chainlink, an unknown round reverts.
    function getRoundData(uint80 roundId) external view override returns (uint80, int256, uint256, uint256, uint80) {
        if (roundId == 0 || roundId > _roundId) revert NoDataPresent();
        Round memory r = _rounds[roundId];
        return (roundId, r.answer, r.updatedAt, r.updatedAt, roundId);
    }

    function _set(int256 answer_, uint256 updatedAt_) private {
        _roundId++;
        _rounds[_roundId] = Round(answer_, updatedAt_);
        emit AnswerUpdated(answer_, _roundId, updatedAt_);
    }
}
