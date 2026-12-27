// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {AggregatorV3Interface} from "./interfaces/AggregatorV3Interface.sol";

/// @title BalongPool
/// @notice One pool that holds USDC and many tokenized stocks. Swaps run at the price feed's
/// price (USD per whole stock) with a flat 0.3% fee, which is always taken in USDC and stays in
/// the pool.
/// @dev Feature 1 of the plan (swap USDC with tokenized stocks) and feature 2 (one shared pool for
/// many stocks): there is a single USDC reserve, and every listed stock and issuer token buys from
/// and sells into it; nothing is split per stock. `poolSnapshot` shows the whole pool at once.
/// Feature 4 (many issuers for one stock): every issuer's token of one stock is listed on that
/// stock's one price feed, so the feed is the stock. `issuerTokensOf` returns all issuer tokens of a
/// stock, and a token can never move to another stock's feed.
/// Liquidity is added by the owner
/// for now; adding and removing liquidity by anyone comes with a later feature. All balances use
/// internal accounting (`reserveOf`), never `balanceOf`, so tokens sent straight to the contract
/// cannot move prices or be swapped out.
contract BalongPool is Ownable2Step, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint256 public constant FEE_BPS = 30; // 0.3%
    uint256 public constant BPS = 10_000;
    uint256 public constant MAX_PRICE_AGE_LIMIT = 7 days;

    struct Stock {
        AggregatorV3Interface feed;
        uint8 tokenDecimals;
        uint8 feedDecimals;
        uint32 maxPriceAge;
        bool listed;
    }

    /// @notice One row of `poolSnapshot`: a stock token's reserve and its value in USDC.
    struct StockReserve {
        address token;
        /// @dev The stock's price feed; every issuer token of one stock shares it.
        address feed;
        bool listed;
        uint8 tokenDecimals;
        uint8 feedDecimals;
        uint256 reserve;
        /// @dev Feed price (0 when `priceOk` is false).
        uint256 price;
        /// @dev False when the feed is stale, invalid or cannot be read. The row is then left out
        /// of `totalValueUsdc` instead of making the whole snapshot revert.
        bool priceOk;
        /// @dev reserve x price in USDC units, before any fee (0 when `priceOk` is false).
        uint256 valueUsdc;
        /// @dev How old the feed's price may be before swaps of this token stop (seconds).
        uint32 maxPriceAge;
        /// @dev The feed's latest round, as read, even when it is too old to swap on, so the site can
        /// show the last price and when it came. All three are 0 when the feed can't be read at all.
        uint80 feedRound;
        int256 feedAnswer;
        uint256 feedUpdatedAt;
    }

    IERC20 public immutable usdc;
    uint8 public immutable usdcDecimals;

    mapping(address token => Stock) public stocks;
    address[] private _stockList;
    mapping(address feed => address[]) private _issuerTokens;
    /// @dev True once a token has been listed, so relisting it doesn't add it twice.
    mapping(address token => bool) private _known;
    mapping(address token => uint256) public reserveOf;
    uint256 public totalFeesUsdc;

    event StockListed(address indexed token, address indexed feed, uint32 maxPriceAge);
    event StockUnlisted(address indexed token);
    event ReserveFunded(address indexed token, address indexed from, uint256 amount);
    event Swap(
        address indexed sender,
        address indexed recipient,
        address indexed stock,
        bool usdcToStock,
        uint256 amountIn,
        uint256 amountOut,
        uint256 feeUsdc,
        uint256 price
    );

    error ZeroAddress();
    error ZeroAmount();
    error AlreadyListed(address token);
    error FeedChanged(address token, address listedFeed);
    error NotListed(address token);
    error BadPriceAge();
    error InvalidPrice();
    error StalePrice(uint256 updatedAt);
    error Expired();
    error Slippage(uint256 amountOut, uint256 minAmountOut);
    error NotEnoughLiquidity(address token, uint256 needed, uint256 available);

    constructor(address usdc_, address owner_) Ownable(owner_) {
        if (usdc_ == address(0)) revert ZeroAddress();
        usdc = IERC20(usdc_);
        usdcDecimals = IERC20Metadata(usdc_).decimals();
    }

    // ----- Owner: assets -----

    /// @notice Lists an official tokenized stock with its price feed. One stock can be listed
    /// several times, once per issuer token, all on the same feed. A token that was unlisted can be
    /// listed again, but only on the feed it had before.
    function listStock(address token, address feed, uint32 maxPriceAge) external onlyOwner {
        if (token == address(0) || feed == address(0)) revert ZeroAddress();
        if (token == address(usdc)) revert AlreadyListed(token);
        if (stocks[token].listed) revert AlreadyListed(token);
        if (maxPriceAge == 0 || maxPriceAge > MAX_PRICE_AGE_LIMIT) revert BadPriceAge();
        bool known = _known[token];
        if (known && address(stocks[token].feed) != feed) revert FeedChanged(token, address(stocks[token].feed));
        stocks[token] = Stock({
            feed: AggregatorV3Interface(feed),
            tokenDecimals: IERC20Metadata(token).decimals(),
            feedDecimals: AggregatorV3Interface(feed).decimals(),
            maxPriceAge: maxPriceAge,
            listed: true
        });
        if (!known) {
            _known[token] = true;
            _stockList.push(token);
            _issuerTokens[feed].push(token);
        }
        emit StockListed(token, feed, maxPriceAge);
    }

    /// @notice Stops swaps for a token. Its reserve stays in the pool.
    function unlistStock(address token) external onlyOwner {
        if (!stocks[token].listed) revert NotListed(token);
        stocks[token].listed = false;
        emit StockUnlisted(token);
    }

    function listedStocks() external view returns (address[] memory) {
        return _stockList;
    }

    /// @notice Every issuer token of the same stock as `token` (itself included), listed or not.
    /// Empty for a token that was never listed.
    function issuerTokensOf(address token) external view returns (address[] memory) {
        if (!_known[token]) return new address[](0);
        return _issuerTokens[address(stocks[token].feed)];
    }

    // ----- The shared pool -----

    /// @notice The whole pool in one read: the shared USDC reserve (fees included), and every stock
    /// token ever listed with its reserve and value. Unlisted tokens stay in the list because their
    /// reserve is still in the pool. Never reverts on a bad price.
    function poolSnapshot()
        external
        view
        returns (uint256 usdcReserve, uint256 feesUsdc, uint256 totalValueUsdc, StockReserve[] memory items)
    {
        usdcReserve = reserveOf[address(usdc)];
        feesUsdc = totalFeesUsdc;
        totalValueUsdc = usdcReserve;
        uint256 n = _stockList.length;
        items = new StockReserve[](n);
        for (uint256 i; i < n; ++i) {
            address token = _stockList[i];
            Stock memory s = stocks[token];
            StockReserve memory row = StockReserve({
                token: token,
                feed: address(s.feed),
                listed: s.listed,
                tokenDecimals: s.tokenDecimals,
                feedDecimals: s.feedDecimals,
                reserve: reserveOf[token],
                price: 0,
                priceOk: false,
                valueUsdc: 0,
                maxPriceAge: s.maxPriceAge,
                feedRound: 0,
                feedAnswer: 0,
                feedUpdatedAt: 0
            });
            (row.priceOk, row.price, row.feedRound, row.feedAnswer, row.feedUpdatedAt) = _readFeed(s);
            if (row.priceOk) {
                row.valueUsdc = _usdcValue(s, row.reserve, row.price);
                totalValueUsdc += row.valueUsdc;
            }
            items[i] = row;
        }
    }

    /// @notice Adds USDC or a listed stock to the pool's reserve (owner only until the
    /// liquidity feature lands).
    function fundReserve(address token, uint256 amount) external onlyOwner nonReentrant {
        if (token != address(usdc) && !stocks[token].listed) revert NotListed(token);
        uint256 received = _pull(IERC20(token), amount);
        reserveOf[token] += received;
        emit ReserveFunded(token, msg.sender, received);
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    // ----- Prices and quotes -----

    /// @notice The feed's current price for a listed stock, after the staleness check.
    function priceOf(address token) public view returns (uint256 price, uint8 feedDecimals) {
        Stock memory s = _listed(token);
        (, int256 answer,, uint256 updatedAt,) = s.feed.latestRoundData();
        if (answer <= 0) revert InvalidPrice();
        if (updatedAt == 0 || updatedAt > block.timestamp) revert StalePrice(updatedAt);
        if (block.timestamp - updatedAt > s.maxPriceAge) revert StalePrice(updatedAt);
        return (uint256(answer), s.feedDecimals);
    }

    /// @notice How many stock tokens `usdcIn` buys right now, and the fee taken.
    function quoteUsdcToStock(address token, uint256 usdcIn)
        public
        view
        returns (uint256 stockOut, uint256 feeUsdc, uint256 price)
    {
        Stock memory s = _listed(token);
        (price,) = priceOf(token);
        feeUsdc = Math.mulDiv(usdcIn, FEE_BPS, BPS, Math.Rounding.Ceil);
        uint256 net = usdcIn - feeUsdc;
        // stockOut = net / 10^usdcDec / (price / 10^feedDec) * 10^tokenDec, rounded down.
        stockOut = Math.mulDiv(net, 10 ** (uint256(s.tokenDecimals) + s.feedDecimals), price * 10 ** usdcDecimals);
    }

    /// @notice How much USDC selling `stockIn` pays right now, and the fee taken.
    function quoteStockToUsdc(address token, uint256 stockIn)
        public
        view
        returns (uint256 usdcOut, uint256 feeUsdc, uint256 price)
    {
        Stock memory s = _listed(token);
        (price,) = priceOf(token);
        uint256 gross = _usdcValue(s, stockIn, price);
        feeUsdc = Math.mulDiv(gross, FEE_BPS, BPS, Math.Rounding.Ceil);
        usdcOut = gross - feeUsdc;
    }

    // ----- Swaps -----

    /// @notice Pays USDC and receives a tokenized stock.
    function swapUsdcForStock(address token, uint256 usdcIn, uint256 minStockOut, address recipient, uint256 deadline)
        external
        nonReentrant
        whenNotPaused
        returns (uint256 stockOut)
    {
        _checkCommon(usdcIn, recipient, deadline);
        uint256 received = _pull(usdc, usdcIn);
        uint256 feeUsdc;
        uint256 price;
        (stockOut, feeUsdc, price) = quoteUsdcToStock(token, received);
        if (stockOut == 0 || stockOut < minStockOut) revert Slippage(stockOut, minStockOut);
        uint256 available = reserveOf[token];
        if (stockOut > available) revert NotEnoughLiquidity(token, stockOut, available);

        reserveOf[address(usdc)] += received;
        reserveOf[token] = available - stockOut;
        totalFeesUsdc += feeUsdc;

        IERC20(token).safeTransfer(recipient, stockOut);
        emit Swap(msg.sender, recipient, token, true, received, stockOut, feeUsdc, price);
    }

    /// @notice Pays a tokenized stock and receives USDC.
    function swapStockForUsdc(address token, uint256 stockIn, uint256 minUsdcOut, address recipient, uint256 deadline)
        external
        nonReentrant
        whenNotPaused
        returns (uint256 usdcOut)
    {
        _checkCommon(stockIn, recipient, deadline);
        _listed(token);
        uint256 received = _pull(IERC20(token), stockIn);
        uint256 feeUsdc;
        uint256 price;
        (usdcOut, feeUsdc, price) = quoteStockToUsdc(token, received);
        if (usdcOut == 0 || usdcOut < minUsdcOut) revert Slippage(usdcOut, minUsdcOut);
        uint256 available = reserveOf[address(usdc)];
        if (usdcOut > available) revert NotEnoughLiquidity(address(usdc), usdcOut, available);

        reserveOf[token] += received;
        reserveOf[address(usdc)] = available - usdcOut;
        totalFeesUsdc += feeUsdc;

        usdc.safeTransfer(recipient, usdcOut);
        emit Swap(msg.sender, recipient, token, false, received, usdcOut, feeUsdc, price);
    }

    // ----- Internal -----

    /// @dev Same checks as `priceOf`, but reports a bad feed instead of reverting. Also returns the raw
    /// latest round (round id, answer, updated at), even when the price can't be used.
    function _readFeed(Stock memory s)
        private
        view
        returns (bool ok, uint256 price, uint80 round, int256 answer, uint256 updatedAt)
    {
        try s.feed.latestRoundData() returns (uint80 r, int256 a, uint256, uint256 u, uint80) {
            (round, answer, updatedAt) = (r, a, u);
        } catch {
            return (false, 0, 0, 0, 0);
        }
        if (answer <= 0 || updatedAt == 0 || updatedAt > block.timestamp) return (false, 0, round, answer, updatedAt);
        if (block.timestamp - updatedAt > s.maxPriceAge) return (false, 0, round, answer, updatedAt);
        return (true, uint256(answer), round, answer, updatedAt);
    }

    function _usdcValue(Stock memory s, uint256 amount, uint256 price) private view returns (uint256) {
        return Math.mulDiv(amount, price * 10 ** usdcDecimals, 10 ** (uint256(s.tokenDecimals) + s.feedDecimals));
    }

    function _listed(address token) private view returns (Stock memory s) {
        s = stocks[token];
        if (!s.listed) revert NotListed(token);
    }

    function _checkCommon(uint256 amount, address recipient, uint256 deadline) private view {
        if (amount == 0) revert ZeroAmount();
        if (recipient == address(0)) revert ZeroAddress();
        if (block.timestamp > deadline) revert Expired();
    }

    /// @dev Counts what actually arrived, so a token that takes a transfer fee cannot inflate reserves.
    function _pull(IERC20 token, uint256 amount) private returns (uint256 received) {
        if (amount == 0) revert ZeroAmount();
        uint256 before = token.balanceOf(address(this));
        token.safeTransferFrom(msg.sender, address(this), amount);
        received = token.balanceOf(address(this)) - before;
        if (received == 0) revert ZeroAmount();
    }
}
