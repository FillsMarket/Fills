// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {Market} from "./Market.sol";
import {IOracle} from "./Oracles.sol";

/// BETA, NOT AUDITED. Prices are posted by one bot wallet that lenders and borrowers must trust.
/// Used for coins whose pools keep no price history (Uniswap v4, Calamari).
/// The `pool` argument of IOracle is the coin address here; prices are WETH per 1e18 coin units.
contract PostedPriceOracle is IOracle {
    uint256 public constant MIN_INTERVAL = 5 minutes;
    uint256 public constant MAX_AGE = 20 minutes;
    /// The liquidation price moves at most this much (basis points) per post.
    uint256 public constant MAX_STEP = 1_000;

    address public immutable bot;

    struct Price { uint128 fair; uint128 safe; uint64 time; }
    mapping(address => Price) public prices;

    event Posted(address indexed coin, uint256 twap, uint256 spot, uint256 fair, uint256 safe);

    constructor(address _bot) {
        require(_bot != address(0), "bot");
        bot = _bot;
    }

    function post(address coin, uint128 twap, uint128 spot) external {
        require(msg.sender == bot, "not the bot");
        require(twap > 0 && spot > 0, "zero price");
        Price memory p = prices[coin];
        uint256 fair = twap;
        if (p.time != 0) {
            require(block.timestamp - p.time >= MIN_INTERVAL, "too soon");
            uint256 step = uint256(p.fair) * MAX_STEP / 10_000;
            fair = Math.min(Math.max(fair, p.fair - step), p.fair + step);
        }
        // borrowing uses the lowest of the three, so a falling price applies at once
        uint256 safe = Math.min(fair, Math.min(twap, spot));
        prices[coin] = Price(uint128(fair), uint128(safe), uint64(block.timestamp));
        emit Posted(coin, twap, spot, fair, safe);
    }

    function quote(address coin, address base, uint256 amount) external view returns (uint256 safe, uint256 fair) {
        require(coin == base, "base not priced");
        Price memory p = prices[coin];
        require(p.time != 0 && block.timestamp - p.time <= MAX_AGE, "price is out of date");
        safe = Math.mulDiv(amount, p.safe, 1e18);
        fair = Math.mulDiv(amount, p.fair, 1e18);
    }

    function validate(address, address, address) external pure returns (bool) { return false; }
    function poke(address) external {}
}

/// Same lending logic as Market, with a fixed borrow cap instead of a pool-depth cap.
contract BetaMarket is Market {
    uint256 public immutable borrowCap;

    constructor(Config memory c, uint256 cap) Market(c) { borrowCap = cap; }

    function _checkCap() internal view override {
        require(totalBorrowAssets <= borrowCap, "market borrow cap");
    }
}

/// One transaction creates the oracle and every beta market. No owner, nothing can be added later.
contract BetaFactory {
    PostedPriceOracle public immutable oracle;
    address[] public markets;

    constructor(address bot, address weth, address[] memory coins, uint256 borrowCap) {
        require(borrowCap > 0, "cap");
        oracle = new PostedPriceOracle(bot);
        for (uint256 i; i < coins.length; i++) {
            // Meme tier: borrow 30%, liquidate at 45%, 12% bonus
            markets.push(address(new BetaMarket(
                Market.Config(coins[i], weth, weth, address(oracle), coins[i], 0, 3000, 4500, 1200, 0), borrowCap)));
        }
    }

    function marketsLength() external view returns (uint256) { return markets.length; }
}
