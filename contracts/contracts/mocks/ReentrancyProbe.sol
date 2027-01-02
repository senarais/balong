// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

interface IPoolView {
    function poolValue() external view returns (uint256 value, bool ok, address missing);
    function totalSupply() external view returns (uint256);
}

/// @notice Test only: a token that calls a hook on every transfer, like ERC-777 or a token with
/// transfer callbacks. Lets tests look at the pool from inside one of its own transfers.
contract HookToken is ERC20 {
    uint8 private immutable _decimals;
    address public hook;

    constructor(string memory name_, string memory symbol_, uint8 decimals_) ERC20(name_, symbol_) {
        _decimals = decimals_;
    }

    function decimals() public view override returns (uint8) {
        return _decimals;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function setHook(address hook_) external {
        hook = hook_;
    }

    function _update(address from, address to, uint256 value) internal override {
        super._update(from, to, value);
        if (hook != address(0)) ReentrancyProbe(hook).onTokenTransfer(from, to, value);
    }
}

/// @notice Test only: records the pool's value and share supply seen during a transfer callback,
/// the way another protocol pricing BLP shares would read them (read-only reentrancy).
contract ReentrancyProbe {
    IPoolView public immutable pool;
    bool public armed;
    uint256 public seenValue;
    uint256 public seenSupply;
    uint256 public calls;

    constructor(address pool_) {
        pool = IPoolView(pool_);
    }

    function arm() external {
        armed = true;
        calls = 0;
    }

    function onTokenTransfer(address, address, uint256) external {
        if (!armed) return;
        armed = false;
        calls++;
        (seenValue,,) = pool.poolValue();
        seenSupply = pool.totalSupply();
    }
}
